from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from collections import defaultdict
from bson import ObjectId
from app.core.database import get_db
import asyncio
import logging

logger = logging.getLogger(__name__)


class DeploymentEngine:
    """
    Project staffing intelligence.
    Matches employees to projects using skill_engine + readiness_engine data.
    No business logic is duplicated — all scoring derived from persisted collections.
    """

    @staticmethod
    async def create_project(data: Dict[str, Any]) -> str:
        """Insert a new project document."""
        db = get_db()
        doc = {
            "title": data.get("title", "Untitled Project"),
            "description": data.get("description", ""),
            "required_skills": [s.lower().strip() for s in (data.get("required_skills") or []) if s],
            "readiness_threshold": data.get("readiness_threshold", 61),
            "urgency": data.get("urgency", "medium"),
            "team_size": max(1, int(data.get("team_size") or 1)),
            "created_by": data.get("created_by"),
            "status": "open",
            "assigned_employees": [],
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
        }
        result = await db.projects.insert_one(doc)
        return str(result.inserted_id)

    @staticmethod
    async def list_projects(skip: int = 0, limit: int = 50) -> Dict[str, Any]:
        """List all projects with employee count."""
        db = get_db()
        total = await db.projects.count_documents({})
        docs = await db.projects.find({}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
        for d in docs:
            d["_id"] = str(d["_id"])
            ts = d.get("created_at")
            if isinstance(ts, datetime):
                d["created_at"] = ts.isoformat()
            ts2 = d.get("updated_at")
            if isinstance(ts2, datetime):
                d["updated_at"] = ts2.isoformat()
        return {"total": total, "projects": docs}

    @staticmethod
    async def get_recommendations(project_id: str) -> Dict[str, Any]:
        """
        Rank all available employees for a project.
        Scoring: skill_match(50%) + readiness_score(50%) = deployment_confidence.
        Learning curve risk = 100 - deployment_confidence.
        """
        db = get_db()
        try:
            proj = await db.projects.find_one({"_id": ObjectId(project_id)})
        except Exception:
            return {"error": "Invalid project ID"}
        if not proj:
            return {"error": "Project not found"}

        required_skills = set(proj.get("required_skills") or [])
        readiness_threshold = proj.get("readiness_threshold") or 61
        team_size = proj.get("team_size") or 1
        assigned = set(proj.get("assigned_employees") or [])

        employees = await db.users.find(
            {"role": "candidate", "is_active": True}
        ).to_list(200)
        user_ids = [str(emp["_id"]) for emp in employees]

        readiness_docs, analysis_raw = await asyncio.gather(
            db.readiness_history.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.analysis_results.find({"user_id": {"$in": user_ids}}).sort("analyzed_at", -1).to_list(1000),
        )
        readiness_map = {r["user_id"]: r for r in readiness_docs}
        analysis_map: Dict[str, Any] = {}
        for a in analysis_raw:
            uid = a["user_id"]
            if uid not in analysis_map:
                analysis_map[uid] = a

        recommendations: List[Dict] = []

        for emp in employees:
            uid = str(emp["_id"])
            if uid in assigned:
                continue

            # Build full skill set from profile + latest analysis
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
            skill_match_pct = round(len(matched) / len(required_skills) * 100) if required_skills else 100
            missing = list(required_skills - emp_skills)

            rh = readiness_map.get(uid)
            readiness_score = float(rh.get("current_score") or 0) if rh else 0
            readiness_level = rh.get("current_level", "Not Ready") if rh else "Not Ready"

            deployment_confidence = round(skill_match_pct * 0.5 + readiness_score * 0.5)
            deployment_confidence = max(0, min(100, deployment_confidence))
            learning_curve_risk = 100 - deployment_confidence
            risk_label = "High" if learning_curve_risk > 60 else "Medium" if learning_curve_risk > 30 else "Low"
            meets_threshold = readiness_score >= readiness_threshold

            recommendations.append({
                "user_id": uid,
                "full_name": emp.get("full_name", ""),
                "email": emp.get("email", ""),
                "status": emp.get("status", "Active"),
                "readiness_score": readiness_score,
                "readiness_level": readiness_level,
                "skill_match_pct": skill_match_pct,
                "matched_skills": sorted(matched),
                "missing_skills": missing[:5],
                "learning_curve_risk": learning_curve_risk,
                "risk_label": risk_label,
                "deployment_confidence": deployment_confidence,
                "meets_threshold": meets_threshold,
            })

        recommendations.sort(key=lambda r: (-int(r["meets_threshold"]), -r["deployment_confidence"]))

        top_n = recommendations[:team_size]
        deployable_in_top = sum(1 for r in top_n if r["meets_threshold"])
        shortage = max(0, team_size - deployable_in_top)

        return {
            "project_id": project_id,
            "project_title": proj.get("title"),
            "required_skills": sorted(required_skills),
            "readiness_threshold": readiness_threshold,
            "team_size": team_size,
            "total_candidates": len(recommendations),
            "deployable_candidates": sum(1 for r in recommendations if r["meets_threshold"]),
            "staffing_shortage": shortage,
            "over_allocation_risk": shortage > 0,
            "top_recommendations": recommendations[:10],
            "generated_at": datetime.utcnow().isoformat(),
        }

    @staticmethod
    async def assign_employee(project_id: str, user_id: str) -> Dict[str, Any]:
        """Add an employee to a project's assigned_employees list."""
        db = get_db()
        try:
            oid = ObjectId(project_id)
        except Exception:
            return {"error": "Invalid project ID"}

        result = await db.projects.update_one(
            {"_id": oid},
            {"$addToSet": {"assigned_employees": user_id}, "$set": {"updated_at": datetime.utcnow()}}
        )
        if result.matched_count == 0:
            return {"error": "Project not found"}

        project = await db.projects.find_one({"_id": oid})
        if project:
            await db.notifications.insert_one({
                "user_id": user_id,
                "type": "project_assigned",
                "category": "general",
                "priority": "high",
                "title": "Assigned to Project",
                "message": f'You have been assigned to: "{project.get("title")}". Contact your manager for next steps.',
                "read": False,
                "created_at": datetime.utcnow(),
                "action_url": "/dashboard",
                "dedup_key": f"project_assigned:{user_id}:{project_id}",
                "metadata": {"project_id": project_id, "project_title": project.get("title")},
            })

        return {"message": "Employee assigned to project", "project_id": project_id, "user_id": user_id}
