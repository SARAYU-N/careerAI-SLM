from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Depends
from fastapi.responses import FileResponse
from typing import Dict, Any
import os
import asyncio
import shutil
import hashlib
import time
import logging
from datetime import datetime
from pathlib import Path

from app.services.assessment import (
    AdvancedAssessmentConfig,
    AdaptiveAssessmentEngine,
    AdvancedGradingEngine,
    DatabaseManager,
    LearnerProfile,
    AssessmentMode,
)
from app.services.assessment.report_generator import AssessmentReportGenerator
from app.core.database import get_db
from app.routes.auth import require_candidate, require_admin, get_current_user

router = APIRouter(prefix="/api/assessment", tags=["Assessment"])
logger = logging.getLogger(__name__)

# Initialize engines (DatabaseManager now backed by MongoDB via PyMongo)
config          = AdvancedAssessmentConfig()
db_manager      = DatabaseManager()
adaptive_engine = AdaptiveAssessmentEngine(config)
grading_engine  = AdvancedGradingEngine(config)
report_generator = AssessmentReportGenerator()

# In-memory primary cache: session_id → {questions, start_time, document_name}
# Motor MongoDB is the persistence fallback so sessions survive server restarts.
assessment_sessions: Dict[str, Dict] = {}

_SESSION_TTL_SECONDS = 14_400  # 4 hours


# ── Active session persistence (Motor async) ──────────────────────────────────

async def _persist_session(session_id: str, session_data: dict) -> None:
    """Write an active (in-progress) assessment session to MongoDB."""
    try:
        db = get_db()
        await db.active_assessment_sessions.update_one(
            {"session_id": session_id},
            {
                "$set": {
                    "session_id":    session_id,
                    "data":          session_data,
                    "created_at":    datetime.utcnow(),
                }
            },
            upsert=True,
        )
    except Exception as exc:
        logger.warning(f"[session-persist] MongoDB write failed: {exc}")


async def _load_session(session_id: str) -> dict | None:
    """Load a session from MongoDB when not found in memory (e.g., after restart)."""
    try:
        db = get_db()
        doc = await db.active_assessment_sessions.find_one({"session_id": session_id})
        if not doc:
            return None
        # Honour TTL: reject sessions older than 4 hours
        created = doc.get("created_at")
        if created and (datetime.utcnow() - created).total_seconds() > _SESSION_TTL_SECONDS:
            await db.active_assessment_sessions.delete_one({"session_id": session_id})
            return None
        return doc.get("data")
    except Exception:
        return None


async def _delete_active_session(session_id: str) -> None:
    """Remove a completed/expired active session from MongoDB."""
    try:
        db = get_db()
        await db.active_assessment_sessions.delete_one({"session_id": session_id})
    except Exception:
        pass


# ── File helpers ──────────────────────────────────────────────────────────────

def _save_uploaded_file(file: UploadFile) -> str:
    uploads_dir = Path("uploads")
    uploads_dir.mkdir(exist_ok=True)
    safe_name = Path(file.filename or "upload").name
    file_path = uploads_dir / safe_name
    with file_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return str(file_path)


def _extract_document_content(filepath: str) -> str:
    path = Path(filepath)
    ext  = path.suffix.lower()
    content = ""
    try:
        if ext == ".pdf":
            import fitz
            doc = fitz.open(filepath)
            for page in doc:
                content += page.get_text()
            doc.close()
        elif ext == ".docx":
            from docx import Document
            doc = Document(filepath)
            for para in doc.paragraphs:
                content += para.text + "\n"
        elif ext == ".pptx":
            from pptx import Presentation
            prs = Presentation(filepath)
            for slide in prs.slides:
                for shape in slide.shapes:
                    if hasattr(shape, "text"):
                        content += shape.text + "\n"
        elif ext == ".txt":
            with open(filepath, "r", encoding="utf-8") as f:
                content = f.read()
    except Exception as e:
        logger.error(f"Error extracting content: {e}")
    return content


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("/health")
async def health():
    return {
        "status": "healthy",
        "version": "2.0",
        "storage": "mongodb",
        "features": [
            "adaptive_assessment",
            "learning_analytics",
            "personalized_feedback",
            "difficulty_adaptation",
        ],
    }


@router.get("/learner/profile/{learner_id}")
async def get_learner_profile(learner_id: str, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin" and learner_id != str(current_user["_id"]):
        raise HTTPException(status_code=404, detail="Learner profile not found")
    profile = await asyncio.to_thread(db_manager.load_learner_profile, learner_id)
    if not profile:
        profile = LearnerProfile(learner_id=learner_id)
        await asyncio.to_thread(db_manager.save_learner_profile, profile)
    return {
        "profile": {
            "learner_id":    profile.learner_id,
            "streak_count":  profile.streak_count,
            "knowledge_areas": profile.knowledge_areas,
            "average_score": profile.average_score,
        },
        "analytics": {
            "recent_performance": {
                "average_score":      round(profile.average_score, 1),
                "sessions_completed": profile.total_questions_attempted // 10,
                "improvement_trend":  0.0,
            }
        },
    }


@router.post("/generate/adaptive")
async def generate_adaptive_assessment(
    document:    UploadFile = File(...),
    mode:        str  = Form("adaptive"),
    review_mode: bool = Form(False),
    mcq_count:   int  = Form(10),
    saq_count:   int  = Form(3),
    essay_count: int  = Form(1),
    current_user: dict = Depends(require_candidate),
):
    learner_id = str(current_user["_id"])
    try:
        config.mcq_count   = mcq_count
        config.saq_count   = saq_count
        config.essay_count = essay_count

        start_time = time.time()
        filepath   = await asyncio.to_thread(_save_uploaded_file, document)
        content    = await asyncio.to_thread(_extract_document_content, filepath)
        logger.info(f"File extraction took {time.time() - start_time:.2f}s")

        if not content or content.isspace():
            raise HTTPException(status_code=400, detail="Could not extract text from the document.")

        gen_start       = time.time()
        assessment_data = await asyncio.to_thread(
            adaptive_engine.create_adaptive_assessment, content, learner_id, AssessmentMode(mode)
        )
        logger.info(f"AI generation took {time.time() - gen_start:.2f}s")

        if not assessment_data.get("questions"):
            raise HTTPException(
                status_code=500,
                detail="AI failed to generate any questions. Please try again or check your API quota.",
            )

        if review_mode:
            document_name = Path(filepath).name
            await asyncio.to_thread(
                db_manager.save_question_drafts,
                assessment_data.get("questions", []),
                document_name=document_name,
                created_by_learner_id=learner_id,
                status="draft",
            )
            return {
                "status":       "queued_for_review",
                "draft_count":  len(assessment_data.get("questions", [])),
                "document_name": document_name,
            }

        session_id = hashlib.md5(f"{learner_id}{time.time()}".encode()).hexdigest()[:12]
        assessment_data["session_id"]  = session_id
        assessment_data["start_time"]  = datetime.now().isoformat()

        session_payload = {
            "questions":     assessment_data["questions"],
            "start_time":    assessment_data["start_time"],
            "document_name": document.filename,
            "learner_id":    learner_id,
        }
        # Primary: in-memory cache; Secondary: MongoDB for restart survival
        assessment_sessions[session_id] = session_payload
        await _persist_session(session_id, session_payload)

        return assessment_data

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating assessment: {e}")
        raise HTTPException(status_code=500, detail="Error generating assessment")


@router.post("/generate/topic")
async def generate_topic_assessment(data: Dict[str, Any], current_user: dict = Depends(require_candidate)):
    """Generate assessment questions from a topic name — no file upload needed.
    Uses a direct LLM call with a focused prompt instead of the heavy adaptive engine."""
    try:
        topic      = (data.get("topic") or "").strip()
        learner_id = str(current_user["_id"])
        mode       = data.get("mode", "quiz")
        mcq_count  = min(int(data.get("mcq_count", 10)), 20)
        difficulty = (data.get("difficulty") or "medium").lower()

        if not topic:
            raise HTTPException(status_code=400, detail="Topic is required.")
        if len(topic) > 200:
            raise HTTPException(status_code=400, detail="Topic must be under 200 characters.")

        difficulty_instruction = {
            "easy":   "Focus on fundamental concepts, definitions, and basic recall.",
            "medium": "Cover applied concepts, comparisons, and intermediate problem-solving.",
            "hard":   "Test advanced concepts, edge cases, architecture decisions, and deep analysis.",
        }.get(difficulty, "Cover a range of difficulty levels.")

        from app.services.ai.qwen_provider import ollama_provider

        prompt = f"""Generate exactly {mcq_count} multiple-choice questions about: {topic}

Difficulty: {difficulty}
{difficulty_instruction}

Rules:
- Each question must have exactly 4 options and one correct answer.
- Cover different sub-topics within "{topic}" for breadth.
- Include practical scenario-based questions, not just definitions.
- Options should be plausible — no obviously wrong distractors.
- IMPORTANT: Each question MUST have a unique "knowledge_area" — a specific sub-topic within "{topic}" (e.g., for "Python Decorators and Closures": use "Decorator Syntax", "Closures & Scope", "functools.wraps", "Decorator Factories", etc.). Do NOT use the same knowledge_area for all questions.

Return ONLY a JSON object in this exact format:
{{
  "questions": [
    {{
      "question_text": "The question",
      "question_type": "multiple_choice",
      "difficulty_level": "{difficulty}",
      "correct_answer": "The correct option text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "explanation": "Why this is correct",
      "knowledge_area": "Specific Sub-Topic Name",
      "estimated_time_seconds": 60
    }}
  ]
}}"""

        gen_start = time.time()
        result = await asyncio.to_thread(
            ollama_provider.generate_text,
            prompt=prompt,
            temperature=0.7,
            max_tokens=mcq_count * 300,
            response_format="json",
        )
        logger.info(f"Topic assessment LLM call took {time.time() - gen_start:.2f}s for topic='{topic}'")

        if result.get("fallback") or result.get("error"):
            logger.warning(f"Ollama failed for topic assessment: {result.get('error')}")
            from app.services.ai_gateway import ai_gateway
            result = ai_gateway.generate_content_sync(
                prompt=prompt, user_id=learner_id, task_type="assessment_question_gen",
            )
            if result.get("fallback") or result.get("error"):
                raise HTTPException(status_code=500, detail="AI failed to generate questions. Try again.")

        import json as _json
        from app.services.ai.qwen_provider import _extract_json
        raw = _extract_json(result["text"])
        parsed = _json.loads(raw)
        questions = parsed.get("questions", [])

        import hashlib as _hashlib
        for i, q in enumerate(questions):
            q["question_id"] = _hashlib.md5(f"{q.get('question_text','')}{time.time()}{i}".encode()).hexdigest()[:8]
            q.setdefault("question_type", "multiple_choice")
            q.setdefault("difficulty_level", difficulty)
            q.setdefault("learning_objective", "understand")
            q.setdefault("hint", "")
            q.setdefault("knowledge_area", topic)
            q.setdefault("estimated_time_seconds", 60)
            q.setdefault("source_location", {})
            q.setdefault("source_quote", "")
            q.setdefault("tags", [topic])
            q.setdefault("created_timestamp", datetime.now().isoformat())
            q.setdefault("times_asked", 0)
            q.setdefault("correct_attempts", 0)
            q.setdefault("average_time_taken", 0.0)
            q.setdefault("discrimination_index", 0.0)

        valid_questions = [q for q in questions if q.get("question_text") and q.get("correct_answer") and len(q.get("options", [])) >= 2]

        assessment_data = {
            "questions": valid_questions,
            "assessment_metadata": {
                "source": "topic",
                "topic": topic,
                "difficulty": difficulty,
                "assessment_mode": mode,
                "total_questions": len(valid_questions),
                "estimated_duration_minutes": len(valid_questions),
            },
        }
        logger.info(f"Topic assessment: generated {len(valid_questions)} valid questions for '{topic}'")

        if not assessment_data.get("questions"):
            raise HTTPException(
                status_code=500,
                detail="AI failed to generate questions for this topic. Try a more specific topic or try again.",
            )

        session_id = hashlib.md5(f"{learner_id}{time.time()}".encode()).hexdigest()[:12]
        assessment_data["session_id"] = session_id
        assessment_data["start_time"] = datetime.now().isoformat()

        session_payload = {
            "questions":     assessment_data["questions"],
            "start_time":    assessment_data["start_time"],
            "document_name": f"topic: {topic}",
            "learner_id":    learner_id,
        }
        assessment_sessions[session_id] = session_payload
        await _persist_session(session_id, session_payload)

        return assessment_data

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating topic assessment: {e}")
        raise HTTPException(status_code=500, detail="Error generating topic assessment")


@router.post("/grade/adaptive")
async def grade_adaptive_assessment(data: Dict[str, Any], current_user: dict = Depends(require_candidate)):
    try:
        session_id = data.get("session_id")
        answers    = data.get("answers", {})
        hints_used = data.get("hints_used", [])
        learner_id = str(current_user["_id"])

        # Prefer in-memory; fall back to MongoDB for post-restart grading
        cached_data = assessment_sessions.get(session_id) or (await _load_session(session_id))
        if not cached_data:
            raise HTTPException(
                status_code=404,
                detail="Assessment session not found or has expired — please start a new assessment",
            )
        # Sessions created before this ownership check shipped have no learner_id
        # recorded — treat those as unowned rather than locking users out mid-flight.
        owner_id = cached_data.get("learner_id")
        if owner_id and current_user.get("role") != "admin" and owner_id != learner_id:
            raise HTTPException(
                status_code=404,
                detail="Assessment session not found or has expired — please start a new assessment",
            )

        start_time = datetime.fromisoformat(cached_data["start_time"])

        grade_start = time.time()
        results     = await asyncio.to_thread(
            grading_engine.grade_assessment, cached_data["questions"], answers, hints_used, learner_id, start_time
        )
        logger.info(f"Grading took {time.time() - grade_start:.2f}s")

        overall_score = results.get("performance_analytics", {}).get("overall_score", 0.0)

        # Persist completed session to MongoDB (sync via db_manager / PyMongo)
        try:
            await asyncio.to_thread(
                db_manager.save_session,
                session_id    = session_id,
                learner_id    = learner_id,
                document_name = cached_data.get("document_name", "unknown"),
                questions     = cached_data["questions"],
                answers       = answers,
                overall_score = overall_score,
                time_taken    = int((datetime.now() - start_time).total_seconds()),
                hints_used    = len(hints_used),
                assessment_mode = "adaptive",
            )
        except Exception as exc:
            logger.warning(f"[grade] MongoDB session save failed: {exc}")

        # Clean up active-session records
        assessment_sessions.pop(session_id, None)
        await _delete_active_session(session_id)

        return results

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error grading assessment: {e}")
        raise HTTPException(status_code=500, detail="Error grading assessment")


@router.post("/export/pdf")
async def export_assessment_pdf(data: Dict[str, Any], current_user: dict = Depends(require_candidate)):
    try:
        results    = data.get("results")
        learner_id = str(current_user["_id"])
        if not results:
            raise HTTPException(status_code=400, detail="No assessment results provided")
        filepath = await asyncio.to_thread(report_generator.generate_pdf, results, learner_id)
        return FileResponse(
            path=filepath,
            filename=os.path.basename(filepath),
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename={os.path.basename(filepath)}"},
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error exporting PDF: {e}")
        raise HTTPException(status_code=500, detail="Error exporting PDF")


# ── Teacher / Question-bank routes ─────────────────────────────────────────────
# Moderation actions on the shared question bank — admin-only.

@router.get("/teacher/questions")
async def list_teacher_questions(status: str = "draft", limit: int = 100, _: dict = Depends(require_admin)):
    data = await asyncio.to_thread(db_manager.list_questions_by_status, status=status, limit=limit)
    return {"status": status, "count": len(data), "items": data}


@router.get("/teacher/questions/{question_id}")
async def get_teacher_question(question_id: str, _: dict = Depends(require_admin)):
    q = await asyncio.to_thread(db_manager.get_question_from_bank, question_id)
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    return q


@router.post("/teacher/questions/{question_id}/approve")
async def approve_teacher_question(question_id: str, body: Dict[str, Any], _: dict = Depends(require_admin)):
    await asyncio.to_thread(db_manager.set_question_status, question_id, "approved", reviewer_note=body.get("reviewer_note", ""))
    return {"status": "approved", "question_id": question_id}


@router.post("/teacher/questions/{question_id}/reject")
async def reject_teacher_question(question_id: str, body: Dict[str, Any], _: dict = Depends(require_admin)):
    await asyncio.to_thread(db_manager.set_question_status, question_id, "rejected", reviewer_note=body.get("reviewer_note", ""))
    return {"status": "rejected", "question_id": question_id}


@router.post("/teacher/questions/{question_id}/edit")
async def edit_teacher_question(question_id: str, body: Dict[str, Any], _: dict = Depends(require_admin)):
    new_data = body.get("question_data")
    if not isinstance(new_data, dict):
        raise HTTPException(status_code=400, detail="question_data must be an object")
    await asyncio.to_thread(db_manager.update_question_data, question_id, new_data, reviewer_note=body.get("reviewer_note", ""))
    return {"status": "updated", "question_id": question_id}
