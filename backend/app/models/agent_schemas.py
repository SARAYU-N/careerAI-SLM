from pydantic import BaseModel, Field
from typing import Optional, Any, List, Dict
from datetime import datetime
from enum import Enum


class MessageRole(str, Enum):
    USER = "user"
    ASSISTANT = "assistant"
    TOOL = "tool"
    SYSTEM = "system"


class ToolCallRecord(BaseModel):
    id: str
    name: str
    arguments: Dict[str, Any]


class ConversationMessage(BaseModel):
    role: MessageRole
    content: str
    tool_calls: Optional[List[ToolCallRecord]] = None
    tool_call_id: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class PendingAction(BaseModel):
    tool_name: str
    arguments: Dict[str, Any]
    description: str
    risk_level: str  # "low" | "medium" | "high"
    confirmation_message: str
    tool_call_id: str


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    voice_mode: bool = False


class ChatResponse(BaseModel):
    session_id: str
    response: str
    pending_action: Optional[PendingAction] = None
    tool_executions: List[Dict[str, Any]] = []
    requires_confirmation: bool = False
    model_used: str = ""


class ConfirmActionRequest(BaseModel):
    session_id: str
    confirmed: bool
    reason: Optional[str] = None


class VoiceRequest(BaseModel):
    audio_data: Optional[str] = None  # Base64-encoded audio (future: whisper)
    text: Optional[str] = None
    session_id: Optional[str] = None


class AgentSessionSummary(BaseModel):
    session_id: str
    created_at: datetime
    updated_at: datetime
    message_count: int
    last_message_preview: str


class RAGIndexRequest(BaseModel):
    sources: List[str] = Field(
        default=["interview_questions", "eval_reports", "policies"],
        description="Knowledge sources to (re)index"
    )
