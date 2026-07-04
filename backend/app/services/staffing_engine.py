from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from collections import defaultdict
from bson import ObjectId
from app.core.database import get_db
from app.services.resume.skill_taxonomy import skill_key
import asyncio
import logging

logger = logging.getLogger(__name__)


def _skill_credit(skill_status: dict, skill: str) -> float:
    """Weight for a matched required skill based on its validation status:
    exam-verified skills count fully, unverified claims and failed
    validation attempts count partially."""
    entry = (skill_status or {}).get(skill_key(skill))
    if not entry:
        return 0.5  # matched via plain skills list, never entered the claim pipeline
    status = entry.get("status")
    if status == "verified":
        return 1.0
    if status == "assessed":
        return 0.25
    return 0.5  # claimed, not yet tested


class StaffingEngine:
    """
    Extended project staffing intelligence.
    Richer fit scoring than DeploymentEngine:
      skill_match          40%  (weighted: verified=100%, claimed=50%, assessed<60%=25%)
      readiness_score      35%
      interview_performance 15%
      roadmap_completion   10%
    """

    @staticmethod
    def _compute_fit(
        skill_match_pct: float,
        readiness_score: float,
        interview_avg: Optional[float],
        roadmap_pct: Optional[float],
    ) -> Dict[str, Any]:
        iv_score  = interview_avg  if interview_avg  is not None else readiness_score * 0.7
        rm_score  = roadmap_pct   if roadmap_pct    is not None else 0.0

        fit = round(
            skill_match_pct * 0.40
            + readiness_score  * 0.35
            + iv_score         * 0.15
            + rm_score         * 0.10
        )
        fit = max(0, min(100, fit))

        onboarding_effort = 100 - fit
        risk_label = "High" if onboarding_effort > 60 else "Medium" if onboarding_effort > 30 else "Low"
        deployment_confidence = fit

        return {
            "fit_score": fit,
            "onboarding_effort": onboarding_effort,
            "risk_label": risk_label,
            "deployment_confidence": deployment_confidence,
            "components": {
                "skill_match": round(skill_match_pct, 1),
                "readiness": round(readiness_score, 1),
                "interview": round(iv_score, 1),
                "roadmap": round(rm_score, 1),
            },
        }

    @staticmethod
    async def get_staffing_recommendations(project_id: str) -> Dict[str, Any]:
        """
        Rank all available employees for a project with extended fit scoring.
        """
        db = get_db()
        try:
            proj = await db.projects.find_one({"_id": ObjectId(project_id)})
        except Exception:
            return {"error": "Invalid project ID"}
        if not proj:
            return {"error": "Project not found"}

        required_skills = set(s.lower().strip() for s in (proj.get("required_skills") or []) if s)
        threshold = proj.get("readiness_threshold") or 61
        team_size = max(1, int(proj.get("team_size") or 1))
        assigned  = set(proj.get("assigned_employees") or [])

        employees = await db.users.find(
            {"role": "candidate", "is_active": True}
        ).to_list(200)
        user_ids = [str(e["_id"]) for e in employees]

        readiness_docs, analysis_raw, interviews_raw, roadmaps_raw = await asyncio.gather(
            db.readiness_history.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.analysis_results.find({"user_id": {"$in": user_ids}}).sort("analyzed_at", -1).to_list(1000),
            db.interview_sessions.find({"user_id": {"$in": user_ids}, "status": "completed"}).to_list(1000),
            db.roadmaps.find({"user_id": {"$in": user_ids}}).to_list(500),
        )

        readiness_map: Dict[str, Any] = {r["user_id"]: r for r in readiness_docs}
        analysis_map:  Dict[str, Any] = {}
        for a in analysis_raw:
            uid = a["user_id"]
            if uid not in analysis_map:
                analysis_map[uid] = a

        iv_scores: Dict[str, List[float]] = defaultdict(list)
        for iv in interviews_raw:
            uid = iv.get("user_id")
            sc  = iv.get("score") or iv.get("final_report", {}).get("average_score")
            if uid and sc is not None:
                iv_scores[uid].append(float(sc))

        roadmap_pct_map: Dict[str, float] = {}
        for rm in roadmaps_raw:
            uid   = rm["user_id"]
            steps = rm.get("steps") or []
            if steps:
                done = sum(1 for s in steps if s.get("completed"))
                roadmap_pct_map[uid] = round(done / len(steps) * 100, 1)

        candidates: List[Dict] = []

        for emp in employees:
            uid = str(emp["_id"])
            if uid in assigned:
                continue

            # Skills
            emp_skills: set = set()
            for sk in (emp.get("skills") or []) + (emp.get("extracted_skills") or []):
                if sk:
                    emp_skills.add(sk.lower().strip())
            la = analysis_map.get(uid)
            if la:
                for sk in (la.get("matched_skills") or []):
                    if sk:
                        emp_skills.add(sk.lower().strip())

            matched = required_skills & emp_skills if required_skills else set()
            skill_status = emp.get("skill_status") or {}
            if required_skills:
                weighted_credit = sum(_skill_credit(skill_status, sk) for sk in matched)
                skill_match_pct = round(weighted_credit / len(required_skills) * 100)
            else:
                skill_match_pct = 100
            missing = sorted(required_skills - emp_skills)

            rh = readiness_map.get(uid)
            readiness_score = float(rh.get("current_score") or 0) if rh else 0.0
            readiness_level = rh.get("current_level", "Not Ready") if rh else "Not Ready"

            iv_list = iv_scores.get(uid, [])
            interview_avg = round(sum(iv_list) / len(iv_list), 1) if iv_list else None

            rm_pct = roadmap_pct_map.get(uid)

            fit_data = StaffingEngine._compute_fit(skill_match_pct, readiness_score, interview_avg, rm_pct)
            meets_threshold = readiness_score >= threshold

            candidates.append({
                "user_id": uid,
                "full_name": emp.get("full_name") or "",
                "email": emp.get("email") or "",
                "readiness_score": readiness_score,
                "readiness_level": readiness_level,
                "skill_match_pct": skill_match_pct,
                "matched_skills": sorted(matched)[:8],
                "missing_skills": missing[:5],
                "interview_avg": interview_avg,
                "roadmap_pct": rm_pct,
                "meets_threshold": meets_threshold,
                **fit_data,
            })

        candidates.sort(key=lambda c: (-int(c["meets_threshold"]), -c["fit_score"]))

        top_n = candidates[:team_size]
        filled = sum(1 for c in top_n if c["meets_threshold"])
        shortage = max(0, team_size - filled)

        return {
            "project_id": project_id,
            "project_title": proj.get("title"),
            "required_skills": sorted(required_skills),
            "readiness_threshold": threshold,
            "team_size": team_size,
            "total_candidates": len(candidates),
            "deployable_candidates": sum(1 for c in candidates if c["meets_threshold"]),
            "staffing_shortage": shortage,
            "over_allocation_risk": shortage > 0,
            "top_recommendations": candidates[:10],
            "generated_at": datetime.utcnow().isoformat(),
        }

    @staticmethod
    async def get_staffing_gaps(project_id: str) -> Dict[str, Any]:
        """Identify skill gaps that no available employee can fill."""
        db = get_db()
        try:
            proj = await db.projects.find_one({"_id": ObjectId(project_id)})
        except Exception:
            return {"error": "Invalid project ID"}
        if not proj:
            return {"error": "Project not found"}

        required_skills = set(s.lower().strip() for s in (proj.get("required_skills") or []) if s)
        if not required_skills:
            return {"project_id": project_id, "gaps": [], "coverage": {}, "gap_count": 0}

        employees = await db.users.find({"role": "candidate", "is_active": True}).to_list(200)
        user_ids  = [str(e["_id"]) for e in employees]
        analysis_raw = await db.analysis_results.find(
            {"user_id": {"$in": user_ids}}
        ).sort("analyzed_at", -1).to_list(1000)

        org_skills: set = set()
        for emp in employees:
            for sk in (emp.get("skills") or []) + (emp.get("extracted_skills") or []):
                if sk:
                    org_skills.add(sk.lower().strip())
        analysis_map: Dict[str, Any] = {}
        for a in analysis_raw:
            uid = a["user_id"]
            if uid not in analysis_map:
                analysis_map[uid] = a
        for a in analysis_map.values():
            for sk in (a.get("matched_skills") or []):
                if sk:
                    org_skills.add(sk.lower().strip())

        gaps = sorted(required_skills - org_skills)
        partial: List[Dict] = []
        for sk in required_skills:
            holders = 0
            for emp in employees:
                emp_skills: set = set()
                for s in (emp.get("skills") or []) + (emp.get("extracted_skills") or []):
                    emp_skills.add(s.lower().strip())
                la = analysis_map.get(str(emp["_id"]))
                if la:
                    for s in (la.get("matched_skills") or []):
                        emp_skills.add(s.lower().strip())
                if sk in emp_skills:
                    holders += 1
            coverage_pct = round(holders / len(employees) * 100) if employees else 0
            partial.append({"skill": sk, "holders": holders, "coverage_pct": coverage_pct})

        partial.sort(key=lambda x: x["coverage_pct"])

        return {
            "project_id": project_id,
            "project_title": proj.get("title"),
            "required_skill_count": len(required_skills),
            "gap_count": len(gaps),
            "hard_gaps": gaps,
            "skill_coverage": partial,
            "generated_at": datetime.utcnow().isoformat(),
        }

    @staticmethod
    async def auto_staff(project_id: str, admin_id: str) -> Dict[str, Any]:
        """Automatically assign the top-fit employees up to team_size."""
        from app.services.audit_service import AuditService

        db = get_db()
        recs = await StaffingEngine.get_staffing_recommendations(project_id)
        if "error" in recs:
            return recs

        team_size = recs["team_size"]
        top = [c for c in recs["top_recommendations"] if c["meets_threshold"]][:team_size]

        if not top:
            return {"message": "No qualified candidates available", "assigned": 0}

        try:
            oid = ObjectId(project_id)
        except Exception:
            return {"error": "Invalid project ID"}

        proj = await db.projects.find_one({"_id": oid})
        assigned_count = 0
        for cand in top:
            uid = cand["user_id"]
            await db.projects.update_one(
                {"_id": oid},
                {"$addToSet": {"assigned_employees": uid}, "$set": {"updated_at": datetime.utcnow()}},
            )
            await db.notifications.insert_one({
                "user_id": uid,
                "type": "auto_staffed",
                "category": "general",
                "priority": "high",
                "title": "Auto-Assigned to Project",
                "message": f'You have been automatically assigned to "{proj.get("title", "")}" based on your fit score.',
                "read": False,
                "created_at": datetime.utcnow(),
                "action_url": "/dashboard",
                "dedup_key": f"auto_staffed:{uid}:{project_id}",
                "metadata": {"project_id": project_id, "fit_score": cand.get("fit_score")},
            })
            await db.project_events.insert_one({
                "project_id": project_id,
                "event_type": "employee_assigned",
                "user_id": uid,
                "by": admin_id,
                "fit_score": cand.get("fit_score"),
                "auto": True,
                "created_at": datetime.utcnow(),
            })
            assigned_count += 1

        try:
            await AuditService.log(
                admin_id=admin_id, action="auto_staff_project",
                entity="project", entity_id=project_id,
                details={"assigned_count": assigned_count}, severity="medium",
            )
        except Exception:
            pass

        return {
            "project_id": project_id,
            "assigned": assigned_count,
            "message": f"Auto-staffed {assigned_count} employee(s)",
        }
