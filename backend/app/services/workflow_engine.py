from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from bson import ObjectId
from app.core.database import get_db
from app.services.readiness_engine import ReadinessEngine, get_readiness_level
import asyncio
import logging

logger = logging.getLogger(__name__)


class WorkflowEngine:
    """
    Enterprise workflow orchestration — triggers automatic actions when
    key thresholds are crossed. Each workflow is idempotent and safe to
    re-run; it checks existing state before inserting notifications.
    """

    # ── Readiness drop → notify + suggest roadmap ─────────────────

    @staticmethod
    async def handle_readiness_drop(user_id: str, prev_score: float, curr_score: float) -> None:
        """Fire when a user's readiness drops ≥ 10 points."""
        if (prev_score - curr_score) < 10:
            return
        db = get_db()
        already = await db.notifications.find_one({
            "user_id": user_id,
            "type": "readiness_drop_alert",
            "created_at": {"$gte": datetime.utcnow() - timedelta(days=3)},
        })
        if already:
            return
        await db.notifications.insert_one({
            "user_id": user_id,
            "type": "readiness_drop_alert",
            "category": "readiness",
            "priority": "high",
            "title": "Your Readiness Score Dropped",
            "message": (
                f"Your readiness score fell from {round(prev_score)}% to "
                f"{round(curr_score)}%. Review your roadmap and complete "
                "pending assignments to recover."
            ),
            "read": False,
            "created_at": datetime.utcnow(),
            "action_url": "/roadmap",
            "dedup_key": f"readiness_drop:{user_id}:{round(curr_score)}",
            "metadata": {"prev_score": prev_score, "curr_score": curr_score},
        })
        logger.info(f"[Workflow] readiness_drop notification sent → {user_id}")

    # ── Project-ready milestone → notify user + flag for managers ──

    @staticmethod
    async def handle_project_ready(user_id: str, score: float, level: str) -> None:
        """Fire when a user crosses the Project Ready threshold (≥ 61)."""
        if score < 61:
            return
        db = get_db()
        already = await db.notifications.find_one({
            "user_id": user_id,
            "type": "project_ready_milestone",
        })
        if already:
            return
        await db.notifications.insert_one({
            "user_id": user_id,
            "type": "project_ready_milestone",
            "category": "readiness",
            "priority": "high",
            "title": "You're Project Ready!",
            "message": (
                f"Congratulations! Your readiness score has reached {round(score)}% "
                f"({level}). You are now eligible for project deployment."
            ),
            "read": False,
            "created_at": datetime.utcnow(),
            "action_url": "/dashboard",
            "dedup_key": f"project_ready:{user_id}",
            "metadata": {"score": score, "level": level},
        })
        logger.info(f"[Workflow] project_ready milestone → {user_id}")

    # ── Roadmap stagnation → escalation reminder ───────────────────

    @staticmethod
    async def handle_roadmap_stagnation(user_id: str, roadmap_pct: float, stale_days: int) -> None:
        """Fire when a roadmap has < 20% completion and no progress for > 14 days."""
        if roadmap_pct >= 20 or stale_days <= 14:
            return
        db = get_db()
        already = await db.notifications.find_one({
            "user_id": user_id,
            "type": "roadmap_stagnation_reminder",
            "created_at": {"$gte": datetime.utcnow() - timedelta(days=7)},
        })
        if already:
            return
        await db.notifications.insert_one({
            "user_id": user_id,
            "type": "roadmap_stagnation_reminder",
            "category": "general",
            "priority": "medium",
            "title": "Your Learning Roadmap Needs Attention",
            "message": (
                f"Your roadmap is only {round(roadmap_pct)}% complete "
                f"and hasn't been updated in {stale_days} days. "
                "Complete a step today to maintain your readiness score."
            ),
            "read": False,
            "created_at": datetime.utcnow(),
            "action_url": "/roadmap",
            "dedup_key": f"roadmap_stagnation:{user_id}",
            "metadata": {"roadmap_pct": roadmap_pct, "stale_days": stale_days},
        })
        logger.info(f"[Workflow] roadmap_stagnation reminder → {user_id}")

    # ── Staffing gap → recommend candidates + notify managers ──────

    @staticmethod
    async def handle_staffing_gap(project_id: str, shortage: int, project_title: str) -> None:
        """Fire when a project has unfilled roles after auto-staff attempt."""
        if shortage <= 0:
            return
        db = get_db()
        already = await db.notifications.find_one({
            "type": "staffing_gap_alert",
            "metadata.project_id": project_id,
            "created_at": {"$gte": datetime.utcnow() - timedelta(hours=12)},
        })
        if already:
            return
        admins = await db.users.find({"role": "admin"}, {"_id": 1}).to_list(20)
        for admin in admins:
            admin_id = str(admin["_id"])
            await db.notifications.insert_one({
                "user_id": admin_id,
                "type": "staffing_gap_alert",
                "category": "general",
                "priority": "high",
                "title": "Staffing Gap Detected",
                "message": f'Project "{project_title}" is short {shortage} qualified employee(s). Review staffing recommendations.',
                "read": False,
                "created_at": datetime.utcnow(),
                "action_url": "/admin/projects",
                "dedup_key": f"staffing_gap:{project_id}:{admin_id}",
                "metadata": {"project_id": project_id, "shortage": shortage},
            })
        logger.info(f"[Workflow] staffing_gap alert → project {project_id} shortage={shortage}")

    # ── Readiness improvement → re-evaluate deployment eligibility ──

    @staticmethod
    async def handle_readiness_improvement(user_id: str, prev_score: float, curr_score: float) -> None:
        """Fire when readiness improves ≥ 10 points, especially crossing 61."""
        improvement = curr_score - prev_score
        if improvement < 10:
            return
        db = get_db()
        already = await db.notifications.find_one({
            "user_id": user_id,
            "type": "readiness_improvement",
            "created_at": {"$gte": datetime.utcnow() - timedelta(days=3)},
        })
        if already:
            return
        crossed_threshold = prev_score < 61 <= curr_score
        msg = (
            f"Your readiness improved from {round(prev_score)}% to {round(curr_score)}%. "
            + ("You are now eligible for project deployment!" if crossed_threshold
               else "Keep up the momentum to reach deployment eligibility.")
        )
        await db.notifications.insert_one({
            "user_id": user_id,
            "type": "readiness_improvement",
            "category": "readiness",
            "priority": "medium",
            "title": "Readiness Score Improved!",
            "message": msg,
            "read": False,
            "created_at": datetime.utcnow(),
            "action_url": "/dashboard",
            "dedup_key": f"readiness_improvement:{user_id}:{round(curr_score)}",
            "metadata": {"prev_score": prev_score, "curr_score": curr_score, "crossed_threshold": crossed_threshold},
        })
        logger.info(f"[Workflow] readiness_improvement → {user_id} (+{round(improvement)})")

    # ── Bench duration threshold → prioritize deployment ───────────

    @staticmethod
    async def handle_bench_duration(user_id: str, bench_days: int, readiness_score: float) -> None:
        """Fire when an employee has been on bench > 30 days with readiness ≥ 61."""
        if bench_days < 30 or readiness_score < 61:
            return
        db = get_db()
        already = await db.notifications.find_one({
            "user_id": user_id,
            "type": "bench_duration_alert",
            "created_at": {"$gte": datetime.utcnow() - timedelta(days=7)},
        })
        if already:
            return
        admins = await db.users.find({"role": "admin"}, {"_id": 1}).to_list(20)
        for admin in admins:
            admin_id = str(admin["_id"])
            await db.notifications.insert_one({
                "user_id": admin_id,
                "type": "bench_duration_alert",
                "category": "general",
                "priority": "medium",
                "title": "Long Bench Duration Alert",
                "message": f"An employee has been deployment-ready for {bench_days} days without project assignment. Consider prioritizing their deployment.",
                "read": False,
                "created_at": datetime.utcnow(),
                "action_url": "/admin/employees",
                "dedup_key": f"bench_duration:{user_id}:{admin_id}",
                "metadata": {"target_user_id": user_id, "bench_days": bench_days, "readiness_score": readiness_score},
            })
        logger.info(f"[Workflow] bench_duration alert → {user_id} ({bench_days}d)")

    # ── Full org sweep — run all workflows across all employees ────

    @staticmethod
    async def run_org_sweep() -> Dict[str, Any]:
        """
        Batch sweep: evaluate every candidate and fire any pending workflows.
        Safe to run on a schedule (idempotent per TTL windows above).
        """
        db = get_db()
        employees = await db.users.find(
            {"role": "candidate"}, {"_id": 1}
        ).to_list(200)

        user_ids = [str(emp["_id"]) for emp in employees]
        readiness_docs, roadmaps_raw, projects_raw = await asyncio.gather(
            db.readiness_history.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.roadmaps.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.projects.find({}).to_list(200),
        )
        readiness_map = {r["user_id"]: r for r in readiness_docs}
        roadmap_map = {r["user_id"]: r for r in roadmaps_raw}
        deployed_ids: set = set()
        for p in projects_raw:
            for uid in (p.get("assigned_employees") or []):
                deployed_ids.add(uid)

        now = datetime.utcnow()
        triggered = 0
        errors = 0

        for uid in user_ids:
            try:
                rh = readiness_map.get(uid)
                if rh:
                    history = rh.get("history") or []
                    curr_score = rh.get("current_score") or 0
                    curr_level = rh.get("current_level") or get_readiness_level(curr_score)

                    # Readiness drop workflow
                    if len(history) >= 2:
                        prev = history[-2].get("score", 0) or 0
                        curr = history[-1].get("score", 0) or 0
                        if (prev - curr) >= 10:
                            await WorkflowEngine.handle_readiness_drop(uid, prev, curr)
                            triggered += 1

                    # Project-ready milestone workflow
                    if curr_score >= 61:
                        await WorkflowEngine.handle_project_ready(uid, curr_score, curr_level)
                        triggered += 1

                    # Readiness improvement workflow
                    if len(history) >= 2:
                        prev2 = history[-2].get("score", 0) or 0
                        curr2 = history[-1].get("score", 0) or 0
                        if (curr2 - prev2) >= 10:
                            await WorkflowEngine.handle_readiness_improvement(uid, prev2, curr2)
                            triggered += 1

                    # Bench duration workflow
                    if uid not in deployed_ids and curr_score >= 61:
                        emp_doc = next((e for e in employees if str(e["_id"]) == uid), None)
                        if emp_doc:
                            last_login = emp_doc.get("last_login")
                            if isinstance(last_login, datetime):
                                bench_days = (now - last_login).days
                                await WorkflowEngine.handle_bench_duration(uid, bench_days, curr_score)
                                triggered += 1

                # Roadmap stagnation workflow
                rm = roadmap_map.get(uid)
                if rm:
                    steps = rm.get("steps") or []
                    if steps:
                        done = sum(1 for s in steps if s.get("completed"))
                        pct = done / len(steps) * 100
                        updated_at = rm.get("updated_at")
                        stale_days = (now - updated_at).days if isinstance(updated_at, datetime) else 0
                        if pct < 20 and stale_days > 14:
                            await WorkflowEngine.handle_roadmap_stagnation(uid, pct, stale_days)
                            triggered += 1
            except Exception as e:
                logger.error(f"[Workflow] sweep error for {uid}: {e}")
                errors += 1

        return {
            "swept": len(user_ids),
            "triggered": triggered,
            "errors": errors,
            "ran_at": now.isoformat(),
        }
