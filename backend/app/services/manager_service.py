from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from collections import defaultdict
from app.core.database import get_db
from app.services.readiness_engine import ReadinessEngine, get_readiness_level
import asyncio
import logging

logger = logging.getLogger(__name__)


class ManagerService:
    """
    Manager-level workforce intelligence.
    Reuses readiness_engine, skill_engine, timeline_service — no duplicate logic.
    """

    @staticmethod
    async def get_team_dashboard(scope_user_ids: Optional[List[str]] = None) -> Dict[str, Any]:
        """Full team workforce intelligence dashboard. scope_user_ids=None means admin (all)."""
        db = get_db()

        query: Dict[str, Any] = {"role": "candidate", "is_active": True}
        if scope_user_ids is not None:
            from bson import ObjectId
            oids = []
            for uid in scope_user_ids:
                try:
                    oids.append(ObjectId(uid))
                except Exception:
                    pass
            query["_id"] = {"$in": oids}

        employees = await db.users.find(query).to_list(200)

        if not employees:
            return {"total_employees": 0}

        user_ids = [str(emp["_id"]) for emp in employees]
        now = datetime.utcnow()
        last_30d = now - timedelta(days=30)

        # Batch-fetch all data (5 parallel)
        readiness_docs, roadmaps_raw, exam_asgns_raw, analysis_raw, interviews_raw = await asyncio.gather(
            db.readiness_history.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.roadmaps.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.exam_assignments.find({"user_id": {"$in": user_ids}}).sort("submitted_at", -1).to_list(2000),
            db.analysis_results.find({"user_id": {"$in": user_ids}}).sort("analyzed_at", -1).to_list(1000),
            db.interview_sessions.find(
                {"user_id": {"$in": user_ids}, "status": "completed"}
            ).sort("created_at", -1).to_list(500),
        )

        # Build in-memory maps
        readiness_map = {r["user_id"]: r for r in readiness_docs}
        roadmap_map = {r["user_id"]: r for r in roadmaps_raw}

        analysis_map: Dict[str, Any] = {}
        for a in analysis_raw:
            uid = a["user_id"]
            if uid not in analysis_map:
                analysis_map[uid] = a

        exam_map: Dict[str, List] = defaultdict(list)
        for ea in exam_asgns_raw:
            exam_map[ea["user_id"]].append(ea)

        iv_map: Dict[str, List] = defaultdict(list)
        for iv in interviews_raw:
            iv_map[iv["user_id"]].append(iv)

        # Process employees
        team_members: List[Dict] = []
        readiness_distribution: Dict[str, int] = defaultdict(int)
        at_risk: List[Dict] = []
        top_performers: List[Dict] = []
        deployment_ready: List[Dict] = []
        stagnant_learners: List[Dict] = []
        all_scores: List[float] = []
        skill_coverage: Dict[str, int] = defaultdict(int)

        for emp in employees:
            uid = str(emp["_id"])
            name = emp.get("full_name") or emp.get("email") or "Unknown"

            # Readiness
            rh = readiness_map.get(uid)
            readiness_score = float(rh["current_score"]) if rh and rh.get("current_score") is not None else None
            readiness_level = rh.get("current_level", "Not Ready") if rh else "Not Ready"
            if readiness_score is not None:
                all_scores.append(readiness_score)
                readiness_distribution[readiness_level] += 1

            # Roadmap progress
            rm = roadmap_map.get(uid)
            roadmap_pct = 0
            roadmap_updated = None
            if rm:
                steps = rm.get("steps") or []
                if steps:
                    done = sum(1 for s in steps if s.get("completed"))
                    roadmap_pct = round(done / len(steps) * 100)
                roadmap_updated = rm.get("updated_at")

            # Exam stats
            user_exams = exam_map.get(uid, [])
            completed_exams = [e for e in user_exams if e.get("status") == "completed"]
            total_exams = len(user_exams)
            exam_completion_rate = round(len(completed_exams) / total_exams * 100) if total_exams else 0
            avg_exam_score = None
            if completed_exams:
                scores = [e.get("score") for e in completed_exams if e.get("score") is not None]
                if scores:
                    avg_exam_score = round(sum(scores) / len(scores), 1)

            # Interview stats
            user_ivs = iv_map.get(uid, [])
            avg_iv_score = None
            if user_ivs:
                iv_scores = []
                for iv in user_ivs[:5]:
                    fr = iv.get("final_report") or {}
                    s = iv.get("overall_score") or fr.get("average_score") or fr.get("overall_score")
                    if s is not None:
                        iv_scores.append(float(s))
                if iv_scores:
                    avg_iv_score = round(sum(iv_scores) / len(iv_scores), 1)

            # Skills
            skills = [sk for sk in (emp.get("skills") or []) + (emp.get("extracted_skills") or []) if sk]
            for sk in skills:
                skill_coverage[sk.lower().strip()] += 1

            # Inactivity
            ll = emp.get("last_login")
            days_inactive = (now - ll).days if isinstance(ll, datetime) else None

            sc = readiness_score or 0
            member = {
                "user_id": uid,
                "full_name": name,
                "email": emp.get("email"),
                "status": emp.get("status", "Active"),
                "readiness_score": readiness_score,
                "readiness_level": readiness_level,
                "roadmap_pct": roadmap_pct,
                "exam_completion_rate": exam_completion_rate,
                "avg_exam_score": avg_exam_score,
                "avg_interview_score": avg_iv_score,
                "days_inactive": days_inactive,
                "skills_count": len(skills),
                "last_login": ll.isoformat() if isinstance(ll, datetime) else None,
            }
            team_members.append(member)

            # Categorize
            if sc >= 76:
                top_performers.append({"user_id": uid, "full_name": name, "readiness_score": sc, "readiness_level": readiness_level})
            if sc >= 61:
                deployment_ready.append({"user_id": uid, "full_name": name, "readiness_score": sc, "status": emp.get("status")})
            if sc < 40 and (days_inactive or 0) > 14:
                at_risk.append({"user_id": uid, "full_name": name, "readiness_score": sc, "days_inactive": days_inactive, "email": emp.get("email")})
            if roadmap_pct < 20 and sc < 50:
                stagnant_learners.append({"user_id": uid, "full_name": name, "roadmap_pct": roadmap_pct, "readiness_score": sc})

        # Coaching suggestions
        coaching_suggestions: List[Dict] = []
        if at_risk:
            coaching_suggestions.append({"priority": "high", "action": f"Schedule 1-on-1 with {len(at_risk)} at-risk employee(s)", "category": "engagement", "count": len(at_risk)})
        if stagnant_learners:
            coaching_suggestions.append({"priority": "medium", "action": f"Assign structured roadmaps to {len(stagnant_learners)} stagnant learner(s)", "category": "learning", "count": len(stagnant_learners)})
        if deployment_ready:
            coaching_suggestions.append({"priority": "high", "action": f"{len(deployment_ready)} employee(s) are project-ready — initiate deployment", "category": "deployment", "count": len(deployment_ready)})
        exam_completion_avg = sum(
            (1 if e.get("status") == "completed" else 0)
            for uid_exams in exam_map.values()
            for e in uid_exams
        )
        if exam_completion_avg == 0 and any(exam_map.values()):
            coaching_suggestions.append({"priority": "medium", "action": "Follow up on pending exam assignments", "category": "exams", "count": None})

        # Skill heatmap (top 15)
        skill_heatmap = [{"skill": k, "count": v} for k, v in sorted(skill_coverage.items(), key=lambda x: -x[1])[:15]]

        return {
            "total_employees": len(employees),
            "avg_readiness": round(sum(all_scores) / len(all_scores), 1) if all_scores else None,
            "readiness_distribution": dict(readiness_distribution),
            "deployment_ready_count": len(deployment_ready),
            "at_risk_count": len(at_risk),
            "top_performers": top_performers[:5],
            "at_risk_employees": at_risk[:10],
            "deployment_ready": deployment_ready[:10],
            "stagnant_learners": stagnant_learners[:8],
            "skill_heatmap": skill_heatmap,
            "coaching_suggestions": coaching_suggestions,
            "team_members": team_members,
            "generated_at": now.isoformat(),
        }

    @staticmethod
    async def get_team_skills() -> Dict[str, Any]:
        """Org-wide skill coverage — delegates to SkillEngine."""
        from app.services.skill_engine import SkillEngine
        return await SkillEngine.get_org_skill_intelligence()

    @staticmethod
    async def get_alerts() -> List[Dict[str, Any]]:
        """Enterprise alerts — delegates to AnalyticsService."""
        from app.services.analytics_service import AnalyticsService
        return await AnalyticsService.get_enterprise_alerts()

    @staticmethod
    async def get_employee_insights(user_id: str) -> Dict[str, Any]:
        """Deep per-employee insights — reuses existing engines."""
        from app.services.skill_engine import SkillEngine
        from app.services.timeline_service import TimelineService

        readiness, skills, timeline = await asyncio.gather(
            ReadinessEngine.get_user_readiness(user_id),
            SkillEngine.get_user_skill_evolution(user_id),
            TimelineService.get_user_timeline(user_id, limit=10),
        )

        score = readiness.get("composite_score") or 0
        level = readiness.get("readiness_level", "Not Ready")

        # Coaching recommendations from computed data
        recs: List[Dict] = []
        if score < 40:
            recs.append({"priority": "high", "action": "Assign structured learning roadmap immediately", "category": "learning"})
        elif score >= 61:
            recs.append({"priority": "high", "action": "Employee is project-ready — consider for deployment", "category": "deployment"})
        stagnant = skills.get("stagnant_skills", [])
        if stagnant:
            recs.append({"priority": "medium", "action": f"Address stagnant skills: {', '.join(stagnant[:3])}", "category": "skills"})
        velocity = skills.get("learning_velocity")
        if velocity is not None and velocity < 1.0:
            recs.append({"priority": "medium", "action": "Learning velocity is low — assign engaging assessments", "category": "learning"})
        emerging = skills.get("emerging_skills", [])
        if emerging:
            recs.append({"priority": "low", "action": f"Encourage growth in: {', '.join(emerging[:2])}", "category": "skills"})

        # Workforce risk signals
        risk_signals: List[Dict] = []
        components = readiness.get("components", {})
        for key, comp in components.items():
            if comp.get("score", 100) < 40:
                risk_signals.append({"component": comp.get("label", key), "score": comp.get("score"), "severity": "high"})

        return {
            "user_id": user_id,
            "readiness": readiness,
            "skill_evolution": skills,
            "recent_timeline": timeline,
            "coaching_recommendations": recs,
            "risk_signals": risk_signals,
            "readiness_level": level,
            "composite_score": score,
        }
