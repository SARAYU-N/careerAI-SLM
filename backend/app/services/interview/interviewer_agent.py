import asyncio
import uuid
import logging
from typing import Dict, Any, List, Optional
from app.services.storage_service import StorageService
from app.services.interview.state_manager import InterviewState
from app.services.interview.topic_tracker import TopicTracker
from app.services.interview.question_router import QuestionRouter
from app.services.interview.followup_generator import FollowupGenerator
from app.services.interview.evaluator import get_evaluator_service
from app.services.interview.resume_parser import ResumeParser
from app.services.ai_gateway import ai_gateway

logger = logging.getLogger(__name__)

class InterviewerAgent:
    """Conversational Interview Agent coordinating stages, memory, and follow-ups."""

    @staticmethod
    def get_stage_for_question(questions_asked: int, max_questions: int) -> str:
        stages = [
            "introduction",
            "resume_discussion",
            "technical_questions",
            "scenario_questions",
            "behavioral_questions",
            "wrap_up"
        ]
        if questions_asked >= max_questions - 1:
            return "wrap_up"
        index = int((questions_asked / (max_questions - 1)) * 5)
        index = max(0, min(5, index))
        return stages[index]

    @staticmethod
    async def generate_stage_question(
        stage: str,
        topic: str,
        role: Optional[str],
        resume_summary: Optional[str],
        user_id: str,
        answered_topics: Optional[List[str]] = None,
        missing_skills: Optional[List[str]] = None,
        confidence_level: str = "medium",
    ) -> str:
        """Generates a contextual stage question using AI Gateway."""
        _stage_directive = {
            "introduction":         "Warm opening — ask about their background or journey into this field.",
            "resume_discussion":    "Deep-dive into a specific project or technology from their resume.",
            "technical_questions":  "Sharp implementation-level question on the topic.",
            "scenario_questions":   "System design or trade-off scenario related to the topic.",
            "behavioral_questions": "STAR-format past-experience question on the topic.",
            "wrap_up":              "Ask if they have questions or anything else to share.",
        }
        directive = _stage_directive.get(stage, "Ask a relevant technical question on the topic.")
        if confidence_level == "low":
            directive += " Simplify — ask a clarifying version."
        elif confidence_level == "high":
            directive += " Escalate — probe an edge case or deeper concept."

        resume_line = f"Resume: {resume_summary[:600]}\n" if resume_summary and resume_summary not in ("NA", "Not specified") else ""
        covered_line = f"Skip (already covered): {', '.join(answered_topics[-6:])}\n" if answered_topics else ""
        gaps_line = f"Probe these gaps if relevant: {', '.join(missing_skills[:4])}\n" if missing_skills else ""

        prompt = (
            f"Technical interviewer. One question only. No preamble.\n\n"
            f"Role: {role or 'Software Engineer'} | Topic: {topic}\n"
            f"{resume_line}"
            f"{covered_line}"
            f"{gaps_line}"
            f"Stage: {directive}\n\n"
            f"Question:"
        )
        try:
            res = await ai_gateway.generate_content(
                prompt=prompt,
                user_id=user_id or "system_user",
                task_type="interview_question",
                use_cache=False
            )
            text = res.get("text", "").strip()
            if text:
                return text
        except Exception as e:
            logger.warning(f"Failed to generate stage question using AI Gateway: {e}")

        # Static fallbacks if AI Gateway fails
        fallback_map = {
            "introduction": "Could you introduce yourself and walk me through your background?",
            "resume_discussion": f"Looking at your resume, can you explain a project where you used {topic}?",
            "technical_questions": f"How does {topic} work under the hood, and what are its key features?",
            "scenario_questions": f"Imagine you have a performance issue related to {topic}. How would you diagnose and optimize it?",
            "behavioral_questions": f"Tell me about a time you had to make a tough technical decision related to {topic}.",
            "wrap_up": "Do you have any questions for me, or is there anything else you'd like to share about your fit for the role?"
        }
        return fallback_map.get(stage, f"Can you describe your experience with {topic}?")

    @classmethod
    async def start_session(
        cls,
        interview_type: str,
        role: Optional[str] = None,
        mode: str = "text",
        max_questions: int = 6,
        user_id: Optional[str] = None,
        resume_filename: Optional[str] = None,
        extracted_text: Optional[str] = None,
        resume_summary: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Starts a new conversational interview session."""
        session_id = str(uuid.uuid4())
        
        # Determine first question (Stage 1: introduction)
        first_stage = "introduction"
        first_topic = "introduction"
        first_question = await cls.generate_stage_question(
            stage=first_stage,
            topic=first_topic,
            role=role,
            resume_summary=resume_summary or "NA",
            user_id=user_id or "system_user"
        )

        state = InterviewState(
            asked_questions=[first_question],
            answered_topics=[],
            current_topic=first_topic,
            confidence_level="medium",
            interview_stage=first_stage,
            follow_up_history=[],
            follow_up_count=0
        )

        # Store session in MongoDB
        mongo_id = await StorageService.store_interview_session(
            session_id=session_id,
            interview_type=interview_type,
            user_id=user_id,
            role=role,
            mode=mode,
            resume_filename=resume_filename,
            max_questions=max_questions,
        )

        # Update MongoDB with initial question and state details
        await StorageService.update_interview_session(
            session_id=session_id,
            update_data={
                "current_question": first_question,
                "current_stage": first_stage,
                "resume_summary": resume_summary or "NA",
                "extracted_text": extracted_text or "",
                "interview_state": state.to_dict()
            }
        )

        session = await StorageService.get_interview_session(session_id)
        session["mongo_id"] = mongo_id
        return session

    @classmethod
    async def submit_answer(cls, session_id: str, answer: str) -> Dict[str, Any]:
        """Processes user response, updates interview state, and returns next turn."""
        session = await StorageService.get_interview_session(session_id)
        if not session:
            raise ValueError("Session not found")

        if session.get("is_finished"):
            return session

        user_id = session.get("user_id") or "system_user"
        current_question = session.get("current_question", "")
        current_stage = session.get("current_stage", "introduction")
        interview_type = session.get("interview_type", "resume")
        role = session.get("role")
        resume_summary = session.get("resume_summary", "NA")
        extracted_text = session.get("extracted_text", "")
        max_questions = int(session.get("max_questions", 6))

        # 1. Load Interview Memory
        state = InterviewState.from_dict(session.get("interview_state"))

        # 2. Analyze Answer (Confidence, Sentiment, Topics) — heuristic only, no Gemini call
        analysis = TopicTracker.heuristic_extract(answer)
        analysis["answer_text"] = answer  # needed by FollowupGenerator word count check

        # 3. Evaluate answer metrics — offload to thread pool so the blocking
        # generate_content_sync Gemini call doesn't stall the event loop.
        evaluator = get_evaluator_service()
        evaluation = await asyncio.to_thread(
            evaluator.evaluate_answer_response,
            current_question,
            answer,
            interview_type,
            current_stage,
            role,
            resume_summary,
        )

        # Append to transcript
        transcript_item = {
            "question": current_question,
            "answer": answer,
            "evaluation": evaluation,
        }
        transcript = list(session.get("transcript", []))
        transcript.append(transcript_item)

        # 4. Update Answered Topics
        for skill in analysis.get("skills", []):
            if skill.lower() not in [t.lower() for t in state.answered_topics]:
                state.answered_topics.append(skill)
        if state.current_topic and state.current_topic.lower() not in [t.lower() for t in state.answered_topics]:
            state.answered_topics.append(state.current_topic)

        # Update confidence level
        state.confidence_level = analysis.get("confidence", "medium")

        # Increment turn count
        questions_asked = int(session.get("questions_asked", 0)) + 1

        # Check if the interview has reached max limit
        if questions_asked >= max_questions:
            report = await cls._build_ai_report(transcript)
            updates = {
                "transcript": transcript,
                "questions_asked": questions_asked,
                "current_question": "Interview completed. Thank you for your time!",
                "current_stage": "wrap_up",
                "status": "completed",
                "is_finished": True,
                "final_report": report,
                "interview_state": state.to_dict()
            }
            await StorageService.update_interview_session(session_id, updates)
            await StorageService.mark_interview_completed(session_id, report)
            return await StorageService.get_interview_session(session_id)

        # 5. Dynamic Follow-Up Generation
        is_followup = FollowupGenerator.should_follow_up(state, analysis)
        next_question = ""
        next_stage = current_stage
        next_topic = state.current_topic or "general"

        if is_followup:
            logger.info("Followup Generator triggered for conversational depth.")
            next_question = await FollowupGenerator.generate_followup(
                previous_question=current_question,
                previous_answer=answer,
                analysis=analysis,
                user_id=user_id,
                resume_summary=resume_summary,
            )
            state.follow_up_count += 1
            # Add to follow-up history
            state.follow_up_history.append({
                "topic": state.current_topic,
                "question": next_question,
                "parent_question": current_question,
                "parent_answer": answer
            })
        else:
            # Progress stage and select new topic
            state.follow_up_count = 0
            next_stage = cls.get_stage_for_question(questions_asked, max_questions)
            
            # Retrieve missing skills if available from profile analysis
            missing_skills = []
            if user_id:
                try:
                    latest_analysis = await StorageService.list_analysis_results(user_id=user_id, limit=1)
                    if latest_analysis:
                        missing_skills = latest_analysis[0].get("missing_skills", [])
                except Exception as ex:
                    logger.warning(f"Error fetching missing skills: {ex}")

            next_topic = QuestionRouter.get_next_topic(
                role=role,
                resume_summary=resume_summary,
                extracted_text=extracted_text,
                previous_answer_skills=analysis.get("skills", []),
                answered_topics=state.answered_topics,
                asked_questions=state.asked_questions,
                missing_skills=missing_skills
            )

            next_question = await cls.generate_stage_question(
                stage=next_stage,
                topic=next_topic,
                role=role,
                resume_summary=resume_summary,
                user_id=user_id,
                answered_topics=state.answered_topics,
                missing_skills=missing_skills,
                confidence_level=state.confidence_level,
            )
            
            state.current_topic = next_topic
            state.interview_stage = next_stage

        # Keep track of asked questions in state
        state.asked_questions.append(next_question)

        # Save session updates to DB
        updates = {
            "transcript": transcript,
            "questions_asked": questions_asked,
            "current_question": next_question,
            "current_stage": next_stage,
            "last_answer": answer,
            "last_question_type": next_stage,
            "interview_state": state.to_dict(),
            "topics_covered": state.answered_topics
        }
        await StorageService.update_interview_session(session_id, updates)
        
        return await StorageService.get_interview_session(session_id)

    @staticmethod
    async def _generate_resume_summary(extracted_text: str, user_id: str = "system") -> str:
        """Use Gemini to generate a structured resume summary. Falls back to heuristic."""
        if not extracted_text or len(extracted_text.strip()) < 50:
            return ResumeParser.generate_summary(extracted_text) if extracted_text else "NA"

        prompt = (
            "Summarize this resume in 3-5 sentences. Be specific and concise.\n"
            "Cover: technical skills, years of experience, notable projects, target role.\n\n"
            f"Resume:\n{extracted_text[:3000]}\n\n"
            "Summary:"
        )
        try:
            res = await ai_gateway.generate_content(
                prompt=prompt,
                user_id=user_id,
                task_type="resume_summary",
                use_cache=True,
            )
            text = res.get("text", "").strip()
            if text and len(text) > 20:
                return text
        except Exception as exc:
            logger.warning("AI resume summary failed, using heuristic: %s", exc)

        return ResumeParser.generate_summary(extracted_text)

    @classmethod
    async def _build_ai_report(cls, transcript: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Build final report with heuristic scores + Gemini narrative summary."""
        report = cls._build_final_report(transcript)

        strengths_text = ", ".join(report["strengths"][:5]) or "none noted"
        weaknesses_text = ", ".join(report["weaknesses"][:5]) or "none noted"

        prompt = (
            f"Write a 2-3 sentence interview performance summary for a candidate.\n"
            f"Score: {report['average_score']}/100 ({report['readiness_label']})\n"
            f"Strengths: {strengths_text}\n"
            f"Areas to improve: {weaknesses_text}\n"
            f"Questions answered: {report['questions_asked']}\n\n"
            f"Be direct, specific, and constructive. Summary:"
        )
        try:
            res = await ai_gateway.generate_content(
                prompt=prompt,
                user_id="system",
                task_type="interview_analysis",
                use_cache=False,
            )
            text = res.get("text", "").strip()
            if text:
                report["ai_summary"] = text
        except Exception as exc:
            logger.warning("AI report narrative failed: %s", exc)

        return report

    @staticmethod
    def _build_final_report(transcript: List[Dict[str, Any]]) -> Dict[str, Any]:
        total_score = 0
        count = 0
        strengths: List[str] = []
        weaknesses: List[str] = []

        for item in transcript:
            evaluation = item.get("evaluation", {}) or {}
            total_score += int(evaluation.get("total_score", 0))
            count += 1

            for strength in evaluation.get("strengths", []) or []:
                if strength not in strengths:
                    strengths.append(strength)

            for weakness in evaluation.get("weaknesses", []) or []:
                if weakness not in weaknesses:
                    weaknesses.append(weakness)

        # Normalise: each answer's total_score is 0-12 (4 components × 0-3).
        # Convert to a 0-100 percentage so the report UI and admin dashboard use the same scale.
        raw_avg = (total_score / count) if count else 0.0
        average_score = round((raw_avg / 12.0) * 100, 1)

        recommendations: List[str] = []
        weak_text = " ".join(weaknesses).lower()

        if "detail" in weak_text or "short" in weak_text or "brief" in weak_text:
            recommendations.append("Provide more detailed and structured answers.")
        if "technical" in weak_text:
            recommendations.append("Include more technical depth and implementation details.")
        if "clarity" in weak_text or "clear" in weak_text:
            recommendations.append("Organize your answers more clearly using concrete examples.")
        if "backend" in weak_text:
            recommendations.append("Strengthen backend-specific explanations with APIs, databases, and security examples.")
        if "frontend" in weak_text:
            recommendations.append("Strengthen frontend-specific explanations with UI, state, and performance examples.")

        if not recommendations:
            recommendations.append("Continue practicing concise, structured, and example-driven interview responses.")

        # Thresholds on the 0-100 scale
        if average_score >= 75:
            readiness_label = "Highly Ready"
        elif average_score >= 50:
            readiness_label = "Moderately Ready"
        else:
            readiness_label = "Needs Improvement"

        return {
            "total_score": total_score,
            "average_score": average_score,
            "strengths": strengths[:10],
            "weaknesses": weaknesses[:10],
            "recommendations": recommendations[:5],
            "readiness_label": readiness_label,
            "questions_asked": count,
        }
