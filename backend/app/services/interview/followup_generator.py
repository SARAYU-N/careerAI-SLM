from typing import Dict, Any, List, Optional
import logging
from app.services.ai_gateway import ai_gateway

logger = logging.getLogger(__name__)


# Template follow-ups keyed by skill/topic keyword.
# Used as the primary follow-up source — no LLM call needed for these.
_TEMPLATES: Dict[str, str] = {
    "fastapi":        "What was the trickiest part of structuring your FastAPI dependency injection, and how did you resolve it?",
    "postgresql":     "How did you decide on your indexing strategy, and did you ever need to optimise a slow query in production?",
    "mongodb":        "How did you handle schema evolution or data migrations without downtime in MongoDB?",
    "redis":          "Which cache invalidation strategy did you use, and what drove that decision?",
    "docker":         "How did you keep your Docker images minimal and secure in that project?",
    "kubernetes":     "How did you handle rolling deployments and what was your rollback plan if something went wrong?",
    "react":          "How did you manage state across components, and did you run into any re-rendering performance issues?",
    "node":           "How did you handle error propagation and async failures across the service?",
    "aws":            "How did you manage IAM permissions and secrets in that AWS setup?",
    "authentication": "How did you handle token expiry and refresh without forcing the user to log in again?",
    "jwt":            "How did you handle token revocation or session invalidation in that implementation?",
    "microservices":  "How did you handle a partial failure when one of the downstream services was unavailable?",
    "sql":            "Did you encounter any N+1 query problems, and how did you diagnose and fix them?",
    "api":            "How did you version the API and ensure backward compatibility for existing clients?",
    "database":       "How did you approach database migrations without causing downtime?",
    "python":         "Were there any performance bottlenecks you profiled and optimised in that Python code?",
    "testing":        "How did you decide what to unit-test versus integration-test in that codebase?",
    "performance":    "What tooling did you use to profile and identify that bottleneck?",
    "security":       "How did you validate and sanitise user input to guard against injection attacks?",
    "ci/cd":          "How did you handle a failed deployment mid-rollout in that pipeline?",
}

_SHORT_ANSWER_FALLBACK = (
    "Could you walk me through a concrete example of how you applied that concept in a real project?"
)
_VERY_LOW_CONFIDENCE_FALLBACK = (
    "No worries — could you explain what you do know about this in your own words, "
    "even at a high level?"
)


class FollowupGenerator:

    @staticmethod
    def should_follow_up(state: Any, analysis: Dict[str, Any]) -> bool:
        """
        Returns True only when there is a clear signal the answer needs probing:
          (a) candidate expressed very low confidence, OR
          (b) answer was very short (< 15 words).

        Constraints:
          - Never in introduction or wrap_up stages.
          - Max 1 consecutive follow-up per topic to preserve the question budget.
        """
        if state.interview_stage in ["introduction", "wrap_up"]:
            return False

        if state.follow_up_count >= 1:
            return False

        if analysis.get("confidence") == "very_low":
            return True

        word_count = len(analysis.get("answer_text", "").split())
        if 0 < word_count < 15:
            return True

        return False

    @staticmethod
    async def generate_followup(
        previous_question: str,
        previous_answer: str,
        analysis: Dict[str, Any],
        user_id: str,
        resume_summary: Optional[str] = None,
    ) -> str:
        """
        Returns the best follow-up question for this answer.

        Priority order:
          1. Template match on extracted skills (instant, no LLM).
          2. Local Gemma via AI Gateway (task_type="interview_question") — only
             when no template matches and confidence is not very_low.
          3. Static fallback strings — if Gemma is unavailable.
        """
        skills: List[str] = analysis.get("skills", [])
        confidence: str   = analysis.get("confidence", "medium")

        # 1 — Template lookup (zero cost, zero latency)
        for skill in skills:
            key = skill.lower().replace(".js", "").replace(" ", "")
            for template_key, question in _TEMPLATES.items():
                if template_key in key or key in template_key:
                    return question

        # Very-low confidence gets a simple clarifying prompt, no LLM needed
        if confidence == "very_low":
            return _VERY_LOW_CONFIDENCE_FALLBACK

        # Short answer with no matched skill — also just use static fallback
        word_count = len(analysis.get("answer_text", "").split())
        if word_count < 15:
            return _SHORT_ANSWER_FALLBACK

        # 2 — Local LLM for anything that genuinely needs a generated question
        resume_block = f"Candidate resume summary: {resume_summary}\n" if resume_summary else ""
        prompt = (
            f"You are a technical interviewer. Ask ONE specific follow-up question "
            f"based on the candidate's answer below. Under 2 sentences. "
            f"Return only the question.\n\n"
            f"{resume_block}"
            f"Question asked: {previous_question}\n"
            f"Candidate answer: {previous_answer}"
        )
        try:
            res = await ai_gateway.generate_content(
                prompt=prompt,
                user_id=user_id,
                task_type="interview_question",
                use_cache=False,
            )
            text = res.get("text", "").strip()
            if text:
                return text
        except Exception as exc:
            logger.warning("FollowupGenerator: Gemma call failed — %s", exc)

        # 3 — Final static fallback
        return _SHORT_ANSWER_FALLBACK
