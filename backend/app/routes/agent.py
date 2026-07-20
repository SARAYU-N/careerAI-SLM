"""
Agent API Router

Endpoints:
  POST /api/agent/chat              — Non-streaming agent turn
  POST /api/agent/chat/stream       — SSE streaming agent turn
  POST /api/agent/confirm-action    — Confirm or cancel a pending action
  POST /api/agent/voice             — Voice input (text passthrough; whisper-ready)
  GET  /api/agent/sessions          — List user's conversation sessions
  GET  /api/agent/session/{id}      — Get full conversation history
  DELETE /api/agent/session/{id}    — Delete a session
  POST /api/agent/rag/index         — Reindex RAG documents (admin only)
  GET  /api/agent/health            — Ollama + RAG health check
"""
import json
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse

from app.agents.orchestrator import AgentOrchestrator
from app.agents.rag.retrieval_service import RetrievalService
from app.models.agent_schemas import (
    ChatRequest,
    ChatResponse,
    ConfirmActionRequest,
    VoiceRequest,
    RAGIndexRequest,
)
from app.routes.auth import get_current_user
from app.services import ollama_service as llm

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/agent", tags=["agent"])


# ── chat ──────────────────────────────────────────────────────────────────────

@router.post("/chat", response_model=ChatResponse)
async def agent_chat(
    req: ChatRequest,
    user: dict = Depends(get_current_user),
):
    """Send a message to the AI agent and get a complete response."""
    try:
        result = await AgentOrchestrator.chat(
            user=user,
            message=req.message,
            session_id=req.session_id,
        )
        return ChatResponse(**result)
    except Exception as e:
        logger.error(f"Agent chat error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Agent error — please try again",
        )


@router.post("/chat/stream")
async def agent_chat_stream(
    req: ChatRequest,
    user: dict = Depends(get_current_user),
):
    """
    SSE streaming agent turn.
    Event types: token | tool_result | pending_action | done | error
    """
    async def event_generator():
        try:
            async for event in AgentOrchestrator.stream_chat(
                user=user,
                message=req.message,
                session_id=req.session_id,
            ):
                yield event
        except Exception as e:
            logger.error(f"Agent stream error: {e}", exc_info=True)
            yield f"event: error\ndata: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ── confirmation ──────────────────────────────────────────────────────────────

@router.post("/confirm-action")
async def confirm_action(
    req: ConfirmActionRequest,
    user: dict = Depends(get_current_user),
):
    """Confirm or cancel a pending destructive action."""
    result = await AgentOrchestrator.confirm_action(
        user=user,
        session_id=req.session_id,
        confirmed=req.confirmed,
        reason=req.reason,
    )
    if not result.get("success") and "No pending action" in result.get("error", ""):
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# ── voice ─────────────────────────────────────────────────────────────────────

@router.post("/voice")
async def agent_voice(
    req: VoiceRequest,
    user: dict = Depends(get_current_user),
):
    """
    Voice input endpoint.
    Currently accepts pre-transcribed text in `req.text`.
    Future: integrate Faster-Whisper for audio_data (base64) transcription.
    """
    text = req.text
    if not text and req.audio_data:
        # Placeholder for Faster-Whisper transcription
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Audio transcription not yet enabled. Send pre-transcribed text in the 'text' field.",
        )
    if not text:
        raise HTTPException(status_code=400, detail="Either 'text' or 'audio_data' must be provided")

    result = await AgentOrchestrator.chat(
        user=user,
        message=text,
        session_id=req.session_id,
    )
    return {**result, "voice_mode": True, "transcribed_text": text}


# ── session management ────────────────────────────────────────────────────────

@router.get("/sessions")
async def list_sessions(
    limit: int = 10,
    user: dict = Depends(get_current_user),
):
    """List the current user's conversation sessions."""
    sessions = await AgentOrchestrator.get_sessions(
        user_id=str(user["_id"]), limit=limit
    )
    return {"sessions": sessions, "count": len(sessions)}


@router.get("/session/{session_id}")
async def get_session(
    session_id: str,
    user: dict = Depends(get_current_user),
):
    """Retrieve the full message history for a conversation session."""
    messages = await AgentOrchestrator.get_session_history(
        session_id=session_id, user_id=str(user["_id"])
    )
    if messages is None:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"session_id": session_id, "messages": messages, "count": len(messages)}


@router.delete("/session/{session_id}")
async def delete_session(
    session_id: str,
    user: dict = Depends(get_current_user),
):
    """Delete a conversation session."""
    deleted = await AgentOrchestrator.delete_session(
        session_id=session_id, user_id=str(user["_id"])
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"success": True, "deleted_session_id": session_id}


# ── RAG admin ─────────────────────────────────────────────────────────────────

@router.post("/rag/index")
async def rag_index(
    req: RAGIndexRequest,
    user: dict = Depends(get_current_user),
):
    """Trigger RAG document reindexing. Admin only."""
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    result = await RetrievalService.index_documents(sources=req.sources)
    return result


# ── health ────────────────────────────────────────────────────────────────────

@router.get("/health")
async def agent_health(user: dict = Depends(get_current_user)):
    """Check Ollama connectivity and RAG store status."""
    ollama_status = await llm.health_check()
    return {
        "ollama": ollama_status,
        "rag_store_size": RetrievalService.store_size(),
        "user_role": user.get("role"),
    }
