from fastapi import APIRouter, Depends, Query
from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel
from bson import ObjectId
import logging

from app.routes.auth import require_admin, get_current_user
from app.services.learning_service import LearningService, LearningPathService, RoadmapService, ConsistencyEngine
from app.services.readiness_engine import ReadinessEngine
from app.services.analytics_service import AnalyticsService
from app.core.database import get_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/admin-learning", tags=["admin-learning"])


# ── Pydantic models ──────────────────────────────────────────────

class CourseAssignRequest(BaseModel):
    title: str
    description: str = ""
    category: str = "course"           # course | certification | upskilling | learning_path
    deadline: Optional[datetime] = None
    # Targeting
    mode: str = "specific"             # all | department | skill_gap | specific
    department: Optional[str] = None
    skill_tags: Optional[List[str]] = []
    user_ids: Optional[List[str]] = []


class InterventionNoteRequest(BaseModel):
    user_id: str
    note: str
    action_type: str = "note"          # note | assign_learning | flag_risk


# ── Phase 1: Course Assignment ───────────────────────────────────

@router.post("/assign")
async def assign_course(
    body: CourseAssignRequest,
    current_admin: dict = Depends(require_admin),
):
    """Batch-assign a course/learning track by mode (all/department/skill_gap/specific)."""
    try:
        assigned_by = str(current_admin.get("_id", ""))
        # Resolve target user IDs from mode
        user_ids = await LearningService.resolve_target_users(
            mode=body.mode,
            department=body.department,
            skill_tags=body.skill_tags,
            user_ids=body.user_ids,
        )
        if not user_ids:
            return {"success": False, "message": "No target users found for this assignment mode"}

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
        logger.error("admin-learning/assign error: %s", e)
        return {"success": False, "message": "Failed to assign course"}


@router.get("/assignments")
async def list_all_assignments(
    user_id: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    _: dict = Depends(require_admin),
):
    """Admin: list all course assignments with optional user/status filter."""
    try:
        data = await LearningService.get_all_assignments_admin(
            user_id_filter=user_id,
            status_filter=status,
            limit=limit,
        )
        return {"success": True, "data": data, "total": len(data)}
    except Exception as e:
        logger.error("admin-learning/assignments error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load assignments"}


@router.get("/users/{user_id}/assignments")
async def get_user_assignments(user_id: str, _: dict = Depends(require_admin)):
    """Admin: get all learning assignments for a specific user."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": [], "message": "Invalid user ID"}
    try:
        data = await LearningService.get_user_assignments(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/user assignments error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load user assignments"}


@router.get("/org-metrics")
async def get_org_learning_metrics(_: dict = Depends(require_admin)):
    """Org-wide learning engagement metrics."""
    try:
        data = await LearningService.get_org_learning_metrics()
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/org-metrics error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to load org learning metrics"}


# ── Phase 5: AI Recommendations ──────────────────────────────────

@router.get("/users/{user_id}/recommendations")
async def get_user_recommendations(user_id: str, _: dict = Depends(require_admin)):
    """AI-powered learning recommendations for a specific employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await LearningService.get_recommendations(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/recommendations error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Failed to generate recommendations"}


# ── Phase 3: Deployment Readiness Gates ──────────────────────────

@router.get("/users/{user_id}/deployment-readiness")
async def get_deployment_readiness(
    user_id: str,
    threshold: float = Query(61.0, ge=0.0, le=100.0),
    _: dict = Depends(require_admin),
):
    """Evaluate whether an employee passes all deployment readiness gates."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await ReadinessEngine.evaluate_deployment_readiness(
            user_id, readiness_threshold=threshold
        )
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/deployment-readiness error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Failed to evaluate deployment readiness"}


@router.get("/deployment-readiness/batch")
async def batch_deployment_readiness(
    threshold: float = Query(61.0, ge=0.0, le=100.0),
    _: dict = Depends(require_admin),
):
    """Batch deployment readiness evaluation for all active candidates."""
    try:
        db = get_db()
        employees = await db.users.find(
            {"role": "candidate", "is_active": True}, {"_id": 1, "full_name": 1, "email": 1}
        ).to_list(200)

        results = []
        for emp in employees:
            uid = str(emp["_id"])
            try:
                r = await ReadinessEngine.evaluate_deployment_readiness(uid, threshold)
                results.append({
                    "user_id": uid,
                    "full_name": emp.get("full_name", ""),
                    "email": emp.get("email", ""),
                    "deployment_ready": r.get("deployment_ready", False),
                    "readiness_score": r.get("readiness_score", 0),
                    "readiness_summary": r.get("readiness_summary", ""),
                    "blocked_count": len(r.get("blocked_reasons", [])),
                })
            except Exception:
                pass

        ready_count = sum(1 for r in results if r["deployment_ready"])
        return {
            "success": True,
            "data": {
                "total": len(results),
                "deployment_ready": ready_count,
                "not_ready": len(results) - ready_count,
                "ready_pct": round(ready_count / len(results) * 100) if results else 0,
                "employees": results,
            },
        }
    except Exception as e:
        logger.error("admin-learning/deployment-readiness/batch error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to run batch evaluation"}


# ── Phase 8: Manager Intervention ────────────────────────────────

@router.post("/interventions")
async def create_intervention(
    body: InterventionNoteRequest,
    current_admin: dict = Depends(require_admin),
):
    """Log a manager intervention note/action for an employee."""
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
        return {"success": True, "intervention_id": str(result.inserted_id)}
    except Exception as e:
        logger.error("admin-learning/interventions error: %s", e)
        return {"success": False, "message": "Failed to save intervention"}


@router.get("/users/{user_id}/interventions")
async def get_user_interventions(user_id: str, _: dict = Depends(require_admin)):
    """Get intervention history for a specific user."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": [], "message": "Invalid user ID"}
    try:
        db = get_db()
        docs = await db.interventions.find(
            {"user_id": user_id}
        ).sort("created_at", -1).to_list(50)
        for d in docs:
            d["_id"] = str(d["_id"])
            ts = d.get("created_at")
            if isinstance(ts, datetime):
                d["created_at"] = ts.isoformat()
        return {"success": True, "data": docs}
    except Exception as e:
        logger.error("admin-learning/interventions get error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load interventions"}


# ── Phase 4: Stagnant Learner Detection ──────────────────────────

@router.get("/stagnant-learners")
async def get_stagnant_learners(
    days: int = Query(14, ge=7, le=60),
    _: dict = Depends(require_admin),
):
    """Employees with pending assignments untouched for `days` days."""
    try:
        data = await LearningService.get_stagnant_learners(threshold_days=days)
        return {"success": True, "data": data, "total": len(data)}
    except Exception as e:
        logger.error("admin-learning/stagnant-learners error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load stagnant learners"}


@router.post("/send-overdue-reminders")
async def send_overdue_reminders(_: dict = Depends(require_admin)):
    """Send overdue learning notifications to all affected users."""
    try:
        sent = await LearningService.send_overdue_reminders()
        return {"success": True, "notifications_sent": sent}
    except Exception as e:
        logger.error("admin-learning/send-overdue-reminders error: %s", e)
        return {"success": False, "message": "Failed to send reminders"}


# ── Phase 1: Organization Learning Paths ─────────────────────────

class LearningPathRequest(BaseModel):
    title: str
    description: str = ""
    category: str = "engineering"       # engineering | domain | soft_skills | certification
    courses: Optional[List[dict]] = []  # [{title, description, skill_tags, order}]
    milestones: Optional[List[str]] = []
    skills: Optional[List[str]] = []
    target_group: str = "all"           # all | interns | bench | department
    department: Optional[str] = None
    priority: str = "medium"            # high | medium | low


class PathAssignRequest(BaseModel):
    user_ids: Optional[List[str]] = []
    mode: str = "specific"              # all | department | specific
    department: Optional[str] = None
    deadline: Optional[datetime] = None


@router.post("/learning-paths")
async def create_learning_path(
    body: LearningPathRequest,
    current_admin: dict = Depends(require_admin),
):
    """Create an organization learning path."""
    try:
        result = await LearningPathService.create_learning_path(
            created_by=str(current_admin.get("_id", "")),
            title=body.title,
            description=body.description,
            category=body.category,
            courses=body.courses,
            milestones=body.milestones,
            skills=body.skills,
            target_group=body.target_group,
            department=body.department,
            priority=body.priority,
        )
        return {"success": True, "data": result}
    except Exception as e:
        logger.error("admin-learning/learning-paths POST error: %s", e)
        return {"success": False, "message": "Failed to create learning path"}


@router.get("/learning-paths")
async def list_learning_paths(
    active_only: bool = Query(True),
    _: dict = Depends(require_admin),
):
    """List all organization learning paths."""
    try:
        data = await LearningPathService.list_learning_paths(active_only=active_only)
        return {"success": True, "data": data, "total": len(data)}
    except Exception as e:
        logger.error("admin-learning/learning-paths GET error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load learning paths"}


@router.post("/learning-paths/{path_id}/assign")
async def assign_learning_path(
    path_id: str,
    body: PathAssignRequest,
    current_admin: dict = Depends(require_admin),
):
    """Assign a learning path to employees (with smart completion mapping)."""
    if not path_id or len(path_id) != 24:
        return {"success": False, "message": "Invalid path ID"}
    try:
        # Resolve users if mode != specific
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
        logger.error("admin-learning/learning-paths/%s/assign error: %s", path_id, e)
        return {"success": False, "message": "Failed to assign learning path"}


@router.get("/learning-paths/org-metrics")
async def get_org_path_metrics(_: dict = Depends(require_admin)):
    """Org-wide learning path progress metrics."""
    try:
        data = await LearningPathService.get_org_path_metrics()
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/org-path-metrics error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to load path metrics"}


@router.get("/users/{user_id}/paths")
async def get_user_path_assignments(user_id: str, _: dict = Depends(require_admin)):
    """Admin: get all learning path assignments for a specific user."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": [], "message": "Invalid user ID"}
    try:
        data = await LearningPathService.get_user_path_assignments(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/user paths error for %s: %s", user_id, e)
        return {"success": False, "data": [], "message": "Failed to load user paths"}


@router.get("/users/{user_id}/consistency")
async def get_user_consistency(user_id: str, _: dict = Depends(require_admin)):
    """Admin: learning consistency metrics for a specific employee."""
    if not user_id or len(user_id) != 24:
        return {"success": False, "data": {}, "message": "Invalid user ID"}
    try:
        data = await ConsistencyEngine.get_consistency_metrics(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/consistency error for %s: %s", user_id, e)
        return {"success": False, "data": {}, "message": "Failed to load consistency metrics"}


# ── Phase 9/10/13: Analytics — Heatmap + Trends + Consistency ────

@router.get("/analytics/skill-heatmap")
async def get_skill_heatmap(_: dict = Depends(require_admin)):
    """Org skill coverage heatmap: healthy / weak / critical per skill."""
    try:
        data = await AnalyticsService.get_skill_heatmap()
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/skill-heatmap error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to compute skill heatmap"}


@router.get("/analytics/readiness-trends")
async def get_readiness_trends(_: dict = Depends(require_admin)):
    """Readiness trend prediction: improving / declining / high-potential employees."""
    try:
        data = await AnalyticsService.get_readiness_trends()
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/readiness-trends error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to compute readiness trends"}


@router.get("/analytics/learning-consistency")
async def get_learning_consistency(_: dict = Depends(require_admin)):
    """Org-wide learning consistency: active rates, velocity, stagnation."""
    try:
        data = await AnalyticsService.get_learning_consistency_analytics()
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("admin-learning/learning-consistency error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to load consistency analytics"}
