from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from app.core.database import get_db
import logging

logger = logging.getLogger(__name__)

# Deduplication windows by priority
_DEDUP_TTL_HOURS: Dict[str, int] = {
    "critical": 1,
    "high": 6,
    "medium": 24,
    "low": 72,
}

# Supported notification categories
CATEGORIES = frozenset({
    "readiness", "staffing", "exams", "deployment",
    "risk", "milestones", "roadmap", "general", "learning",
})


class NotificationOrchestrator:
    """
    Enterprise notification orchestration:
    deduplication · priority ordering · category grouping · escalation prevention.
    """

    @staticmethod
    async def send(
        *,
        user_id: str,
        notification_type: str,
        title: str,
        message: str,
        category: str = "general",
        priority: str = "medium",
        metadata: Optional[Dict[str, Any]] = None,
        dedup_key: Optional[str] = None,
        action_url: Optional[str] = None,
    ) -> bool:
        """
        Send a notification with deduplication guard.
        Returns True if sent, False if deduplicated.
        """
        db = get_db()
        now = datetime.utcnow()
        cat = category if category in CATEGORIES else "general"

        if dedup_key:
            ttl_hours = _DEDUP_TTL_HOURS.get(priority, 24)
            cutoff = now - timedelta(hours=ttl_hours)
            existing = await db.notifications.find_one({
                "user_id": user_id,
                "dedup_key": dedup_key,
                "created_at": {"$gte": cutoff},
            })
            if existing:
                logger.debug(f"[Notif] dedup {dedup_key} → {user_id}")
                return False

        await db.notifications.insert_one({
            "user_id": user_id,
            "type": notification_type,
            "title": title,
            "message": message,
            "category": cat,
            "priority": priority,
            "dedup_key": dedup_key,
            "action_url": action_url,
            "read": False,
            "created_at": now,
            "metadata": metadata or {},
        })
        return True

    @staticmethod
    async def get_user_notifications(
        user_id: str,
        category: Optional[str] = None,
        unread_only: bool = False,
        limit: int = 30,
        skip: int = 0,
    ) -> Dict[str, Any]:
        """Paginated, categorized notifications sorted by priority then recency."""
        db = get_db()
        query: Dict[str, Any] = {"user_id": user_id}
        if category and category in CATEGORIES:
            query["category"] = category
        if unread_only:
            query["read"] = False

        total = await db.notifications.count_documents(query)
        # Alphabetical sort on priority string gives wrong order (low < medium).
        # Use a computed numeric key: critical=0, high=1, medium=2, low=3.
        docs = await db.notifications.aggregate([
            {"$match": query},
            {"$addFields": {"_porder": {"$switch": {
                "branches": [
                    {"case": {"$eq": ["$priority", "critical"]}, "then": 0},
                    {"case": {"$eq": ["$priority", "high"]},     "then": 1},
                    {"case": {"$eq": ["$priority", "medium"]},   "then": 2},
                    {"case": {"$eq": ["$priority", "low"]},      "then": 3},
                ],
                "default": 99,
            }}}},
            {"$sort": {"_porder": 1, "created_at": -1}},
            {"$skip": skip},
            {"$limit": limit},
        ]).to_list(limit)
        for d in docs:
            d["_id"] = str(d["_id"])
            ts = d.get("created_at")
            if isinstance(ts, datetime):
                d["created_at"] = ts.isoformat()

        unread_count = await db.notifications.count_documents({"user_id": user_id, "read": False})

        # Group unread by category for summary
        category_pipeline = [
            {"$match": {"user_id": user_id, "read": False}},
            {"$group": {"_id": "$category", "count": {"$sum": 1}}},
        ]
        cat_results = await db.notifications.aggregate(category_pipeline).to_list(20)
        unread_by_category = {r["_id"]: r["count"] for r in cat_results}

        return {
            "total": total,
            "unread_count": unread_count,
            "unread_by_category": unread_by_category,
            "notifications": docs,
        }

    @staticmethod
    async def bulk_mark_read(user_id: str, notification_ids: Optional[List[str]] = None) -> int:
        """Mark notifications as read. Pass None to mark all."""
        from bson import ObjectId
        db = get_db()
        query: Dict[str, Any] = {"user_id": user_id}
        if notification_ids:
            oids = []
            for nid in notification_ids:
                try:
                    oids.append(ObjectId(nid))
                except Exception:
                    pass
            if oids:
                query["_id"] = {"$in": oids}
        result = await db.notifications.update_many(query, {"$set": {"read": True}})
        return result.modified_count

    # ── Phase 6: Automated Admin Alert Triggers ──────────────────────────────

    @staticmethod
    async def alert_missing_resume(user_id: str, user_name: str) -> bool:
        """Notify user to upload resume. Deduped per 72h (low priority)."""
        return await NotificationOrchestrator.send(
            user_id=user_id,
            notification_type="readiness_warn",
            title="Resume Missing",
            message=f"Hi {user_name}, your profile has no resume on file. Upload one to unlock skill analysis and career insights.",
            category="readiness",
            priority="high",
            dedup_key=f"missing_resume:{user_id}",
            action_url="/resume/upload",
        )

    @staticmethod
    async def alert_overdue_exam(user_id: str, exam_title: str, exam_id: str) -> bool:
        """Notify user of an overdue exam assignment. Deduped per exam per 24h."""
        return await NotificationOrchestrator.send(
            user_id=user_id,
            notification_type="exam_assigned",
            title="Exam Overdue",
            message=f'Your assigned exam "{exam_title}" is past its deadline. Complete it as soon as possible.',
            category="exams",
            priority="high",
            dedup_key=f"overdue_exam:{user_id}:{exam_id}",
            action_url="/exams",
        )

    @staticmethod
    async def alert_inactive_learning(user_id: str, days_inactive: int) -> bool:
        """Notify user who has not engaged with learning in N days. Deduped per 72h."""
        return await NotificationOrchestrator.send(
            user_id=user_id,
            notification_type="readiness_warn",
            title="Learning Activity Reminder",
            message=f"You haven't engaged with your learning path in {days_inactive} day{'s' if days_inactive != 1 else ''}. Pick up where you left off.",
            category="learning",
            priority="medium",
            dedup_key=f"inactive_learning:{user_id}",
            action_url="/progress",
        )

    @staticmethod
    async def alert_low_readiness(user_id: str, score: float) -> bool:
        """Notify user when readiness drops below threshold. Deduped per 24h."""
        return await NotificationOrchestrator.send(
            user_id=user_id,
            notification_type="readiness_warn",
            title="Readiness Score Alert",
            message=f"Your readiness score is {round(score)}% — below the recommended threshold. Review your skill gaps and learning plan.",
            category="readiness",
            priority="high",
            dedup_key=f"low_readiness:{user_id}",
            action_url="/dashboard",
        )

    @staticmethod
    async def alert_learning_overdue(user_id: str, path_title: str, path_id: str) -> bool:
        """Notify user of an overdue learning path assignment. Deduped per path per 24h."""
        return await NotificationOrchestrator.send(
            user_id=user_id,
            notification_type="learning_overdue",
            title="Learning Path Overdue",
            message=f'Your assigned learning path "{path_title}" is past its deadline. Continue to stay on track.',
            category="learning",
            priority="high",
            dedup_key=f"overdue_path:{user_id}:{path_id}",
            action_url="/progress",
        )

    @staticmethod
    async def run_automated_alerts() -> Dict[str, int]:
        """
        Lightweight pass that fires alerts for common workforce issues.
        Safe to call from any admin-triggered endpoint or scheduled task.
        All sends are individually deduped — idempotent at any call frequency.
        """
        db = get_db()
        counts: Dict[str, int] = {
            "missing_resume": 0,
            "overdue_exams": 0,
            "inactive_learning": 0,
            "overdue_paths": 0,
        }
        now = datetime.utcnow()

        try:
            # --- Missing resume alerts ---
            employees_cursor = db.users.find({"role": "candidate", "is_active": True}, {"_id": 1, "full_name": 1})
            employees = await employees_cursor.to_list(500)
            resume_owners = set(await db.resumes.distinct("user_id"))
            for emp in employees:
                uid = str(emp["_id"])
                if uid not in resume_owners:
                    sent = await NotificationOrchestrator.alert_missing_resume(uid, emp.get("full_name", "there"))
                    if sent:
                        counts["missing_resume"] += 1
        except Exception as exc:
            logger.warning(f"[Alerts] missing_resume pass failed: {exc}")

        try:
            # --- Overdue exam alerts ---
            overdue_exams = await db.exam_assignments.find({
                "status": "pending",
                "deadline": {"$lt": now, "$exists": True, "$ne": None},
            }, {"user_id": 1, "exam_title": 1, "exam_id": 1}).to_list(200)
            for ea in overdue_exams:
                sent = await NotificationOrchestrator.alert_overdue_exam(
                    ea["user_id"], ea.get("exam_title", "Assigned Exam"), ea.get("exam_id", "")
                )
                if sent:
                    counts["overdue_exams"] += 1
        except Exception as exc:
            logger.warning(f"[Alerts] overdue_exam pass failed: {exc}")

        try:
            # --- Inactive learning alerts (>14 days since last activity) ---
            cutoff_14d = now - timedelta(days=14)
            inactive_users = await db.users.find({
                "role": "candidate",
                "is_active": True,
                "$or": [
                    {"last_login": {"$lt": cutoff_14d}},
                    {"last_login": None},
                ],
            }, {"_id": 1}).to_list(200)
            for u in inactive_users:
                uid = str(u["_id"])
                # Only alert if they have at least one active course assignment
                has_active = await db.course_assignments.find_one({"user_id": uid, "status": {"$in": ["pending", "in_progress"]}})
                if has_active:
                    sent = await NotificationOrchestrator.alert_inactive_learning(uid, 14)
                    if sent:
                        counts["inactive_learning"] += 1
        except Exception as exc:
            logger.warning(f"[Alerts] inactive_learning pass failed: {exc}")

        try:
            # --- Overdue learning path alerts ---
            overdue_paths = await db.course_assignments.find({
                "status": {"$in": ["pending", "in_progress"]},
                "deadline": {"$lt": now, "$exists": True, "$ne": None},
            }, {"user_id": 1, "title": 1, "_id": 1}).to_list(200)
            for pa in overdue_paths:
                sent = await NotificationOrchestrator.alert_learning_overdue(
                    pa["user_id"], pa.get("title", "Assigned Path"), str(pa["_id"])
                )
                if sent:
                    counts["overdue_paths"] += 1
        except Exception as exc:
            logger.warning(f"[Alerts] overdue_paths pass failed: {exc}")

        logger.info(f"[Alerts] Automated pass complete: {counts}")
        return counts
