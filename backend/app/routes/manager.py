from fastapi import APIRouter, Depends, Query, HTTPException
from fastapi.responses import FileResponse
from typing import Optional, List
from pydantic import BaseModel
from app.services.manager_service import ManagerService
from app.services.learning_service import LearningService, LearningPathService, ConsistencyEngine
from app.services.readiness_engine import ReadinessEngine
from app.services.notification_orchestrator import NotificationOrchestrator
from app.core.database import get_db
from app.routes.auth import require_manager, get_manager_employees
from datetime import datetime
from bson import ObjectId
import os
import re
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/manager", tags=["manager"])


@router.get("/dashboard")
async def get_manager_dashboard(
    scope_user_ids: Optional[List[str]] = Depends(get_manager_employees),
):
    try:
        data = await ManagerService.get_team_dashboard(scope_user_ids=scope_user_ids)
        return {"success": True, "data": data, "message": "Dashboard loaded"}
    except Exception as e:
        logger.error("manager/dashboard error: %s", e)
        return {"success": False, "data": {}, "message": "Dashboard unavailable"}


@router.get("/team-readiness")
async def get_team_readiness(
    scope_user_ids: Optional[List[str]] = Depends(get_manager_employees),
):
    try:
        raw = await ManagerService.get_team_dashboard(scope_user_ids=scope_user_ids)
        data = {k: raw.get(k) for k in (
            "total_employees", "avg_readiness", "readiness_distribution",
            "deployment_ready_count", "at_risk_count", "top_performers",
            "at_risk_employees", "deployment_ready", "stagnant_learners", "coaching_suggestions",
        )}
        return {"success": True, "data": data, "message": "Team readiness loaded"}
    except Exception as e:
        logger.error("manager/team-readiness error: %s", e)
        return {"success": False, "data": {}, "message": "Team readiness unavailable"}


@router.get("/team-skills")
async def get_team_skills(_: dict = Depends(require_manager)):
    try:
        data = await ManagerService.get_team_skills()
        return {"success": True, "data": data, "message": "Team skills loaded"}
    except Exception as e:
        logger.error("manager/team-skills error: %s", e)
        return {"success": False, "data": {}, "message": "Team skills unavailable"}


@router.get("/alerts")
async def get_manager_alerts(_: dict = Depends(require_manager)):
    try:
        data = await ManagerService.get_alerts()
        return {"success": True, "data": data, "message": "Alerts loaded"}
    except Exception as e:
        logger.error("manager/alerts error: %s", e)
        return {"success": False, "data": [], "message": "Alerts unavailable"}


@router.get("/employees/{user_id}/insights")
async def get_employee_insights(user_id: str, _: dict = Depends(require_manager)):
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await ManagerService.get_employee_insights(user_id)
        return {"success": True, "data": data, "message": "Employee insights loaded"}
    except Exception as e:
        logger.error("manager/insights error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Insights unavailable"}


def _ser(doc: dict) -> dict:
    """Shallow-serialize MongoDB document: ObjectId → str, datetime → ISO."""
    out = {}
    for k, v in doc.items():
        if isinstance(v, ObjectId):
            out[k] = str(v)
        elif isinstance(v, datetime):
            out[k] = v.isoformat()
        elif isinstance(v, list):
            out[k] = [(_ser(i) if isinstance(i, dict) else (str(i) if isinstance(i, ObjectId) else i)) for i in v]
        elif isinstance(v, dict):
            out[k] = _ser(v)
        else:
            out[k] = v
    return out


@router.get("/employees/{user_id}/resume")
async def get_employee_resume(user_id: str, _: dict = Depends(require_manager)):
    """Manager: full resume intelligence — all uploads, latest analysis, skills, score history."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": None, "message": "Invalid user ID"}
    try:
        db = get_db()
        import asyncio

        # Fetch resumes (keep file_path for download, strip large text fields)
        raw_resumes, raw_analyses, user_doc = await asyncio.gather(
            db["resumes"].find(
                {"user_id": user_id},
                {"extracted_text": 0, "extracted_data": 0},
            ).sort("uploaded_at", -1).to_list(10),
            db["analysis_results"].find({"user_id": user_id}).sort("analyzed_at", -1).to_list(20),
            db["users"].find_one({"_id": ObjectId(user_id)}, {"skills": 1, "extracted_skills": 1, "matching_skills": 1, "missing_skills": 1, "resume_scores": 1, "skill_status": 1}),
        )

        resumes = [_ser(r) for r in raw_resumes]
        analyses = [_ser(a) for a in raw_analyses]
        latest_analysis = analyses[0] if analyses else None

        # Resume score history from user doc or derived from analyses
        resume_scores = []
        if user_doc and user_doc.get("resume_scores"):
            resume_scores = user_doc["resume_scores"]
        elif analyses:
            resume_scores = [
                {"score": a.get("final_readiness_score"), "analyzed_at": a.get("analyzed_at")}
                for a in analyses if a.get("final_readiness_score") is not None
            ]

        return {
            "success": True,
            "data": {
                "resumes":          resumes,
                "latest_analysis":  latest_analysis,
                "resume_scores":    resume_scores,
                "skills":           (user_doc or {}).get("skills")           or [],
                "extracted_skills": (user_doc or {}).get("extracted_skills") or [],
                "matching_skills":  (user_doc or {}).get("matching_skills")  or (latest_analysis or {}).get("matched_skills") or [],
                "missing_skills":   (user_doc or {}).get("missing_skills")   or (latest_analysis or {}).get("missing_skills") or [],
                "skill_status":     (user_doc or {}).get("skill_status")     or {},
            },
        }
    except Exception as e:
        logger.error("manager/resume error for %s: %s", user_id, e)
        return {"success": False, "data": None, "message": "Failed to load resume"}


@router.get("/employees/{user_id}/resume/{resume_id}/download")
async def download_employee_resume(
    user_id: str,
    resume_id: str,
    _: dict = Depends(require_manager),
):
    """Manager: download a specific employee resume file."""
    if not user_id or len(user_id) != 24 or not resume_id or len(resume_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid user or resume ID")
    db = get_db()
    try:
        doc = await db["resumes"].find_one(
            {"_id": ObjectId(resume_id), "user_id": user_id},
            {"file_path": 1, "original_filename": 1, "mime_type": 1},
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID format")
    if not doc:
        raise HTTPException(status_code=404, detail="Resume not found")
    file_path = doc.get("file_path")
    if not file_path or not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not available on server")
    return FileResponse(
        path=file_path,
        filename=doc.get("original_filename", "resume.pdf"),
        media_type=doc.get("mime_type", "application/octet-stream"),
    )


# ── Phase 2: Learning Tracking ────────────────────────────────────

@router.get("/employees/{user_id}/learning")
async def get_employee_learning(user_id: str, _: dict = Depends(require_manager)):
    """Manager: get learning assignment overview for an employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await LearningService.get_learning_overview(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("manager/employee learning error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Failed to load learning data"}


@router.get("/learning/org-metrics")
async def get_learning_org_metrics(_: dict = Depends(require_manager)):
    """Manager: org-wide learning engagement metrics."""
    try:
        data = await LearningService.get_org_learning_metrics()
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("manager/learning org-metrics error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to load learning metrics"}


# ── Phase 1: Manager Course Assignment ────────────────────────────

class ManagerCourseAssign(BaseModel):
    title: str
    description: str = ""
    category: str = "course"
    deadline: Optional[datetime] = None
    mode: str = "specific"
    department: Optional[str] = None
    skill_tags: Optional[List[str]] = []
    user_ids: Optional[List[str]] = []


@router.post("/assign-learning")
async def manager_assign_learning(
    body: ManagerCourseAssign,
    current_admin: dict = Depends(require_manager),
):
    """Manager: assign a course/learning track to employees."""
    try:
        assigned_by = str(current_admin.get("_id", ""))
        user_ids = await LearningService.resolve_target_users(
            mode=body.mode,
            department=body.department,
            skill_tags=body.skill_tags,
            user_ids=body.user_ids,
        )
        if not user_ids:
            return {"success": False, "message": "No target users found"}
        result = await LearningService.assign_courses(
            assigned_by=assigned_by,
            user_ids=user_ids,
            title=body.title,
            description=body.description,
            category=body.category,
            deadline=body.deadline,
            assignment_mode=body.mode,
            skill_tags=body.skill_tags,
        )
        return {"success": True, "data": result}
    except Exception as e:
        logger.error("manager/assign-learning error: %s", e)
        return {"success": False, "message": "Failed to assign learning"}


# ── Phase 3: Deployment Readiness Gates ──────────────────────────

@router.get("/employees/{user_id}/deployment-readiness")
async def get_employee_deployment_readiness(
    user_id: str,
    threshold: float = Query(61.0, ge=0.0, le=100.0),
    _: dict = Depends(require_manager),
):
    """Manager: evaluate deployment readiness gates for a specific employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await ReadinessEngine.evaluate_deployment_readiness(user_id, threshold)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("manager/deployment-readiness error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Failed to evaluate readiness gates"}


# ── Phase 8: Manager Intervention System ─────────────────────────

class InterventionRequest(BaseModel):
    user_id: str
    note: str
    action_type: str = "note"    # note | assign_learning | flag_risk | send_reminder


@router.post("/interventions")
async def create_manager_intervention(
    body: InterventionRequest,
    current_admin: dict = Depends(require_manager),
):
    """Manager: log an intervention note or action for an employee."""
    if not body.user_id or len(body.user_id) != 24:
        return {"success": False, "message": "Invalid user ID"}
    try:
        db = get_db()
        doc = {
            "user_id": body.user_id,
            "created_by": str(current_admin.get("_id", "")),
            "action_type": body.action_type,
            "note": body.note.strip(),
            "created_at": datetime.utcnow(),
        }
        result = await db.interventions.insert_one(doc)

        # Optionally send a notification to the employee
        if body.action_type == "send_reminder":
            await NotificationOrchestrator.send(
                user_id=body.user_id,
                notification_type="intervention_reminder",
                title="Manager Check-In",
                message=body.note.strip() or "Your manager has requested a check-in on your progress.",
                category="general",
                priority="medium",
                dedup_key=f"intervention:{body.user_id}:{str(result.inserted_id)}",
            )

        return {"success": True, "intervention_id": str(result.inserted_id)}
    except Exception as e:
        logger.error("manager/interventions error: %s", e)
        return {"success": False, "message": "Failed to save intervention"}


@router.get("/intervention-alerts")
async def get_intervention_alerts(_: dict = Depends(require_manager)):
    """
    Manager: employees flagged for intervention based on risk signals
    (repeated exam failures, learning inactivity, low readiness, missing resume).
    """
    try:
        db = get_db()
        now = datetime.utcnow()
        employees = await db.users.find(
            {"role": "candidate", "is_active": True}
        ).to_list(200)
        if not employees:
            return {"success": True, "data": []}

        user_ids = [str(e["_id"]) for e in employees]
        import asyncio
        readiness_docs, exam_asgns_raw, resume_ids, overdue_courses = await asyncio.gather(
            db.readiness_history.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.exam_assignments.find(
                {"user_id": {"$in": user_ids}, "status": "completed"}
            ).sort("submitted_at", -1).to_list(2000),
            db.resumes.distinct("user_id"),
            db.course_assignments.find(
                {"user_id": {"$in": user_ids}, "status": "overdue"}
            ).to_list(500),
        )

        readiness_map = {r["user_id"]: r for r in readiness_docs}
        from collections import defaultdict
        exam_map: dict = defaultdict(list)
        for ea in exam_asgns_raw:
            exam_map[ea["user_id"]].append(ea)
        overdue_map: dict = defaultdict(int)
        for oc in overdue_courses:
            overdue_map[oc["user_id"]] += 1
        resume_set = set(resume_ids)

        alerts: List[dict] = []
        for emp in employees:
            uid = str(emp["_id"])
            name = emp.get("full_name") or emp.get("email") or "Unknown"
            flags: List[str] = []
            severity = "low"

            rh = readiness_map.get(uid)
            score = float(rh.get("current_score") or 0) if rh else 0
            if score < 40:
                flags.append(f"Low readiness score ({round(score)}%)")
                severity = "high"
            elif score < 55:
                flags.append(f"Below deployment threshold ({round(score)}%)")
                severity = "medium" if severity != "high" else severity

            if uid not in resume_set:
                flags.append("Resume not uploaded")
                severity = "medium" if severity == "low" else severity

            user_exams = exam_map.get(uid, [])
            recent_3 = user_exams[:3]
            failing = [e for e in recent_3 if (e.get("score") or 100) < 50]
            if len(failing) >= 2:
                flags.append(f"Failed {len(failing)} recent exams")
                severity = "high"

            overdue_ct = overdue_map.get(uid, 0)
            if overdue_ct > 0:
                flags.append(f"{overdue_ct} overdue learning assignment(s)")
                severity = "medium" if severity == "low" else severity

            ll = emp.get("last_login")
            if ll and isinstance(ll, datetime):
                days_inactive = (now - ll).days
                if days_inactive > 30:
                    flags.append(f"Inactive for {days_inactive} days")
                    severity = "high" if days_inactive > 45 else "medium"

            if flags:
                alerts.append({
                    "user_id": uid,
                    "full_name": name,
                    "email": emp.get("email", ""),
                    "readiness_score": score,
                    "severity": severity,
                    "flags": flags,
                    "flag_count": len(flags),
                })

        severity_order = {"high": 0, "medium": 1, "low": 2}
        alerts.sort(key=lambda a: (severity_order.get(a["severity"], 2), -a["flag_count"]))
        return {"success": True, "data": alerts[:50]}
    except Exception as e:
        logger.error("manager/intervention-alerts error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load intervention alerts"}


# ── Phase 5: Learning Recommendations (manager view) ─────────────

@router.get("/employees/{user_id}/recommendations")
async def get_employee_recommendations(user_id: str, _: dict = Depends(require_manager)):
    """Manager: AI-powered learning recommendations for an employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await LearningService.get_recommendations(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("manager/recommendations error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Failed to generate recommendations"}


# ── Phase 1: Organization Learning Paths (manager view) ──────────

@router.get("/learning-paths")
async def list_learning_paths(_: dict = Depends(require_manager)):
    """Manager: list all active organization learning paths."""
    try:
        data = await LearningPathService.list_learning_paths(active_only=True)
        return {"success": True, "data": data, "total": len(data)}
    except Exception as e:
        logger.error("manager/learning-paths error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load learning paths"}


class ManagerPathAssign(BaseModel):
    user_ids: Optional[List[str]] = []
    mode: str = "specific"
    department: Optional[str] = None
    deadline: Optional[datetime] = None


@router.post("/learning-paths/{path_id}/assign")
async def manager_assign_path(
    path_id: str,
    body: ManagerPathAssign,
    current_admin: dict = Depends(require_manager),
):
    """Manager: assign a learning path to employees."""
    if not path_id or len(path_id) != 24:
        return {"success": False, "message": "Invalid path ID"}
    try:
        if body.mode == "all":
            user_ids = await LearningService.resolve_target_users(mode="all")
        elif body.mode == "department" and body.department:
            user_ids = await LearningService.resolve_target_users(
                mode="department", department=body.department
            )
        else:
            user_ids = body.user_ids or []
        if not user_ids:
            return {"success": False, "message": "No target users resolved"}
        result = await LearningPathService.assign_learning_path(
            path_id=path_id,
            assigned_by=str(current_admin.get("_id", "")),
            user_ids=user_ids,
            deadline=body.deadline,
        )
        return {"success": True, "data": result}
    except Exception as e:
        logger.error("manager/learning-paths/%s/assign error: %s", path_id, e)
        return {"success": False, "message": "Failed to assign learning path"}


@router.get("/employees/{user_id}/assignments")
async def get_employee_course_assignments(user_id: str, _: dict = Depends(require_manager)):
    """Manager: get all course assignments for an employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": [], "message": "Invalid user ID"}
    try:
        data = await LearningService.get_user_assignments(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("manager/employee assignments error for %s: %s", user_id, e)
        return {"success": False, "data": [], "message": "Failed to load employee assignments"}


@router.get("/employees/{user_id}/paths")
async def get_employee_paths(user_id: str, _: dict = Depends(require_manager)):
    """Manager: get all learning path assignments for an employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": [], "message": "Invalid user ID"}
    try:
        data = await LearningPathService.get_user_path_assignments(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("manager/employee paths error for %s: %s", user_id, e)
        return {"success": False, "data": [], "message": "Failed to load employee paths"}


# ── Phase 5: Consistency Metrics (manager view) ───────────────────

@router.get("/employees/{user_id}/consistency")
async def get_employee_consistency(user_id: str, _: dict = Depends(require_manager)):
    """Manager: learning consistency metrics for an employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await ConsistencyEngine.get_consistency_metrics(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("manager/consistency error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Failed to load consistency metrics"}


# ── Certificates (manager preview) ──────────────────────────────

@router.get("/employees/{user_id}/certificates")
async def list_employee_certificates(user_id: str, _: dict = Depends(require_manager)):
    """Manager: list all certificates uploaded by an employee."""
    if not user_id or len(user_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid user ID")
    db = get_db()
    docs = await db.certificates.find({"user_id": user_id}).sort("uploaded_at", -1).to_list(50)
    result = []
    for d in docs:
        d["_id"] = str(d["_id"])
        if isinstance(d.get("uploaded_at"), datetime):
            d["uploaded_at"] = d["uploaded_at"].isoformat()
        d.pop("file_path", None)
        result.append(d)
    return {"success": True, "data": result}


# ── Per-employee interview & exam data for manager profile view ───

@router.get("/employees/{user_id}/interviews")
async def get_employee_interviews(user_id: str, _: dict = Depends(require_manager)):
    """Manager: completed interview history for a team member."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": [], "message": "Invalid user ID"}
    try:
        db = get_db()
        raw_ivs = await db.interview_sessions.find(
            {"user_id": user_id, "status": "completed"}
        ).sort("created_at", -1).to_list(20)
        interviews = []
        for iv in raw_ivs:
            s = _ser(iv)
            s.pop("transcript", None)
            s.pop("interview_state", None)
            fr = s.get("final_report") or {}
            s["score"] = s.get("overall_score") or fr.get("average_score") or fr.get("overall_score")
            interviews.append(s)
        return {"success": True, "data": interviews}
    except Exception as e:
        logger.error("manager/interviews error for %s: %s", user_id, e)
        return {"success": False, "data": [], "message": "Failed to load interviews"}


@router.get("/employees/{user_id}/exam-assignments")
async def get_employee_exam_assignments(user_id: str, _: dict = Depends(require_manager)):
    """Manager: exam assignment history for a team member."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": [], "message": "Invalid user ID"}
    try:
        db = get_db()
        now_utc = datetime.utcnow()
        raw_ea = await db.exam_assignments.find(
            {"user_id": user_id}
        ).sort("assigned_at", -1).to_list(50)
        result = []
        for ea in raw_ea:
            s = _ser(ea)
            if not s.get("exam_title"):
                try:
                    exam_doc = await db.company_exams.find_one(
                        {"_id": ObjectId(ea.get("exam_id", ""))}, {"title": 1, "topic": 1}
                    )
                    if exam_doc:
                        s["exam_title"] = exam_doc.get("title", "")
                        s["exam_topic"] = exam_doc.get("topic", "")
                except Exception:
                    pass
            raw_dl = ea.get("deadline")
            if isinstance(raw_dl, datetime) and s.get("status") == "pending" and raw_dl < now_utc:
                s["status"] = "overdue"
            result.append(s)
        return {"success": True, "data": result}
    except Exception as e:
        logger.error("manager/exam-assignments error for %s: %s", user_id, e)
        return {"success": False, "data": [], "message": "Failed to load exam assignments"}


# ── Team Skill Search ─────────────────────────────────────────────

@router.get("/skills/all")
async def get_team_skills_autocomplete(
    scope_user_ids: Optional[List[str]] = Depends(get_manager_employees),
):
    """Return top skills from team members for autocomplete (scoped to manager's team)."""
    db = get_db()
    match_filter: dict = {"role": "candidate"}
    if scope_user_ids is not None:
        oids = [ObjectId(uid) for uid in scope_user_ids if len(uid) == 24]
        match_filter["_id"] = {"$in": oids}
    pipeline = [
        {"$match": match_filter},
        {"$project": {"combined": {"$concatArrays": [
            {"$ifNull": ["$skills", []]},
            {"$ifNull": ["$extracted_skills", []]}
        ]}}},
        {"$unwind": "$combined"},
        {"$group": {"_id": "$combined", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 200},
    ]
    results = [{"skill": d["_id"], "count": d["count"]} async for d in db.users.aggregate(pipeline)]
    return {"skills": results}


@router.get("/skills/search")
async def search_team_by_skills(
    skills: str = Query(..., description="Comma-separated skill names"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    mode: str = Query("all", description="'all' = must have every skill, 'any' = must have at least one"),
    scope_user_ids: Optional[List[str]] = Depends(get_manager_employees),
):
    """Search team members by one or more skills (scoped to manager's team)."""
    skill_list = [s.strip() for s in skills.split(",") if s.strip()]
    if not skill_list:
        raise HTTPException(status_code=400, detail="At least one skill is required")

    db = get_db()

    def _skill_cond(s: str) -> dict:
        pattern = f"^{re.escape(s)}$"
        return {"$or": [
            {"skills": {"$regex": pattern, "$options": "i"}},
            {"extracted_skills": {"$regex": pattern, "$options": "i"}},
        ]}

    operator = "$and" if mode == "all" else "$or"
    query: dict = {"role": "candidate", operator: [_skill_cond(s) for s in skill_list]}
    if scope_user_ids is not None:
        oids = [ObjectId(uid) for uid in scope_user_ids if len(uid) == 24]
        query["_id"] = {"$in": oids}

    total = await db.users.count_documents(query)
    users = await db.users.find(query).sort("full_name", 1).skip((page - 1) * limit).limit(limit).to_list(limit)

    result = []
    for u in users:
        user_skills_lower = [x.lower() for x in (u.get("skills", []) + u.get("extracted_skills", []))]
        matched = [s for s in skill_list if s.lower() in user_skills_lower]
        resume_scores = u.get("resume_scores", [])
        result.append({
            "_id": str(u["_id"]),
            "full_name": u.get("full_name", ""),
            "email": u.get("email", ""),
            "skills": u.get("skills", []),
            "extracted_skills": u.get("extracted_skills", []),
            "matched_skills": matched,
            "match_count": len(matched),
            "resume_score": resume_scores[-1]["score"] if resume_scores else None,
            "last_login": u.get("last_login"),
        })

    if mode == "any":
        result.sort(key=lambda x: x["match_count"], reverse=True)

    return {"users": result, "total": total, "page": page, "pages": (total + limit - 1) // limit}


@router.get("/certificates/{cert_id}/preview")
async def preview_certificate(cert_id: str, _: dict = Depends(require_manager)):
    """Manager: serve a certificate file inline for in-browser preview (no download)."""
    if not cert_id or len(cert_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid certificate ID")
    db = get_db()
    try:
        doc = await db.certificates.find_one(
            {"_id": ObjectId(cert_id)},
            {"file_path": 1, "original_filename": 1, "mime_type": 1},
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    if not doc:
        raise HTTPException(status_code=404, detail="Certificate not found")
    fp = doc.get("file_path")
    if not fp or not os.path.exists(fp):
        raise HTTPException(status_code=404, detail="File not available on server")
    fname = doc.get("original_filename", "certificate")
    mime = doc.get("mime_type", "application/octet-stream")
    return FileResponse(
        path=fp,
        media_type=mime,
        headers={"Content-Disposition": f'inline; filename="{fname}"'},
    )
