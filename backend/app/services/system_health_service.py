from typing import Dict, Any, List
from datetime import datetime, timedelta
from app.core.database import get_db
import asyncio
import logging

logger = logging.getLogger(__name__)


class SystemHealthService:
    """
    System observability: workflow failures, collection health, stale data detection.
    No external dependencies — reads from existing MongoDB collections.
    """

    @staticmethod
    async def get_health_report() -> Dict[str, Any]:
        """Full system health report with severity classification."""
        db = get_db()
        now = datetime.utcnow()
        last_24h = now - timedelta(hours=24)

        # Concurrent DB health checks
        (
            total_users,
            active_candidates,
            bench_count,
            readiness_docs_count,
            notifications_24h,
            notifications_unread,
            exams_assigned,
            exams_completed,
            audit_logs_24h,
            audit_failures_24h,
            total_projects,
            open_projects,
            interviews_24h,
        ) = await asyncio.gather(
            db.users.count_documents({}),
            db.users.count_documents({"role": "candidate", "is_active": True}),
            db.users.count_documents({"role": "candidate", "status": "Bench"}),
            db.readiness_history.count_documents({}),
            db.notifications.count_documents({"created_at": {"$gte": last_24h}}),
            db.notifications.count_documents({"read": False}),
            db.exam_assignments.count_documents({}),
            db.exam_assignments.count_documents({"status": "completed"}),
            db.audit_logs.count_documents({"timestamp": {"$gte": last_24h}}),
            db.audit_logs.count_documents({"success": False, "timestamp": {"$gte": last_24h}}),
            db.projects.count_documents({}),
            db.projects.count_documents({"status": "open"}),
            db.interview_sessions.count_documents({"created_at": {"$gte": last_24h}}),
        )

        # Stale readiness detection (>25h since last compute)
        stale_cutoff = now - timedelta(hours=25)
        stale_readiness_docs = await db.readiness_history.find(
            {"computed_at": {"$lt": stale_cutoff}},
            {"user_id": 1}
        ).to_list(200)
        stale_readiness = len(stale_readiness_docs)

        # Pending (never-computed) candidates
        all_candidate_ids = {
            str(u["_id"])
            async for u in db.users.find({"role": "candidate"}, {"_id": 1})
        }
        computed_ids = {r["user_id"] for r in await db.readiness_history.find({}, {"user_id": 1}).to_list(500)}
        uncomputed = len(all_candidate_ids - computed_ids)

        exam_completion_rate = round(exams_completed / exams_assigned * 100) if exams_assigned else 0

        # Issue detection
        issues: List[Dict[str, Any]] = []

        if stale_readiness > 0:
            issues.append({
                "severity": "medium",
                "component": "readiness_engine",
                "message": f"{stale_readiness} employee(s) have stale readiness scores (>25h old)",
                "action": "Run POST /api/admin/readiness/compute-all",
            })
        if uncomputed > 0:
            issues.append({
                "severity": "low",
                "component": "readiness_engine",
                "message": f"{uncomputed} candidate(s) have never had readiness computed",
                "action": "Run POST /api/admin/readiness/compute-all",
            })
        if audit_failures_24h > 0:
            issues.append({
                "severity": "high",
                "component": "audit",
                "message": f"{audit_failures_24h} audit log write failure(s) in last 24h",
                "action": "Check MongoDB connectivity and disk space",
            })
        if notifications_unread > 100:
            issues.append({
                "severity": "low",
                "component": "notifications",
                "message": f"{notifications_unread} unread notifications across the platform — possible engagement drop",
                "action": "Review workflow triggers and notification relevance",
            })
        if exam_completion_rate < 30 and exams_assigned > 5:
            issues.append({
                "severity": "medium",
                "component": "exams",
                "message": f"Low exam completion rate: {exam_completion_rate}%",
                "action": "Send deadline reminders via smart-assign workflow",
            })

        # Overall status
        severities = {i["severity"] for i in issues}
        if "high" in severities or "critical" in severities:
            overall = "degraded"
        elif "medium" in severities:
            overall = "warning"
        elif issues:
            overall = "notice"
        else:
            overall = "healthy"

        return {
            "status": overall,
            "timestamp": now.isoformat(),
            "issues": issues,
            "metrics": {
                "users": {
                    "total": total_users,
                    "active_candidates": active_candidates,
                    "bench": bench_count,
                },
                "readiness": {
                    "total_computed": readiness_docs_count,
                    "stale_count": stale_readiness,
                    "uncomputed_count": uncomputed,
                    "coverage_pct": round(readiness_docs_count / max(1, active_candidates) * 100),
                },
                "notifications": {
                    "sent_24h": notifications_24h,
                    "unread_total": notifications_unread,
                },
                "exams": {
                    "total_assigned": exams_assigned,
                    "total_completed": exams_completed,
                    "completion_rate_pct": exam_completion_rate,
                },
                "interviews": {
                    "sessions_24h": interviews_24h,
                },
                "audit": {
                    "events_24h": audit_logs_24h,
                    "failures_24h": audit_failures_24h,
                },
                "projects": {
                    "total": total_projects,
                    "open": open_projects,
                },
            },
        }
