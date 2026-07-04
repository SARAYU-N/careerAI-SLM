"""
qwen_provider.py — Unified local LLM provider via Ollama.

All local AI tasks (resume, interview, assessment, JD extraction) route
through this single provider. Gemini is the cloud fallback only.

Setup:
  1. Install Ollama: https://ollama.com/download
  2. Pull model:  ollama pull qwen3:8b
  3. Env vars (all optional):
       OLLAMA_MODEL=qwen3:8b               (default)
       OLLAMA_BASE_URL=http://localhost:11434  (default)
       OLLAMA_TIMEOUT=120                  (default, seconds)

INTERFACE CONTRACT (matches ai_gateway return shape):
  Success: {"text": str, "provider": "ollama", "model": str, "usage": {"tokens": int, "latency_ms": int}}
  Failure: {"error": str, "fallback": True}
"""

import os
import re
import json
import time
import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

# Cache availability result so is_available() doesn't HTTP-check on every call.
_avail_cache: Dict[str, Any] = {"ok": None, "checked_at": 0.0}
_AVAIL_TTL = 60.0  # seconds


def _strip_thinking(text: str) -> str:
    """Remove Qwen3 <think>...</think> blocks before the actual response."""
    cleaned = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()
    return cleaned if cleaned else text


def _extract_json(text: str) -> str:
    """Strip markdown fences and return the raw JSON string."""
    text = text.strip()
    text = _strip_thinking(text)
    # Strip ```json ... ``` or ``` ... ```
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.MULTILINE)
    text = re.sub(r"\s*```$", "", text, flags=re.MULTILINE)
    text = text.strip()
    # If there's surrounding text, pull out the first JSON object/array
    match = re.search(r"(\{.*\}|\[.*\])", text, flags=re.DOTALL)
    if match:
        return match.group(1).strip()
    return text


class OllamaProvider:
    """
    Unified local LLM provider via Ollama.
    Single model (qwen3:8b) handles all tasks: resume, interview, assessment, JD.
    """

    def __init__(self) -> None:
        self.model    = os.getenv("OLLAMA_MODEL",      "qwen3:8b")
        self.base_url = os.getenv("OLLAMA_BASE_URL",   "http://localhost:11434")
        self.timeout  = int(os.getenv("OLLAMA_TIMEOUT", "300"))
        logger.info("OllamaProvider: model=%s base_url=%s", self.model, self.base_url)

    # ------------------------------------------------------------------
    # Health check
    # ------------------------------------------------------------------

    def test_connection(self) -> Dict[str, Any]:
        """
        Verify Ollama is running and the configured model is available.

        Returns:
            {
              "ok": bool,
              "ollama_running": bool,
              "model_loaded": bool,
              "model": str,
              "base_url": str,
              "available_models": [str],
              "error": str | None
            }
        """
        import requests as _req

        result = {
            "ok":               False,
            "ollama_running":   False,
            "model_loaded":     False,
            "model":            self.model,
            "base_url":         self.base_url,
            "available_models": [],
            "error":            None,
        }

        try:
            resp = _req.get(f"{self.base_url}/api/tags", timeout=5)
            resp.raise_for_status()
            result["ollama_running"] = True
            data = resp.json()
            models = [m.get("name", "") for m in data.get("models", [])]
            result["available_models"] = models
            # Model name match: "qwen3:8b" or "qwen3:8b-instruct" etc.
            result["model_loaded"] = any(
                self.model.split(":")[0] in m for m in models
            ) or any(m.startswith(self.model) for m in models)
            result["ok"] = result["model_loaded"]
            if not result["model_loaded"]:
                result["error"] = (
                    f"Model '{self.model}' not found in Ollama. "
                    f"Run: ollama pull {self.model}"
                )
        except _req.exceptions.ConnectionError:
            result["error"] = (
                f"Cannot connect to Ollama at {self.base_url}. "
                "Make sure Ollama is running: ollama serve"
            )
        except Exception as exc:
            result["error"] = str(exc)

        return result

    def is_available(self) -> bool:
        """
        True only when Ollama is up and the model is loaded.
        Result is cached for 60 s to avoid an HTTP round-trip on every AI call.
        """
        now = time.time()
        if _avail_cache["ok"] is not None and now - _avail_cache["checked_at"] < _AVAIL_TTL:
            return bool(_avail_cache["ok"])
        result = self.test_connection()
        _avail_cache["ok"] = result.get("ok", False)
        _avail_cache["checked_at"] = now
        return bool(_avail_cache["ok"])

    # ------------------------------------------------------------------
    # Core generation
    # ------------------------------------------------------------------

    def generate_text(
        self,
        prompt: str,
        temperature: float = 0.7,
        max_tokens: int = 1024,
        response_format: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Generate text from Qwen via Ollama /api/generate.

        Args:
            prompt:          Full prompt string.
            temperature:     0.0 = deterministic, 1.0 = creative.
            max_tokens:      Maximum output tokens.
            response_format: "json" enforces JSON mode; None = plain text.

        Returns:
            {"text": str, "provider": "ollama", "model": str, "usage": {"tokens": int, "latency_ms": int}}
            or {"error": str, "fallback": True}
        """
        import requests as _req

        start = time.time()
        payload: Dict[str, Any] = {
            "model":  self.model,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
            },
        }
        if response_format == "json":
            payload["format"] = "json"

        try:
            resp = _req.post(
                f"{self.base_url}/api/generate",
                json=payload,
                timeout=self.timeout,
            )
            resp.raise_for_status()
            data = resp.json()

            raw_text  = data.get("response", "")
            text      = _strip_thinking(raw_text)
            tokens    = data.get("eval_count", len(prompt + text) // 4)
            # Ollama reports total_duration in nanoseconds
            latency   = int((time.time() - start) * 1000)

            logger.info(
                "AI_CALL | provider=ollama | tokens=%d | latency_ms=%d",
                tokens, latency,
            )
            return {
                "text":     text,
                "provider": "ollama",
                "model":    self.model,
                "usage":    {"tokens": tokens, "latency_ms": latency},
            }

        except Exception as exc:
            latency = int((time.time() - start) * 1000)
            logger.error("OllamaProvider error: %s (latency_ms=%d)", exc, latency)
            return {"error": str(exc), "fallback": True}

    # ------------------------------------------------------------------
    # Domain-specific methods — same prompts as production Gemini calls
    # ------------------------------------------------------------------

    def generate_learning_plan(self, skills: List[str]) -> List[Dict]:
        """
        Generate structured learning plans — mirrors gemini_service.generate_learning_plan_batch().
        """
        if not skills:
            return []

        skill_list = "\n".join(f"- {s}" for s in skills)
        prompt = (
            "You are a career coach. Generate a learning plan for each skill below.\n"
            "Return ONLY a valid JSON array. No markdown, no explanation.\n\n"
            f"Skills:\n{skill_list}\n\n"
            "Output format — use this exact structure, fill in real content for each skill:\n"
            '[{"skill":"Python","recommendation":"Build real projects to strengthen Python fundamentals and ecosystem knowledge.",'
            '"roadmap_steps":["Learn Python syntax and data structures","Build a CLI tool","Create a REST API with FastAPI"],'
            '"estimated_time":"4-6 weeks","career_impact":"High"}]\n\n'
            "Important: do NOT copy the example. Generate real plans for the skills listed above.\n"
            "JSON array:"
        )
        result = self.generate_text(
            prompt,
            temperature=0.7,
            max_tokens=max(1024, len(skills) * 350 + 200),
            response_format=None,
        )
        if result.get("fallback"):
            return []
        try:
            return json.loads(_extract_json(result["text"]))
        except Exception as exc:
            logger.error("generate_learning_plan parse error: %s", exc)
            return []

    def extract_skills(
        self,
        jd_text: str,
        role: str = "",
        max_required: int = 20,
        max_nice_to_have: int = 10,
    ) -> Dict[str, Any]:
        """
        Extract skills from a JD — mirrors jd_benchmark._extract_skills().
        """
        prompt = f"""You are a technical recruiter parsing a job description.
Extract skills from the following Job Description for the role: {role}

JD Text:
{jd_text[:3000]}

Return a JSON object with exactly these keys:
- "required_skills": list of must-have technical skills (strings, max {max_required})
- "nice_to_have_skills": list of preferred/bonus skills (strings, max {max_nice_to_have})
- "experience_years": minimum years of experience as an integer (0 if not mentioned)

Return ONLY the raw JSON object, no markdown, no explanation."""

        result = self.generate_text(prompt, temperature=0.1, max_tokens=512)
        if result.get("fallback"):
            return {"required_skills": [], "nice_to_have_skills": [], "experience_years": 0}
        try:
            return json.loads(_extract_json(result["text"]))
        except Exception as exc:
            logger.error("extract_skills parse error: %s", exc)
            return {"required_skills": [], "nice_to_have_skills": [], "experience_years": 0}

    def generate_questions(
        self,
        content: str,
        total_count: int = 10,
        difficulty: str = "intermediate",
        question_type: str = "multiple_choice",
        objective: str = "understand",
    ) -> Dict[str, Any]:
        """
        Generate assessment questions — mirrors assessment engine._create_batched_prompt().
        """
        dist_desc = (
            f"- {total_count}x {question_type} "
            f"({difficulty} level, objective: {objective})"
        )
        prompt = f"""
    Generate a set of high-quality assessment questions based on the following content.

    TOTAL QUESTIONS TO GENERATE: {total_count}
    DISTRIBUTION:
    {dist_desc}

    RESPONSE FORMAT:
    {{
      "questions": [
        {{
          "question_text": "The question text",
          "question_type": "multiple_choice|short_answer|essay|true_false",
          "difficulty_level": "beginner|intermediate|advanced|expert",
          "learning_objective": "remember|understand|apply|analyze|evaluate|create",
          "correct_answer": "The correct answer",
          "options": ["option1", "option2", "option3", "option4"],
          "hint": "A helpful hint",
          "explanation": "Detailed explanation",
          "knowledge_area": "Main topic",
          "estimated_time_seconds": 60
        }}
      ]
    }}

    CONTENT:
    {content[:8000]}
    """
        result = self.generate_text(
            prompt, temperature=0.7, max_tokens=total_count * 250, response_format="json"
        )
        if result.get("fallback"):
            return {"questions": []}
        try:
            return json.loads(_extract_json(result["text"]))
        except Exception as exc:
            logger.error("generate_questions parse error: %s", exc)
            return {"questions": []}

    def generate_report(
        self,
        data: Dict[str, Any],
        report_type: str = "assessment",
    ) -> Dict[str, Any]:
        """
        Generate a narrative summary report (assessment or interview).
        """
        prompt = f"""
You are an expert career advisor writing a performance report.

Report type: {report_type}
Data:
{json.dumps(data, indent=2)[:3000]}

Generate a concise report as a JSON object:
{{
  "summary": "2-3 sentence overall summary",
  "highlights": ["key strength 1", "key strength 2"],
  "recommendations": ["actionable recommendation 1", "actionable recommendation 2"],
  "readiness_label": "Not Ready|Developing|Project Ready|High Performer"
}}

Return only valid JSON.
"""
        result = self.generate_text(prompt, temperature=0.3, max_tokens=600)
        if result.get("fallback"):
            return {"summary": "", "highlights": [], "recommendations": [], "readiness_label": "Unknown"}
        try:
            return json.loads(_extract_json(result["text"]))
        except Exception as exc:
            logger.error("generate_report parse error: %s", exc)
            return {"summary": "", "highlights": [], "recommendations": [], "readiness_label": "Unknown"}


# Module-level singletons
ollama_provider = OllamaProvider()
qwen_provider = ollama_provider
