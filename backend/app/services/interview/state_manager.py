from typing import Dict, Any, List, Optional
import logging
from app.services.storage_service import StorageService

logger = logging.getLogger(__name__)

class InterviewState:
    def __init__(self,
                 asked_questions: Optional[List[str]] = None,
                 answered_topics: Optional[List[str]] = None,
                 current_topic: Optional[str] = None,
                 confidence_level: str = "medium",
                 interview_stage: str = "introduction",
                 follow_up_history: Optional[List[Dict[str, Any]]] = None,
                 follow_up_count: int = 0):
        self.asked_questions = asked_questions or []
        self.answered_topics = answered_topics or []
        self.current_topic = current_topic
        self.confidence_level = confidence_level
        self.interview_stage = interview_stage
        self.follow_up_history = follow_up_history or []
        self.follow_up_count = follow_up_count

    def to_dict(self) -> Dict[str, Any]:
        return {
            "asked_questions": self.asked_questions,
            "answered_topics": self.answered_topics,
            "current_topic": self.current_topic,
            "confidence_level": self.confidence_level,
            "interview_stage": self.interview_stage,
            "follow_up_history": self.follow_up_history,
            "follow_up_count": self.follow_up_count
        }

    @classmethod
    def from_dict(cls, data: Optional[Dict[str, Any]] = None) -> "InterviewState":
        if not data:
            return cls()
        return cls(
            asked_questions=data.get("asked_questions"),
            answered_topics=data.get("answered_topics"),
            current_topic=data.get("current_topic"),
            confidence_level=data.get("confidence_level", "medium"),
            interview_stage=data.get("interview_stage", "introduction"),
            follow_up_history=data.get("follow_up_history"),
            follow_up_count=data.get("follow_up_count", 0)
        )

class StateManager:
    @staticmethod
    def get_initial_state() -> InterviewState:
        return InterviewState()

    @staticmethod
    async def load_state(session_id: str) -> InterviewState:
        session = await StorageService.get_interview_session(session_id)
        if not session:
            logger.warning(f"Session {session_id} not found in MongoDB. Using initial state.")
            return StateManager.get_initial_state()
        state_data = session.get("interview_state")
        return InterviewState.from_dict(state_data)

    @staticmethod
    async def save_state(session_id: str, state: InterviewState) -> bool:
        return await StorageService.update_interview_session(
            session_id,
            {"interview_state": state.to_dict()}
        )
