"""
Interview LLM service — question generation and evaluation.

evaluate_answer() delegates to GeminiEvaluationService (canonical implementation).
generate_question() routes through ai_gateway.generate_content_sync().
No direct Gemini client in this file.
"""

import os
import json
import logging
from typing import Optional, Dict, Any, List
from google.genai import types
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)


class GeminiService:
    """Interview LLM orchestrator: question generation and evaluation fallback."""

    def __init__(self):
        self.model = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
        logger.info(f"GeminiService: model={self.model}")

    def _extract_json(self, text: str) -> Dict[str, Any]:
        """Extract JSON robustly from a model response string."""
        text = text.strip()
        logger.info(f"Raw response for JSON extraction (first 200 chars): {text[:200]}")

        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass

        if "```json" in text:
            try:
                candidate = text.split("```json", 1)[1].split("```", 1)[0].strip()
                return json.loads(candidate)
            except Exception:
                pass

        if "```" in text:
            try:
                candidate = text.split("```", 1)[1].split("```", 1)[0].strip()
                return json.loads(candidate)
            except Exception:
                pass

        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(text[start:end + 1])
            except Exception:
                pass

        raise ValueError("Could not parse JSON from model response")

    def _default_evaluation(self) -> Dict[str, Any]:
        return {
            "correctness": 1,
            "completeness": 1,
            "technical_depth": 1,
            "clarity": 2,
            "total_score": 5,
            "feedback": "Answer recorded. Evaluation fallback was used.",
            "strengths": ["Response was submitted"],
            "weaknesses": ["Needs more technical detail"],
            "follow_up_needed": True,
        }

    def _default_question_payload(self, current_stage: str, interview_type: str) -> Dict[str, Any]:
        fallback_question_map = {
            "intro": "Can you briefly introduce yourself and explain your relevant background?",
            "resume_deep_dive": "Can you explain one of the key projects from your resume in more detail?",
            "project_details": "Can you walk me through the scope and goals of that project?",
            "role_contribution": "What was your specific role and contribution in that project?",
            "technical_deep_dive": "What technologies and tools did you use, and why did you choose them?",
            "technical_skills": "Which technical skills would you like to highlight from your experience?",
            "role_technical": "Can you describe how you would solve a technical problem relevant to this role?",
            "follow_up": "Can you elaborate on the technical decisions you mentioned earlier?",
            "wrap_up": "How do you think your skills and experience fit this opportunity?",
        }
        return {
            "question": fallback_question_map.get(current_stage, "Can you tell me more about your experience?"),
            "question_type": current_stage,
            "target_topic": interview_type,
            "reason": "Fallback question used because AI generation was unavailable.",
        }

    def evaluate_answer(
        self,
        question: str,
        answer: str,
        interview_type: str,
        context: Optional[str] = None,
        role: Optional[str] = None,
        current_stage: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Evaluate candidate answer.
        Delegates to GeminiEvaluationService (canonical implementation).
        Falls back to default scores only if evaluation service is unavailable.
        """
        try:
            from app.services.interview.evaluation_llm_service import get_gemini_evaluation_service
            result = get_gemini_evaluation_service().evaluate_answer(
                question=question,
                answer=answer,
                interview_type=interview_type,
                current_stage=current_stage,
                role=role,
            )
            if result is not None:
                return result
        except Exception as e:
            logger.warning(f"GeminiService: delegation to GeminiEvaluationService failed: {e}")

        logger.warning("GeminiService: using default evaluation fallback.")
        return self._default_evaluation()

    def generate_question(
        self,
        interview_type: str,
        current_stage: str,
        context: Optional[str] = None,
        role: Optional[str] = None,
        resume_summary: Optional[str] = None,
        previous_question: Optional[str] = None,
        previous_answer: Optional[str] = None,
        topics_covered: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Generate the next interview question via AI Gateway."""
        from app.services.ai_gateway import ai_gateway

        fallback = self._default_question_payload(current_stage, interview_type)

        if not ai_gateway.gemini_client:
            logger.warning("GeminiService: AI Gateway client unavailable; using fallback question.")
            return fallback

        try:
            prompt = f"""
You are an expert technical interviewer generating the next interview question.

Interview type: {interview_type}
Current stage: {current_stage}
Target role: {role or "Not provided"}
Resume summary: {resume_summary or "Not provided"}
Additional context: {context or "None"}
Previous question: {previous_question or "None"}
Previous answer: {previous_answer or "None"}
Topics already covered: {", ".join(topics_covered or []) if topics_covered else "None"}

Generate ONE strong next interview question that:
- matches the current stage
- is relevant to the role or resume context
- avoids repeating previous topics
- sounds natural and professional
- **CRITICAL**: If the candidate's previous answer mentioned a unique technical term, tool, or project detail, ask a smart follow-up about it to test their depth.
- Do not get side-tracked; keep the interview moving toward a full assessment.
- is concise

Return ONLY a valid JSON object with this exact structure:
{{
  "question": "the next interview question",
  "question_type": "{current_stage}",
  "target_topic": "main topic being assessed",
  "reason": "why this question is appropriate now"
}}
""".strip()

            result = ai_gateway.generate_content_sync(
                prompt=prompt,
                user_id="system",
                task_type="interview_question_generation",
                config=types.GenerateContentConfig(
                    temperature=0.5,
                    max_output_tokens=250,
                    response_mime_type="application/json",
                ),
            )

            if result.get("fallback") or result.get("error"):
                logger.warning("GeminiService: AI Gateway fallback for question generation.")
                return fallback

            payload = self._extract_json(result["text"])

            if not isinstance(payload.get("question"), str) or not payload["question"].strip():
                logger.warning("GeminiService: question payload invalid; using fallback.")
                return fallback

            payload["question"] = payload["question"].strip()
            payload["question_type"] = str(payload.get("question_type") or current_stage)
            payload["target_topic"] = str(payload.get("target_topic") or interview_type)
            payload["reason"] = str(payload.get("reason") or "Generated by AI Gateway.")

            logger.info(f"GeminiService: question generated for stage '{current_stage}'.")
            return payload

        except Exception as e:
            logger.error(f"GeminiService: error generating question: {e}")
            return fallback


_gemini_service: Optional[GeminiService] = None


def get_gemini_service() -> GeminiService:
    """Get or create GeminiService singleton."""
    global _gemini_service
    if _gemini_service is None:
        _gemini_service = GeminiService()
    return _gemini_service
