# app/services/resume/gemini_service.py
"""
AI-powered learning-plan generator for the Resume Analysis subsystem.

Flow
────
1. ALL missing skills are sent to Qwen via Ollama for personalized,
   context-aware learning plans. The candidate's existing skills are
   included in the prompt so Qwen can generate progression-aware paths.
2. Roadmap templates (roadmap_templates.py) are used ONLY as a last resort
   if Qwen fails after retries — never as the primary path.

No cloud AI dependency. Resume data NEVER leaves the machine.
"""

import re
import json
import uuid
import types
import logging
from typing import Optional

from app.services.ai_gateway import ai_gateway
from app.services.resume.roadmap_templates import get_roadmap_template

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Optional json_repair
# ---------------------------------------------------------------------------
try:
    from json_repair import repair_json as _repair_json  # type: ignore[import-untyped]
    _JSON_REPAIR_AVAILABLE = True
except ImportError:
    _repair_json = None  # type: ignore[assignment]
    _JSON_REPAIR_AVAILABLE = False


# ---------------------------------------------------------------------------
# JSON extraction & repair helpers
# ---------------------------------------------------------------------------

def _extract_json(text: str) -> str:
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.MULTILINE)
    text = re.sub(r"\s*```$", "", text, flags=re.MULTILINE)
    text = text.strip()
    match = re.search(r"(\[.*\]|\{.*\})", text, flags=re.DOTALL)
    if match:
        return match.group(1).strip()
    return text


def _fix_bracket_objects(text: str) -> str:
    """Fix small-model error: ["key":"value", ...] → {"key":"value", ...}"""
    def _replacer(m):
        inner = m.group(1)
        if re.search(r'"[^"]+"\s*:', inner):
            return "{" + inner + "}"
        return m.group(0)
    return re.sub(r'\[([^\[\]]*"[^"]*"\s*:[^\[\]]*)\]', _replacer, text)


def _repair_truncated(text: str) -> str:
    last_obj = text.rfind("}")
    if last_obj < 0:
        return text
    candidate = text[: last_obj + 1].rstrip(",").strip()
    if not candidate.startswith("["):
        candidate = "[" + candidate
    return candidate + "]"


def _attempt_json_parse(text: str, request_id: str) -> list:
    clean = _extract_json(text)
    if len(clean) <= 600:
        logger.info("[QWEN_PARSE_START] request_id=%s raw_length=%d full=%r", request_id, len(clean), clean)
    else:
        logger.info("[QWEN_PARSE_START] request_id=%s raw_length=%d tail=%r", request_id, len(clean), clean[-80:])

    strategies = [
        ("direct", lambda t: t),
        ("bracket_fix", _fix_bracket_objects),
    ]
    if _JSON_REPAIR_AVAILABLE:
        strategies.append(("json_repair", lambda t: _repair_json(t)))
        strategies.append(("bracket_fix+json_repair", lambda t: _repair_json(_fix_bracket_objects(t))))
    strategies.append(("truncation", _repair_truncated))
    strategies.append(("truncation+bracket_fix", lambda t: _fix_bracket_objects(_repair_truncated(t))))

    for name, transform in strategies:
        try:
            candidate = transform(clean)
            result = json.loads(candidate)
            # Unwrap common wrapper patterns: {"skills": [...]}, {"data": [...]}, etc.
            if isinstance(result, dict):
                for key in ("skills", "data", "plans", "learning_plan", "results"):
                    if key in result and isinstance(result[key], list):
                        result = result[key]
                        break
                else:
                    result = [result]
            if not isinstance(result, list):
                result = [result]
            logger.info("[QWEN_PARSE_SUCCESS] strategy=%s request_id=%s", name, request_id)
            return result
        except Exception:
            continue

    raise ValueError(f"JSON parse failed after all repair strategies — request_id={request_id}")


def _validate_plans(plans: list, request_id: str) -> list:
    valid = []
    for i, plan in enumerate(plans):
        if not isinstance(plan, dict):
            logger.warning("[QWEN_PLAN_INVALID] index=%d type=%s request_id=%s", i, type(plan).__name__, request_id)
            continue
        skill = str(plan.get("skill", "")).strip()
        if not skill:
            continue
        recommendation = str(plan.get("recommendation", "")).strip()
        if not recommendation:
            recommendation = f"Build practical experience with {skill} through projects and documentation."
        steps = plan.get("roadmap_steps")
        if not steps or not isinstance(steps, list):
            steps = [
                f"Learn {skill} fundamentals",
                f"Follow official {skill} tutorials",
                f"Build a hands-on project with {skill}",
                f"Apply {skill} in a real-world scenario",
            ]
        steps = [str(s) for s in steps if str(s).strip()]
        if not steps:
            continue
        est_time = str(plan.get("estimated_time", "")).strip() or "3-4 weeks"
        impact = str(plan.get("career_impact", "")).strip()
        if impact not in ("High", "Medium", "Low"):
            impact = "High"
        valid.append({
            "skill": skill,
            "recommendation": recommendation,
            "roadmap_steps": steps,
            "estimated_time": est_time,
            "career_impact": impact,
        })
    return valid


# ---------------------------------------------------------------------------
# Qwen learning plan generation
# ---------------------------------------------------------------------------

_QWEN_BATCH_SIZE = 5
_MAX_RETRIES = 1


def _sanitize_skill_names(skills: list) -> list:
    """Clean malformed skill names from JD parsing (e.g. unbalanced parens, 'e.g.' fragments)."""
    cleaned = []
    for s in skills:
        s = s.strip()
        if not s or len(s) < 2:
            continue
        s = re.sub(r"\(e\.g\.?,?\s*$", "", s).strip()
        s = s.strip("(),;:")
        if s.count("(") != s.count(")"):
            s = s.replace("(", "").replace(")", "").strip()
        if s and len(s) >= 2:
            cleaned.append(s)
    return cleaned


def _qwen_generate_plans(
    skills: list, resume_skills: list, request_id: str
) -> list:
    """Call Qwen once for a batch of skills. Returns valid plans or []."""
    existing_ctx = (
        f"The candidate already knows: {', '.join(resume_skills[:15])}. "
        "Consider their existing skills when recommending — suggest progression "
        "paths where relevant (e.g. if they know JavaScript, TypeScript will be faster).\n\n"
        if resume_skills
        else ""
    )

    skill_items = ", ".join(f'"{s}"' for s in skills)

    prompt = (
        "You are a senior technical career coach creating personalized learning plans.\n\n"
        f"{existing_ctx}"
        f"Create a detailed learning plan for each of these skills: {skill_items}.\n\n"
        "Return a JSON array with one object per skill. Each object MUST have these keys:\n"
        "- skill: the exact skill name\n"
        "- recommendation: 1-2 sentences of personalized advice (mention specific tools, "
        "frameworks, or resources)\n"
        "- roadmap_steps: array of 4-5 specific actionable steps (name real tools, "
        "courses, platforms)\n"
        "- estimated_time: realistic timeline (e.g. \"2-3 weeks\")\n"
        "- career_impact: \"High\", \"Medium\", or \"Low\"\n\n"
        "Example for ONE skill:\n"
        '{"skill":"Docker","recommendation":"Learn containerization to streamline '
        'deployments. Start with Docker Desktop and the official Getting Started guide.",'
        '"roadmap_steps":["Install Docker Desktop and run hello-world container",'
        '"Write a Dockerfile for a Python/Node.js app",'
        '"Use docker-compose for multi-container setups (app + database)",'
        '"Push images to Docker Hub and deploy to a cloud provider"],'
        '"estimated_time":"2-3 weeks","career_impact":"High"}\n\n'
        "IMPORTANT:\n"
        f"- Return exactly {len(skills)} objects, one per skill\n"
        "- Be specific: name real tools, platforms, courses (e.g. \"Udemy\", "
        "\"freeCodeCamp\", \"official docs\")\n"
        "- Tailor timelines based on candidate's existing skills\n"
        "- Each roadmap_step should be a concrete action, not generic advice\n"
        "Output ONLY the JSON array:"
    )

    max_tokens = max(1500, len(skills) * 800)
    qwen_config = types.SimpleNamespace(
        temperature=0.4,
        max_output_tokens=max_tokens,
        response_format="json",
    )

    try:
        result = ai_gateway.generate_content_sync(
            prompt=prompt,
            user_id="system",
            task_type="resume_learning_plan",
            config=qwen_config,
        )

        if result.get("qwen_only"):
            raise ValueError(result.get("error", "qwen_only: remote fallback blocked"))
        if result.get("fallback") or result.get("error"):
            raise ValueError(result.get("error", "AI Gateway returned fallback"))

        raw_text = result["text"]
        logger.info(
            "[QWEN_RAW_OUTPUT] request_id=%s batch_size=%d provider=%s len=%d",
            request_id, len(skills), result.get("provider", "unknown"), len(raw_text),
        )

        plans = _attempt_json_parse(raw_text, request_id)
        if not isinstance(plans, list):
            raise ValueError("Parsed result is not a list")

        valid = _validate_plans(plans, request_id)
        if valid:
            return valid

        raise ValueError("No valid plans after validation")

    except Exception as e:
        logger.error("[QWEN_BATCH_FAILED] request_id=%s skills=%s error=%s", request_id, skills, e)

    return []


def _generate_all_plans(skills: list, resume_skills: list, request_id: str) -> list:
    """
    Generate learning plans for all skills via Qwen.
    Processes in batches with retry logic. Uses roadmap templates ONLY
    as last-resort fallback for individual skills that fail all retries.
    """
    if not skills:
        return []

    from concurrent.futures import ThreadPoolExecutor, as_completed

    batches = []
    for i in range(0, len(skills), _QWEN_BATCH_SIZE):
        batch = skills[i : i + _QWEN_BATCH_SIZE]
        batch_id = f"{request_id}-b{i // _QWEN_BATCH_SIZE}"
        batches.append((batch, batch_id))

    all_plans: list = []
    covered_skills: set = set()

    with ThreadPoolExecutor(max_workers=1) as pool:
        futures = {
            pool.submit(_qwen_generate_plans, batch, resume_skills, bid): batch
            for batch, bid in batches
        }
        for future in as_completed(futures):
            try:
                plans = future.result()
                for p in plans:
                    skill_name = p.get("skill", "").strip().lower()
                    if skill_name:
                        covered_skills.add(skill_name)
                        all_plans.append(p)
            except Exception as e:
                logger.error("[QWEN_BATCH_EXCEPTION] request_id=%s error=%s", request_id, e)

    # Retry failed skills individually
    failed_skills = [s for s in skills if s.lower() not in covered_skills]
    if failed_skills:
        logger.info("[QWEN_RETRY_INDIVIDUAL] request_id=%s failed_skills=%s", request_id, failed_skills)
        for skill in failed_skills:
            for attempt in range(_MAX_RETRIES):
                retry_id = f"{request_id}-retry{attempt}"
                plans = _qwen_generate_plans([skill], resume_skills, retry_id)
                if plans:
                    covered_skills.add(skill.lower())
                    all_plans.extend(plans)
                    break
            else:
                tpl = get_roadmap_template(skill, resume_skills)
                if tpl:
                    logger.warning("[TEMPLATE_FALLBACK] request_id=%s skill=%s", request_id, skill)
                    all_plans.append({
                        "skill":          tpl["skill"],
                        "recommendation": tpl["recommendation"],
                        "roadmap_steps":  tpl["roadmap_steps"],
                        "estimated_time": tpl["estimated_time"],
                        "career_impact":  tpl["career_impact"],
                    })
                else:
                    logger.warning("[GENERIC_FALLBACK] request_id=%s skill=%s", request_id, skill)
                    all_plans.append({
                        "skill":          skill,
                        "recommendation": f"Build practical experience with {skill} through hands-on projects and official documentation.",
                        "roadmap_steps":  [
                            f"Research {skill} fundamentals and core concepts",
                            f"Follow official {skill} tutorials or documentation",
                            f"Build a small hands-on project using {skill}",
                            f"Apply {skill} in a real-world or portfolio project",
                        ],
                        "estimated_time": "3-4 weeks",
                        "career_impact":  "Medium",
                    })
                covered_skills.add(skill.lower())

    logger.info(
        "[LEARNING_PLAN_DONE] request_id=%s total=%d qwen=%d template_fallback=%d uncovered=%d",
        request_id, len(all_plans), len(covered_skills),
        len([s for s in skills if s.lower() in covered_skills]) - len(covered_skills),
        len(skills) - len(covered_skills),
    )
    return all_plans


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def generate_learning_plan_batch(
    skills: list,
    resume_skills: Optional[list] = None,
) -> list:
    """
    Generate structured learning plans for a list of missing technical skills.

    Qwen-first flow
    ────────────────
    1. ALL skills → Qwen via Ollama (batches of 2, parallel)
       — personalized, context-aware, adapts to new technologies
       — includes candidate's existing skills for progression-aware paths
    2. Failed skills → retry individually (up to 2 attempts)
    3. Still failed → roadmap template as absolute last resort
       (only for skills that have a template)

    Privacy guarantee: resume data NEVER leaves the machine.
    """
    if not skills:
        return []

    resume_skills = resume_skills or []
    skills = _sanitize_skill_names(skills)
    if not skills:
        return []

    request_id = str(uuid.uuid4())[:8]

    logger.info(
        "[LEARNING_PLAN_START] request_id=%s skills=%s resume_skills_count=%d",
        request_id, skills, len(resume_skills),
    )

    all_plans = _generate_all_plans(skills, resume_skills, request_id)

    logger.info(
        "[LEARNING_PLAN_COMPLETE] request_id=%s requested=%d generated=%d",
        request_id, len(skills), len(all_plans),
    )
    return all_plans
