from fastapi import APIRouter, UploadFile, File, Form, HTTPException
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

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/interview", tags=["interview"])

resume_parser = ResumeParser()
interview_manager = get_interview_manager(resume_parser=resume_parser)


@router.post("/start/role", response_model=SessionResponse)
async def start_role_interview(request: StartRoleRequest):
    try:
        session = await InterviewerAgent.start_session(
            interview_type="role",
            role=request.role,
            mode=request.mode,
            max_questions=request.max_questions or 6,
            user_id=request.user_id,
            resume_filename=None,
            extracted_text="",
            resume_summary="NA",
        )
        return SessionResponse(session=session)
    except Exception as e:
        logger.exception("Error starting role interview")
        raise HTTPException(
            status_code=400,
            detail=f"Error starting interview: {str(e)}"
        )


@router.post("/start/resume", response_model=SessionResponse)
async def start_resume_interview(
    resume_file: UploadFile = File(...),
    resume_summary: str = Form(""),
    mode: str = Form("text"),
    max_questions: int = Form(6),
    user_id: str = Form(None),
):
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
            sum_val = await InterviewerAgent._generate_resume_summary(extracted_text, user_id or "system")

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
        raise HTTPException(
            status_code=400,
            detail=f"Error processing resume: {str(e)}",
        )


@router.post("/answer", response_model=SessionResponse)
async def submit_answer(request: AnswerRequest):
    try:
        session = await InterviewerAgent.submit_answer(
            session_id=request.session_id,
            answer=request.answer,
        )
        return SessionResponse(session=session)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.exception("Error submitting answer")
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/end", response_model=SessionResponse)
async def end_interview(request: EndInterviewRequest):
    try:
        session = await StorageService.get_interview_session(request.session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")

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
    except Exception as e:
        logger.exception("Error ending interview")
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/report/{session_id}", response_model=InterviewReport)
async def get_interview_report(session_id: str):
    try:
        session = await StorageService.get_interview_session(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")

        report = session.get("final_report")
        if not report:
            transcript = session.get("transcript", [])
            report = await InterviewerAgent._build_ai_report(transcript)
            await StorageService.update_interview_session(session_id, {"final_report": report})

        report["questions_asked"] = session.get("questions_asked", 0)
        return InterviewReport(**report)
    except Exception as e:
        logger.exception("Error retrieving report")
        raise HTTPException(status_code=400, detail=str(e))


# ==================== DATA RETRIEVAL ENDPOINTS ====================

@router.get("/sessions")
async def get_user_sessions(user_id: str = None, status: str = None, limit: int = 20):
    """Get all interview sessions for a user."""
    try:
        sessions = await StorageService.list_interview_sessions(
            user_id=user_id,
            status=status,
            limit=limit
        )
        for session in sessions:
            session["_id"] = str(session["_id"])
            if session.get("resume_id"):
                session["resume_id"] = str(session["resume_id"])
        return {"sessions": sessions}
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Error retrieving sessions: {str(e)}"
        )


@router.get("/sessions/{session_id}/mongodb")
async def get_session_from_mongodb(session_id: str):
    """Get a specific interview session from MongoDB by session_id."""
    try:
        session = await StorageService.get_interview_session(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        session["_id"] = str(session["_id"])
        if session.get("resume_id"):
            session["resume_id"] = str(session["resume_id"])
        return session
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Error retrieving session: {str(e)}"
        )


@router.delete("/sessions/{session_id}")
async def delete_interview_session(session_id: str):
    """Delete an interview session by session_id."""
    try:
        success = await StorageService.delete_interview_session(session_id)
        if not success:
            raise HTTPException(status_code=404, detail="Session not found")
        return {"message": "Session deleted successfully"}
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Error deleting session: {str(e)}"
        )

