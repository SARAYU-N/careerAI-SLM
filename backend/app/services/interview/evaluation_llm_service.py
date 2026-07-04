import json
import logging
from typing import Optional, Dict, Any

from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)


class GeminiEvaluationService:
    """
    Canonical interview answer evaluation service.
    All evaluation prompt logic lives here — llm_service.GeminiService delegates to this class.
    Routes through ai_gateway.generate_content_sync() — no direct Gemini client.
    """

    def is_available(self) -> bool:
        from app.services.ai_gateway import ai_gateway
        return ai_gateway.gemini_client is not None

    def _extract_json_text(self, raw_text: str) -> Optional[str]:
        if not raw_text:
            return None

        text = raw_text.strip()

        if text.startswith("```"):
            text = text.strip("`").strip()
            if text.lower().startswith("json"):
                text = text[4:].strip()

        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end == -1 or end <= start:
            return None

        return text[start:end + 1]

    def _sanitize_result(self, result: Dict[str, Any]) -> Dict[str, Any]:
        def clamp_score(value: Any) -> int:
            try:
                value = int(value)
            except Exception:
                value = 0
            return max(0, min(3, value))

        correctness = clamp_score(result.get("correctness", 0))
        completeness = clamp_score(result.get("completeness", 0))
        technical_depth = clamp_score(result.get("technical_depth", 0))
        clarity = clamp_score(result.get("clarity", 0))

        strengths = result.get("strengths", [])
        weaknesses = result.get("weaknesses", [])

        if not isinstance(strengths, list):
            strengths = [str(strengths)] if strengths else []
        if not isinstance(weaknesses, list):
            weaknesses = [str(weaknesses)] if weaknesses else []

        strengths = [str(item).strip() for item in strengths if str(item).strip()]
        weaknesses = [str(item).strip() for item in weaknesses if str(item).strip()]

        feedback = str(result.get("feedback", "")).strip()
        follow_up_needed = bool(result.get("follow_up_needed", False))

        total_score = correctness + completeness + technical_depth + clarity

        return {
            "correctness": correctness,
            "completeness": completeness,
            "technical_depth": technical_depth,
            "clarity": clarity,
            "total_score": total_score,
            "feedback": feedback,
            "strengths": strengths,
            "weaknesses": weaknesses,
            "follow_up_needed": follow_up_needed,
        }

    def evaluate_answer(
        self,
        question: str,
        answer: str,
        interview_type: str,
        current_stage: Optional[str] = None,
        role: Optional[str] = None,
        resume_summary: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Evaluate one answer with Gemini via AI Gateway.
        Returns a sanitized evaluation dict, or None on any failure.
        """
        from app.services.ai_gateway import ai_gateway

        if not self.is_available():
            return None

        prompt = f"""
You are an expert technical interviewer.

Evaluate the candidate's answer using this rubric:
- correctness: 0 to 3
- completeness: 0 to 3
- technical_depth: 0 to 3
- clarity: 0 to 3

Context:
- interview_type: {interview_type}
- current_stage: {current_stage or "unknown"}
- role: {role or "N/A"}
- resume_summary: {resume_summary or "N/A"}

Question:
{question}

Candidate Answer:
{answer}

Return ONLY valid JSON in this exact structure:
{{
  "correctness": 0,
  "completeness": 0,
  "technical_depth": 0,
  "clarity": 0,
  "feedback": "short overall feedback",
  "strengths": ["strength 1", "strength 2"],
  "weaknesses": ["weakness 1", "weakness 2"],
  "follow_up_needed": false
}}

Scoring guidance:
- 0 = missing / incorrect / unusable
- 1 = weak / vague / minimal
- 2 = acceptable / partially detailed
- 3 = strong / accurate / well-explained

Rules:
- return JSON only
- do not use markdown
- do not add explanation before or after JSON
""".strip()

        try:
            result = ai_gateway.generate_content_sync(
                prompt=prompt,
                user_id="system",
                task_type="interview_evaluation",
            )

            if result.get("fallback") or result.get("error"):
                logger.warning(
                    "GeminiEvaluationService: AI Gateway returned fallback — %s",
                    result.get("error", "unknown"),
                )
                return None

            raw_text = result.get("text")
            if not raw_text:
                logger.warning("GeminiEvaluationService: empty response from AI Gateway.")
                return None

            json_text = self._extract_json_text(raw_text)
            if not json_text:
                logger.warning(
                    "GeminiEvaluationService: could not extract JSON. Raw: %s",
                    raw_text[:500],
                )
                return None

            parsed = json.loads(json_text)
            sanitized = self._sanitize_result(parsed)
            logger.info(
                "GeminiEvaluationService: evaluation succeeded. Score: %s/12",
                sanitized["total_score"],
            )
            return sanitized

        except Exception as exc:
            logger.error(f"GeminiEvaluationService: evaluation error: {exc}")
            return None


_gemini_evaluation_service: Optional[GeminiEvaluationService] = None


def get_gemini_evaluation_service() -> GeminiEvaluationService:
    global _gemini_evaluation_service
    if _gemini_evaluation_service is None:
        _gemini_evaluation_service = GeminiEvaluationService()
    return _gemini_evaluation_service
