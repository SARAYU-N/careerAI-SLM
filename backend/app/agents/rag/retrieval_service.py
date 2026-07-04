"""
RAG retrieval service.
Handles document indexing from MongoDB sources and semantic retrieval.
"""
import logging
from typing import Any, Dict, List, Optional

from .vector_store import get_store

logger = logging.getLogger(__name__)

NAMESPACE = "career_ai"
MAX_CONTEXT_DOCS = 5
CONTEXT_MAX_CHARS = 2000


class RetrievalService:

    @staticmethod
    async def index_documents(sources: Optional[List[str]] = None) -> Dict[str, Any]:
        """
        Index documents from MongoDB into the vector store.
        sources: list of source names to index.
          - "interview_questions": assessment question bank
          - "eval_reports": completed interview session summaries
          - "policies": static policy text (embedded as-is if present in DB)
        """
        from app.core.database import get_db
        db = get_db()
        store = get_store(NAMESPACE)
        store.clear()

        sources_to_index = sources or ["interview_questions", "eval_reports"]
        total_indexed = 0

        if "interview_questions" in sources_to_index:
            count = await RetrievalService._index_questions(db, store)
            total_indexed += count
            logger.info(f"[RAG] Indexed {count} interview questions")

        if "eval_reports" in sources_to_index:
            count = await RetrievalService._index_reports(db, store)
            total_indexed += count
            logger.info(f"[RAG] Indexed {count} evaluation report summaries")

        if "policies" in sources_to_index:
            count = await RetrievalService._index_policies(db, store)
            total_indexed += count
            logger.info(f"[RAG] Indexed {count} policy documents")

        return {
            "success": True,
            "total_indexed": total_indexed,
            "store_size": store.size,
            "sources": sources_to_index,
        }

    @staticmethod
    async def _index_questions(db, store) -> int:
        cursor = db["assessment_question_bank"].find(
            {"status": "active"}, {"question_text": 1, "topic": 1, "difficulty": 1}
        ).limit(1000)

        docs = []
        async for q in cursor:
            text = q.get("question_text", "")
            if not text:
                continue
            docs.append({
                "id": str(q["_id"]),
                "text": text,
                "source": "interview_questions",
                "topic": q.get("topic", ""),
                "difficulty": q.get("difficulty", ""),
            })

        return store.add_documents(docs)

    @staticmethod
    async def _index_reports(db, store) -> int:
        cursor = db["interview_sessions"].find(
            {"status": "completed"},
            {"report.summary": 1, "report.skill_assessments": 1, "interview_role": 1}
        ).sort("created_at", -1).limit(500)

        docs = []
        async for s in cursor:
            report = s.get("report", {})
            summary = report.get("summary", "")
            if not summary:
                continue
            docs.append({
                "id": str(s["_id"]),
                "text": f"Interview for {s.get('interview_role', 'unknown role')}: {summary}",
                "source": "eval_reports",
                "role": s.get("interview_role", ""),
            })

        return store.add_documents(docs)

    @staticmethod
    async def _index_policies(db, store) -> int:
        cursor = db["company_policies"].find({}).limit(200)
        docs = []
        async for p in cursor:
            text = p.get("content", p.get("text", ""))
            if not text:
                continue
            docs.append({
                "id": str(p["_id"]),
                "text": text,
                "source": "policies",
                "title": p.get("title", ""),
            })
        return store.add_documents(docs)

    @staticmethod
    def retrieve(query: str, top_k: int = MAX_CONTEXT_DOCS, source_filter: Optional[str] = None) -> List[Dict[str, Any]]:
        store = get_store(NAMESPACE)
        return store.search(query, top_k=top_k, source_filter=source_filter)

    @staticmethod
    def build_context_string(query: str) -> str:
        """Retrieve relevant docs and format them as a compact context block."""
        docs = RetrievalService.retrieve(query)
        if not docs:
            return ""

        parts = ["RELEVANT KNOWLEDGE BASE CONTEXT:"]
        total_chars = 0

        for doc in docs:
            text = doc.get("text", "")
            source = doc.get("source", "")
            score = doc.get("_score", 0)
            entry = f"[{source}] (relevance: {score:.2f}) {text}"

            if total_chars + len(entry) > CONTEXT_MAX_CHARS:
                break
            parts.append(f"• {entry}")
            total_chars += len(entry)

        return "\n".join(parts) if len(parts) > 1 else ""

    @staticmethod
    def store_size() -> int:
        return get_store(NAMESPACE).size
