from motor.motor_asyncio import AsyncIOMotorDatabase
from bson import ObjectId
from typing import Optional, List, Dict
import logging

logger = logging.getLogger(__name__)


class InterviewRepository:
    def __init__(self, db: AsyncIOMotorDatabase):
        self.db = db
        self.sessions = db["interview_sessions"]
        self.question_bank = db["assessment_question_bank"]

    def _serialize(self, doc: Optional[Dict]) -> Optional[Dict]:
        if not doc:
            return None
        doc = dict(doc)
        doc["_id"] = str(doc["_id"])
        return doc

    async def get_by_session_id(self, session_id: str) -> Optional[Dict]:
        doc = await self.sessions.find_one({"session_id": session_id})
        return self._serialize(doc)

    async def get_by_user(self, user_id: str, limit: int = 10) -> List[Dict]:
        cursor = self.sessions.find(
            {"user_id": user_id, "status": "completed"}
        ).sort("created_at", -1).limit(limit)

        docs = []
        async for doc in cursor:
            docs.append(self._serialize(doc))
        return docs

    async def get_team_interviews(self, user_ids: List[str], limit: int = 50) -> List[Dict]:
        cursor = self.sessions.find(
            {"user_id": {"$in": user_ids}, "status": "completed"}
        ).sort("created_at", -1).limit(limit)

        docs = []
        async for doc in cursor:
            docs.append(self._serialize(doc))
        return docs

    async def compute_skill_gaps(self, user_id: str) -> Dict:
        """Aggregate skill scores across recent interview sessions."""
        sessions = await self.get_by_user(user_id, limit=5)
        skill_scores: Dict[str, List[float]] = {}

        for session in sessions:
            report = session.get("report", {})
            for assessment in report.get("skill_assessments", []):
                skill = assessment.get("skill", "")
                score = float(assessment.get("score", 0))
                if skill:
                    skill_scores.setdefault(skill, []).append(score)

        gaps, strengths = [], []
        for skill, scores in skill_scores.items():
            avg = round(sum(scores) / len(scores), 1)
            if avg < 60:
                gaps.append({"skill": skill, "avg_score": avg})
            elif avg >= 80:
                strengths.append({"skill": skill, "avg_score": avg})

        return {
            "skill_gaps": sorted(gaps, key=lambda x: x["avg_score"]),
            "strengths": sorted(strengths, key=lambda x: x["avg_score"], reverse=True),
            "sessions_analyzed": len(sessions),
        }

    async def session_stats(self, user_id: str) -> Dict:
        total = await self.sessions.count_documents({"user_id": user_id})
        completed = await self.sessions.count_documents(
            {"user_id": user_id, "status": "completed"}
        )
        return {"total": total, "completed": completed, "in_progress": total - completed}

    async def get_all_questions(self, limit: int = 500) -> List[Dict]:
        """Fetch question bank entries for RAG indexing."""
        cursor = self.question_bank.find({"status": "active"}).limit(limit)
        docs = []
        async for doc in cursor:
            doc["_id"] = str(doc["_id"])
            docs.append(doc)
        return docs
