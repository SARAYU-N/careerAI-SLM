from typing import Dict, Any, List, Optional
from datetime import datetime
from app.core.database import get_db
import logging

logger = logging.getLogger(__name__)

SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


class AuditService:
    """Centralized enterprise audit logging — all admin actions flow through here."""

    @staticmethod
    async def log(
        *,
        actor_id: str,
        actor_email: str,
        action: str,
        entity: str,
        entity_id: Optional[str] = None,
        severity: str = "low",
        metadata: Optional[Dict[str, Any]] = None,
        success: bool = True,
    ) -> None:
        """Persist one audit event. Fire-and-forget — never raises."""
        try:
            db = get_db()
            await db.audit_logs.insert_one({
                "actor_id": actor_id,
                "actor_email": actor_email,
                "action": action,
                "entity": entity,
                "entity_id": entity_id,
                "severity": severity,
                "metadata": metadata or {},
                "success": success,
                "timestamp": datetime.utcnow(),
            })
        except Exception as e:
            logger.warning(f"Audit log write failed ({action}): {e}")

    @staticmethod
    async def get_logs(
        *,
        admin_id: Optional[str] = None,
        action: Optional[str] = None,
        entity: Optional[str] = None,
        severity: Optional[str] = None,
        limit: int = 100,
        skip: int = 0,
    ) -> Dict[str, Any]:
        """Return filtered, paginated audit logs sorted newest-first."""
        db = get_db()
        query: Dict[str, Any] = {}
        if admin_id:
            query["actor_id"] = admin_id
        if action:
            query["action"] = action
        if entity:
            query["entity"] = entity
        if severity:
            query["severity"] = severity

        total = await db.audit_logs.count_documents(query)
        cursor = (
            db.audit_logs.find(query)
            .sort("timestamp", -1)
            .skip(skip)
            .limit(limit)
        )
        docs = await cursor.to_list(limit)
        for d in docs:
            d["_id"] = str(d["_id"])
            ts = d.get("timestamp")
            if isinstance(ts, datetime):
                d["timestamp"] = ts.isoformat()

        return {
            "total": total,
            "skip": skip,
            "limit": limit,
            "logs": docs,
        }

    @staticmethod
    async def get_summary(days: int = 7) -> Dict[str, Any]:
        """Aggregate audit stats for the last N days."""
        from datetime import timedelta
        db = get_db()
        since = datetime.utcnow() - timedelta(days=days)

        pipeline = [
            {"$match": {"timestamp": {"$gte": since}}},
            {"$group": {
                "_id": "$action",
                "count": {"$sum": 1},
                "failures": {"$sum": {"$cond": [{"$eq": ["$success", False]}, 1, 0]}},
            }},
            {"$sort": {"count": -1}},
        ]
        action_counts = await db.audit_logs.aggregate(pipeline).to_list(50)

        severity_pipeline = [
            {"$match": {"timestamp": {"$gte": since}}},
            {"$group": {"_id": "$severity", "count": {"$sum": 1}}},
        ]
        severity_counts = await db.audit_logs.aggregate(severity_pipeline).to_list(10)

        total = await db.audit_logs.count_documents({"timestamp": {"$gte": since}})

        return {
            "period_days": days,
            "total_events": total,
            "by_action": [{"action": r["_id"], "count": r["count"], "failures": r["failures"]} for r in action_counts],
            "by_severity": {r["_id"]: r["count"] for r in severity_counts},
        }
