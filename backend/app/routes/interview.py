from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from datetime import datetime
import logging

from app.models.schemas import (
    StartRoleRequest,
    AnswerRequest,
    EndInterviewRequest,
    SessionResponse,
    InterviewReport,
)
from app.services.interview.interview_manager import get_interview_manager
from app.services.interview.resume_parser import ResumeParser
from app.services.interview.interviewer_agent import InterviewerAgent
from app.services.storage_service import StorageService
from app.services.notification_orchestrator import NotificationOrchestrator
from app.routes.auth import require_candidate, get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/interview", tags=["interview"])

resume_parser = ResumeParser()
interview_manager = get_interview_manager(resume_parser=resume_parser)


def _assert_session_owner_or_admin(session: dict, current_user: dict) -> None:
    """An interview session belongs to the user who started it. Admins can see any."""
    if current_user.get("role") == "admin":
        return
    if session.get("user_id") != str(current_user["_id"]):
        # 404 instead of 403 — don't confirm to a caller that a given session exists but isn't theirs
        raise HTTPException(status_code=404, detail="Session not found")


@router.post("/start/role", response_model=SessionResponse)
async def start_role_interview(request: StartRoleRequest, current_user: dict = Depends(require_candidate)):
    try:
        session = await InterviewerAgent.start_session(
            interview_type="role",
            role=request.role,
            mode=request.mode,
            max_questions=request.max_questions or 6,
            user_id=str(current_user["_id"]),
            resume_filename=None,
            extracted_text="",
            resume_summary="NA",
        )
        return SessionResponse(session=session)
    except Exception as e:
        logger.exception("Error starting role interview")
        raise HTTPException(status_code=400, detail="Error starting interview")


@router.post("/start/resume", response_model=SessionResponse)
async def start_resume_interview(
    resume_file: UploadFile = File(...),
    resume_summary: str = Form(""),
    mode: str = Form("text"),
    max_questions: int = Form(6),
    current_user: dict = Depends(require_candidate),
):
    user_id = str(current_user["_id"])
    try:
        # Extract text and generate summary using existing parser/manager helpers
        extracted_text = ""
        resume_filename = resume_file.filename
        if resume_file:
            try:
                extracted_text = interview_manager._extract_resume_text_from_upload(resume_file, resume_filename)
            except Exception as e:
                logger.error(f"Error parsing resume: {e}")

        sum_val = resume_summary
        if not sum_val or not sum_val.strip():
            sum_val = await InterviewerAgent._generate_resume_summary(extracted_text, user_id)

        session = await InterviewerAgent.start_session(
            interview_type="resume",
            role=None,
            mode=mode,
            max_questions=max_questions,
            user_id=user_id,
            resume_filename=resume_filename,
            extracted_text=extracted_text,
            resume_summary=sum_val,
        )
        return SessionResponse(session=session)
    except Exception as e:
        logger.exception("Error starting resume interview")
        raise HTTPException(status_code=400, detail="Error processing resume")


@router.post("/answer", response_model=SessionResponse)
async def submit_answer(request: AnswerRequest, current_user: dict = Depends(require_candidate)):
    try:
        existing = await StorageService.get_interview_session(request.session_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Session not found")
        _assert_session_owner_or_admin(existing, current_user)

        session = await InterviewerAgent.submit_answer(
            session_id=request.session_id,
            answer=request.answer,
        )
        return SessionResponse(session=session)
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.exception("Error submitting answer")
        raise HTTPException(status_code=400, detail="Error submitting answer")


@router.post("/end", response_model=SessionResponse)
async def end_interview(request: EndInterviewRequest, current_user: dict = Depends(require_candidate)):
    try:
        session = await StorageService.get_interview_session(request.session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        _assert_session_owner_or_admin(session, current_user)

        if not session.get("is_finished"):
            transcript = session.get("transcript", [])
            report = await InterviewerAgent._build_ai_report(transcript)
            updates = {
                "current_question": "Interview ended. Thank you for your time!",
                "current_stage": "wrap_up",
                "status": "completed",
                "is_finished": True,
                "final_report": report,
            }
            await StorageService.update_interview_session(request.session_id, updates)
            await StorageService.mark_interview_completed(request.session_id, report)
            session = await StorageService.get_interview_session(request.session_id)

            user_id = session.get("user_id") if session else None
            if user_id:
                avg_score = round(report.get("average_score") or 0)
                logger.info("[INTERVIEW][COMPLETE][user=%s][ts=%s] session=%s score=%d",
                            user_id, datetime.utcnow().isoformat(), request.session_id, avg_score)
                await NotificationOrchestrator.send(
                    user_id=user_id,
                    notification_type="interview_completed",
                    title="Interview Complete",
                    message=f"Your mock interview is done. Average score: {avg_score}/100. Review your report for detailed feedback.",
                    category="general",
                    priority="medium",
                    dedup_key=f"interview_completed:{request.session_id}",
                    action_url="/interview/report",
                )

        return SessionResponse(session=session)
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error ending interview")
        raise HTTPException(status_code=400, detail="Error ending interview")


@router.get("/report/{session_id}", response_model=InterviewReport)
async def get_interview_report(session_id: str, current_user: dict = Depends(require_candidate)):
    try:
        session = await StorageService.get_interview_session(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        _assert_session_owner_or_admin(session, current_user)

        report = session.get("final_report")
        if not report:
            transcript = session.get("transcript", [])
            report = await InterviewerAgent._build_ai_report(transcript)
            await StorageService.update_interview_session(session_id, {"final_report": report})

        report["questions_asked"] = session.get("questions_asked", 0)
        return InterviewReport(**report)
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error retrieving report")
        raise HTTPException(status_code=400, detail="Error retrieving report")


# ==================== DATA RETRIEVAL ENDPOINTS ====================

@router.get("/sessions")
async def get_user_sessions(status: str = None, limit: int = 20, current_user: dict = Depends(get_current_user)):
    """Get all interview sessions for the current user (or all, for admins)."""
    try:
        scope_id = None if current_user.get("role") == "admin" else str(current_user["_id"])
        sessions = await StorageService.list_interview_sessions(
            user_id=scope_id,
            status=status,
            limit=limit
        )
        for session in sessions:
            session["_id"] = str(session["_id"])
            if session.get("resume_id"):
                session["resume_id"] = str(session["resume_id"])
        return {"sessions": sessions}
    except Exception as e:
        logger.error("Error retrieving sessions: %s", e)
        raise HTTPException(status_code=400, detail="Error retrieving sessions")


@router.get("/sessions/{session_id}/mongodb")
async def get_session_from_mongodb(session_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific interview session from MongoDB by session_id."""
    try:
        session = await StorageService.get_interview_session(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        _assert_session_owner_or_admin(session, current_user)
        session["_id"] = str(session["_id"])
        if session.get("resume_id"):
            session["resume_id"] = str(session["resume_id"])
        return session
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error retrieving session %s: %s", session_id, e)
        raise HTTPException(status_code=400, detail="Error retrieving session")


@router.delete("/sessions/{session_id}")
async def delete_interview_session(session_id: str, current_user: dict = Depends(get_current_user)):
    """Delete an interview session by session_id."""
    try:
        existing = await StorageService.get_interview_session(session_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Session not found")
        _assert_session_owner_or_admin(existing, current_user)
        success = await StorageService.delete_interview_session(session_id)
        if not success:
            raise HTTPException(status_code=404, detail="Session not found")
        return {"message": "Session deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error deleting session %s: %s", session_id, e)
        raise HTTPException(status_code=400, detail="Error deleting session")

