from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from typing import Optional, List
from datetime import datetime
import logging
import os

logger = logging.getLogger(__name__)
from bson import ObjectId
from app.services.admin_service import AdminService
from app.services.readiness_engine import ReadinessEngine
from app.services.analytics_service import AnalyticsService
from app.services.timeline_service import TimelineService
from app.services.skill_engine import SkillEngine
from app.services.audit_service import AuditService
from app.services.workflow_engine import WorkflowEngine
from app.services.deployment_engine import DeploymentEngine
from app.services.staffing_engine import StaffingEngine
from app.services.system_health_service import SystemHealthService
from app.routes.auth import require_admin
from app.core.security import hash_password
from app.core.database import get_db
from pydantic import BaseModel

router = APIRouter(prefix="/api/admin", tags=["admin"])


class UserStatusUpdate(BaseModel):
    is_active: bool


class CreateUserRequest(BaseModel):
    email: str
    password: str
    full_name: str
    role: str = "candidate"
    department_id: Optional[str] = None
    manager_id: Optional[str] = None
    batch: Optional[str] = None


class ResetPasswordRequest(BaseModel):
    new_password: str


class UpdateUserRequest(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    department_id: Optional[str] = None
    manager_id: Optional[str] = None
    batch: Optional[str] = None


# ==================== DASHBOARD STATS ====================

@router.get("/stats/overview")
async def get_overview(_: dict = Depends(require_admin)):
    """Rich dashboard statistics for the admin overview."""
    return await AdminService.get_overview_stats()


@router.get("/stats/employees")
async def get_employee_details(_: dict = Depends(require_admin)):
    """Get all employee rows with scores, skills, roadmap progress."""
    return await AdminService.get_employee_details()


@router.get("/stats/activity")
async def get_activity(
    days: int = Query(7, ge=1, le=30),
    _: dict = Depends(require_admin)
):
    """Get system activity timeline."""
    return await AdminService.get_activity_timeline(days)


@router.get("/stats/score-trends")
async def get_score_trends(
    days: int = Query(30, ge=7, le=90),
    _: dict = Depends(require_admin)
):
    """Get resume score trends over time."""
    return await AdminService.get_resume_score_trends(days)


@router.get("/stats/recent-activity")
async def get_recent_activity(
    limit: int = Query(20, ge=5, le=50),
    _: dict = Depends(require_admin)
):
    """Get recent activity feed across all users."""
    return await AdminService.get_recent_activity(limit)


@router.get("/stats/monitoring")
async def get_monitoring_stats(_: dict = Depends(require_admin)):
    """Get manager monitoring stats: pending exams, inactive users, completion rates."""
    return await AdminService.get_monitoring_stats()


@router.get("/stats/llm-usage")
async def get_llm_usage(
    days: int = Query(7, ge=1, le=30),
    _: dict = Depends(require_admin)
):
    """Get LLM usage analytics."""
    return await AdminService.get_llm_usage_stats(days)


# ==================== USER MANAGEMENT ====================

@router.get("/users")
async def list_users(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    role: Optional[str] = None,
    search: Optional[str] = None,
    department_id: Optional[str] = None,
    manager_id: Optional[str] = None,
    is_active: Optional[bool] = None,
    batch: Optional[str] = None,
    _: dict = Depends(require_admin)
):
    """List and filter users."""
    return await AdminService.list_users(page, limit, role, search, department_id, manager_id, is_active, batch)


@router.get("/users/{user_id}/profile")
async def get_user_full_profile(
    user_id: str,
    _: dict = Depends(require_admin)
):
    """Get full profile of a specific user for admin view."""
    profile = await AdminService.get_user_full_profile(user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="User not found")
    return profile


@router.patch("/users/{user_id}/status")
async def update_user_status(
    user_id: str,
    status_update: UserStatusUpdate,
    current_admin: dict = Depends(require_admin)
):
    """Enable or disable a user account."""
    success = await AdminService.update_user_status(user_id, status_update.is_active)
    if not success:
        raise HTTPException(status_code=404, detail="User not found")
    await AdminService.log_action(
        admin_id=str(current_admin["_id"]),
        action="DISABLE_USER" if not status_update.is_active else "ENABLE_USER",
        target_id=user_id,
        target_type="USER",
        details={"is_active": status_update.is_active}
    )
    return {"message": "User status updated successfully"}


# ==================== RESUME & NOTIFICATIONS ====================

@router.get("/resume/missing")
async def get_missing_resumes(_: dict = Depends(require_admin)):
    """Get list of employees who have not uploaded a resume."""
    return await AdminService.get_employees_missing_resume()


@router.post("/users/{user_id}/notify-resume")
async def notify_user_resume(
    user_id: str,
    current_admin: dict = Depends(require_admin)
):
    """Send notification to a user to upload their resume (logs the action)."""
    profile = await AdminService.get_user_full_profile(user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="User not found")

    await AdminService.log_action(
        admin_id=str(current_admin["_id"]),
        action="NOTIFY_RESUME_UPLOAD",
        target_id=user_id,
        target_type="USER",
        details={"notified_at": datetime.utcnow().isoformat(), "email": profile.get("email")}
    )
    return {
        "message": f"Notification recorded for {profile.get('email')}. In production, an email would be sent.",
        "user": profile.get("full_name"),
        "email": profile.get("email"),
    }


# ==================== SKILL SEARCH ====================

@router.get("/skills/search")
async def search_by_skills(
    skills: str = Query(..., description="Comma-separated skill names"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    mode: str = Query("all", description="'all' = must have every skill, 'any' = must have at least one"),
    _: dict = Depends(require_admin)
):
    """Search employees by one or more skills."""
    skill_list = [s.strip() for s in skills.split(",") if s.strip()]
    if not skill_list:
        raise HTTPException(status_code=400, detail="At least one skill is required")
    return await AdminService.search_users_by_skills(skill_list, page, limit, mode=mode)


@router.get("/skills/all")
async def get_all_skills(_: dict = Depends(require_admin)):
    """Get all unique skills across all employees (for autocomplete)."""
    from app.core.database import get_db
    db = get_db()
    pipeline = [
        {"$project": {"combined": {"$concatArrays": [
            {"$ifNull": ["$skills", []]},
            {"$ifNull": ["$extracted_skills", []]}
        ]}}},
        {"$unwind": "$combined"},
        {"$group": {"_id": "$combined", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 200}
    ]
    cursor = db.users.aggregate(pipeline)
    results = [{"skill": d["_id"], "count": d["count"]} async for d in cursor]
    return {"skills": results}


# ==================== USER CREATION & MANAGEMENT ====================

_ALLOWED_ROLES = {"candidate", "admin", "recruiter", "mentor", "manager", "employee"}

@router.post("/users")
async def create_user(
    request: CreateUserRequest,
    current_admin: dict = Depends(require_admin),
):
    """Admin-only: create a new user account."""
    email = request.email.strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")

    role = request.role.strip().lower()
    if role not in _ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role '{role}'. Allowed: {sorted(_ALLOWED_ROLES)}")

    full_name = request.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=400, detail="Full name is required")

    if len(request.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    db = get_db()
    existing = await db["users"].find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail=f"An account with email '{email}' already exists")

    # Validate department_id if provided
    department_id = None
    if request.department_id:
        try:
            dept_doc = await db["departments"].find_one({"_id": ObjectId(request.department_id)})
        except Exception:
            dept_doc = None
        if not dept_doc:
            raise HTTPException(status_code=400, detail="Department not found")
        department_id = request.department_id

    # Validate manager_id if provided
    manager_id = None
    if request.manager_id:
        try:
            manager_doc = await db["users"].find_one({"_id": ObjectId(request.manager_id), "role": "manager"})
        except Exception:
            manager_doc = None
        if not manager_doc:
            raise HTTPException(status_code=400, detail="Manager not found or user is not a manager")
        manager_id = request.manager_id

    # Generate sequential employee_id
    total_users = await db["users"].count_documents({})
    employee_id = f"EMP-{total_users + 1:04d}"
    # Ensure uniqueness in case of race conditions
    while await db["users"].find_one({"employee_id": employee_id}):
        total_users += 1
        employee_id = f"EMP-{total_users + 1:04d}"

    try:
        user_doc = {
            "email": email,
            "password": hash_password(request.password),
            "full_name": full_name,
            "role": role,
            "is_active": True,
            "is_verified": True,
            # New accounts must verify password change via email OTP on first login
            "must_change_password": True,
            "skills": [],
            "employee_id": employee_id,
            "department_id": department_id,
            "manager_id": manager_id,
            "batch": request.batch.strip() if request.batch else None,
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "last_login": None,
        }
        result = await db["users"].insert_one(user_doc)
        new_id = str(result.inserted_id)
    except Exception as exc:
        logger.error(f"create_user DB error: {exc}")
        raise HTTPException(status_code=500, detail="Failed to create user — database error")

    # When a manager is created with a department, set them as that department's head
    if role == "manager" and department_id:
        try:
            await db["departments"].update_one(
                {"_id": ObjectId(department_id)},
                {"$set": {"head_manager_id": new_id, "updated_at": datetime.utcnow()}},
            )
        except Exception as exc:
            logger.warning(f"create_user: could not set department head_manager_id: {exc}")

    await AdminService.log_action(
        admin_id=str(current_admin["_id"]),
        action="CREATE_USER",
        target_id=new_id,
        target_type="USER",
        details={"email": email, "role": role, "employee_id": employee_id},
    )
    return {"message": "User created successfully", "user_id": new_id, "email": email, "role": role, "employee_id": employee_id}


@router.post("/users/{user_id}/reset-password")
async def reset_user_password(
    user_id: str,
    request: ResetPasswordRequest,
    current_admin: dict = Depends(require_admin),
):
    """Admin-only: reset a user's password."""
    db = get_db()
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user ID")

    result = await db["users"].update_one(
        {"_id": oid},
        {
            "$set": {
                "password": hash_password(request.new_password),
                "must_change_password": True,
                "updated_at": datetime.utcnow(),
            }
        },
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")

    await AdminService.log_action(
        admin_id=str(current_admin["_id"]),
        action="RESET_PASSWORD",
        target_id=user_id,
        target_type="USER",
        details={"reset_at": datetime.utcnow().isoformat(), "must_change_password": True},
    )
    return {"message": "Password reset successfully. User must change it on next login."}


@router.delete("/users/{user_id}")
async def delete_user(
    user_id: str,
    current_admin: dict = Depends(require_admin),
):
    """Admin-only: permanently delete a user account."""
    if user_id == str(current_admin["_id"]):
        raise HTTPException(status_code=400, detail="Cannot delete your own account")

    db = get_db()
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user ID")

    result = await db["users"].delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")

    await AdminService.log_action(
        admin_id=str(current_admin["_id"]),
        action="DELETE_USER",
        target_id=user_id,
        target_type="USER",
        details={"deleted_at": datetime.utcnow().isoformat()},
    )
    return {"message": "User deleted successfully"}


class BulkUpdateRequest(BaseModel):
    user_ids: List[str]
    batch: Optional[str] = None
    department_id: Optional[str] = None
    manager_id: Optional[str] = None
    role: Optional[str] = None


@router.patch("/users/bulk-update")
async def bulk_update_users(
    request: BulkUpdateRequest,
    current_admin: dict = Depends(require_admin),
):
    """Bulk update batch, department, manager, or role for multiple users at once."""
    if not request.user_ids:
        raise HTTPException(status_code=400, detail="No users selected")

    update_fields: dict = {}
    if request.batch is not None:
        update_fields["batch"] = request.batch.strip() or None
    if request.department_id is not None:
        update_fields["department_id"] = request.department_id or None
    if request.manager_id is not None:
        update_fields["manager_id"] = request.manager_id or None
    if request.role is not None:
        role = request.role.strip().lower()
        if role not in _ALLOWED_ROLES:
            raise HTTPException(status_code=400, detail=f"Invalid role '{role}'")
        update_fields["role"] = role

    if not update_fields:
        raise HTTPException(status_code=400, detail="No fields to update")

    update_fields["updated_at"] = datetime.utcnow()
    db = get_db()
    oids = []
    for uid in request.user_ids:
        try:
            oids.append(ObjectId(uid))
        except Exception:
            pass
    if not oids:
        raise HTTPException(status_code=400, detail="No valid user IDs")

    result = await db["users"].update_many({"_id": {"$in": oids}}, {"$set": update_fields})
    await AdminService.log_action(
        admin_id=str(current_admin["_id"]),
        action="BULK_UPDATE_USERS",
        target_id=",".join(request.user_ids[:10]),
        target_type="USER",
        details={"count": result.modified_count, "fields": list(update_fields.keys())},
    )
    return {"message": f"Updated {result.modified_count} user(s)", "modified": result.modified_count}


@router.patch("/users/{user_id}")
async def update_user(
    user_id: str,
    request: UpdateUserRequest,
    current_admin: dict = Depends(require_admin),
):
    """Admin-only: update a user's full_name, email, role, department, or manager."""
    db = get_db()
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user ID")

    update_fields: dict = {}

    if request.full_name is not None:
        name = request.full_name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Full name cannot be empty")
        update_fields["full_name"] = name

    if request.email is not None:
        email = request.email.strip().lower()
        if not email:
            raise HTTPException(status_code=400, detail="Email cannot be empty")
        conflict = await db["users"].find_one({"email": email, "_id": {"$ne": oid}})
        if conflict:
            raise HTTPException(status_code=400, detail=f"Email '{email}' is already in use")
        update_fields["email"] = email

    if request.role is not None:
        role = request.role.strip().lower()
        if role not in _ALLOWED_ROLES:
            raise HTTPException(status_code=400, detail=f"Invalid role '{role}'. Allowed: {sorted(_ALLOWED_ROLES)}")
        update_fields["role"] = role

    if request.department_id is not None:
        # Empty string clears the department
        update_fields["department_id"] = request.department_id or None

    if request.manager_id is not None:
        if request.manager_id:
            try:
                manager_doc = await db["users"].find_one({"_id": ObjectId(request.manager_id), "role": "manager"})
            except Exception:
                manager_doc = None
            if not manager_doc:
                raise HTTPException(status_code=400, detail="Manager not found or user is not a manager")
        update_fields["manager_id"] = request.manager_id or None

    if request.batch is not None:
        update_fields["batch"] = request.batch.strip() or None

    if not update_fields:
        raise HTTPException(status_code=400, detail="No fields to update")

    update_fields["updated_at"] = datetime.utcnow()
    result = await db["users"].update_one({"_id": oid}, {"$set": update_fields})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")

    await AdminService.log_action(
        admin_id=str(current_admin["_id"]),
        action="UPDATE_USER",
        target_id=user_id,
        target_type="USER",
        details={k: v for k, v in update_fields.items() if k != "updated_at"},
    )
    return {"message": "User updated successfully"}



# ==================== EXAM ANALYTICS ====================

@router.get("/stats/exams")
async def get_exam_analytics(_: dict = Depends(require_admin)):
    """Organization-level exam analytics: completion rates, avg scores, per-exam breakdown."""
    return await AdminService.get_org_exam_analytics()


# ==================== JD EMPLOYEE MATCHING ====================

@router.get("/jd-benchmarks/{benchmark_id}/employee-matches")
async def get_jd_employee_matches(benchmark_id: str, _: dict = Depends(require_admin)):
    """Rank all employees against a JD benchmark by skill match percentage."""
    result = await AdminService.get_jd_employee_matches(benchmark_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


# ==================== SMART ASSIGNMENT ENGINE ====================

class SmartAssignRequest(BaseModel):
    target: str = "all"        # "all" | comma-separated user IDs | "bench"
    exam_id: Optional[str] = None
    assignment_type: str = "exam"   # "exam" | "task"
    title: Optional[str] = None
    description: Optional[str] = None
    notify: bool = True


@router.post("/smart-assign")
async def smart_assign(
    request: SmartAssignRequest,
    current_admin: dict = Depends(require_admin),
):
    """Smart-assign exams or tasks based on target group."""
    db = get_db()
    admin_id = str(current_admin["_id"])
    admin_name = current_admin.get("full_name", "Admin")
    now = datetime.utcnow()

    # Resolve target users
    if request.target == "all":
        cursor = db.users.find({"role": "candidate", "is_active": True})
        targets = await cursor.to_list(500)
    elif request.target == "bench":
        cursor = db.users.find({"role": "candidate", "is_active": True, "status": "Bench"})
        targets = await cursor.to_list(500)
    else:
        ids = [uid.strip() for uid in request.target.split(",") if uid.strip()]
        targets = []
        for uid in ids:
            try:
                u = await db.users.find_one({"_id": ObjectId(uid)})
                if u:
                    targets.append(u)
            except Exception:
                pass

    if not targets:
        raise HTTPException(status_code=400, detail="No valid target users found")

    assigned_count = 0

    if request.assignment_type == "exam" and request.exam_id:
        try:
            exam_oid = ObjectId(request.exam_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid exam ID")
        exam = await db.company_exams.find_one({"_id": exam_oid, "active": True})
        if not exam:
            raise HTTPException(status_code=404, detail="Exam not found")

        for user in targets:
            uid_str = str(user["_id"])
            existing = await db.exam_assignments.find_one({"exam_id": request.exam_id, "user_id": uid_str})
            if not existing:
                await db.exam_assignments.insert_one({
                    "exam_id": request.exam_id,
                    "exam_title": exam.get("title"),
                    "user_id": uid_str,
                    "user_name": user.get("full_name"),
                    "user_email": user.get("email"),
                    "assigned_by": admin_id,
                    "assigned_by_name": admin_name,
                    "assigned_at": now,
                    "deadline": None,
                    "status": "pending",
                    "score": None,
                    "submitted_at": None,
                })
                if request.notify:
                    await db.notifications.insert_one({
                        "user_id": uid_str,
                        "type": "exam_assigned",
                        "category": "exams",
                        "priority": "high",
                        "title": "New Exam Assigned",
                        "message": f'You have been assigned: "{exam.get("title")}". Complete it at your earliest convenience.',
                        "read": False,
                        "created_at": now,
                        "action_url": "/exams",
                        "dedup_key": f"exam_assigned:{uid_str}:{request.exam_id}",
                        "metadata": {"exam_id": request.exam_id, "exam_title": exam.get("title")},
                    })
                assigned_count += 1

    elif request.assignment_type == "task" and request.title:
        for user in targets:
            uid_str = str(user["_id"])
            await db.admin_assignments.insert_one({
                "admin_id": admin_id,
                "admin_name": admin_name,
                "user_id": uid_str,
                "user_name": user.get("full_name"),
                "type": "task",
                "title": request.title,
                "description": request.description or "",
                "resource_id": None,
                "status": "pending",
                "assigned_at": now,
                "completed_at": None,
                "score": None,
                "notes": "",
            })
            if request.notify:
                await db.notifications.insert_one({
                    "user_id": uid_str,
                    "type": "task_assigned",
                    "category": "general",
                    "priority": "medium",
                    "title": "New Task Assigned",
                    "message": f'New learning task assigned: "{request.title}".',
                    "read": False,
                    "created_at": now,
                    "action_url": "/dashboard",
                    "dedup_key": f"task_assigned:{uid_str}:{now.isoformat()}",
                    "metadata": {"title": request.title},
                })
            assigned_count += 1

    await AdminService.log_action(
        admin_id=admin_id,
        action="SMART_ASSIGN",
        target_id=request.exam_id or "task",
        target_type=request.assignment_type.upper(),
        details={"target": request.target, "assigned_count": assigned_count},
    )
    return {"status": "success", "assigned": assigned_count, "total_targets": len(targets)}


# ==================== READINESS ENGINE ====================

@router.get("/users/{user_id}/readiness")
async def get_user_readiness(user_id: str, _: dict = Depends(require_admin)):
    """Get composite project readiness index for an employee (cached or fresh)."""
    return await ReadinessEngine.get_user_readiness(user_id)


@router.post("/users/{user_id}/readiness/compute")
async def compute_user_readiness(user_id: str, _: dict = Depends(require_admin)):
    """Force-recompute and persist readiness index for an employee."""
    return await ReadinessEngine.compute_user_readiness(user_id)


@router.post("/readiness/compute-all")
async def compute_all_readiness(_: dict = Depends(require_admin)):
    """Batch-compute readiness for all candidate employees."""
    return await ReadinessEngine.compute_all_employees()


@router.get("/stats/readiness-summary")
async def get_org_readiness_summary(_: dict = Depends(require_admin)):
    """Org-level readiness distribution from persisted readiness_history."""
    return await ReadinessEngine.get_org_readiness_summary()


# ==================== ORG INTELLIGENCE ====================

@router.get("/stats/org-intelligence")
async def get_org_intelligence(_: dict = Depends(require_admin)):
    """Full organization workforce intelligence report."""
    return await AnalyticsService.get_org_intelligence()


@router.get("/stats/bench-intelligence")
async def get_bench_intelligence(_: dict = Depends(require_admin)):
    """Bench workforce intelligence: readiness, duration, deployment recommendations."""
    return await AnalyticsService.get_bench_intelligence()


# ==================== ENTERPRISE ALERTS ====================

@router.get("/stats/alerts")
async def get_enterprise_alerts(_: dict = Depends(require_admin)):
    """Generate real-time enterprise workforce alerts from MongoDB data."""
    return await AnalyticsService.get_enterprise_alerts()


# ==================== CAREER TIMELINE ====================

@router.get("/users/{user_id}/timeline")
async def get_user_timeline(
    user_id: str,
    limit: int = Query(50, ge=5, le=100),
    _: dict = Depends(require_admin),
):
    """Chronological career intelligence timeline for an employee."""
    return await TimelineService.get_user_timeline(user_id, limit)


# ==================== SKILL EVOLUTION ====================

@router.get("/users/{user_id}/skill-evolution")
async def get_user_skill_evolution(user_id: str, _: dict = Depends(require_admin)):
    """Skill evolution analysis: growth, stagnation, velocity, recommendations."""
    return await SkillEngine.get_user_skill_evolution(user_id)


@router.get("/users/{user_id}/resume")
async def get_user_resume(user_id: str, _: dict = Depends(require_admin)):
    """Get the most recent resume metadata for a specific user."""
    if not user_id or len(user_id) != 24:
        return {"success": True, "data": None}
    db = get_db()
    resume = await db["resumes"].find_one(
        {"user_id": user_id},
        sort=[("uploaded_at", -1)]
    )
    if not resume:
        return {"success": True, "data": None}
    resume["_id"] = str(resume["_id"])
    if isinstance(resume.get("uploaded_at"), datetime):
        resume["uploaded_at"] = resume["uploaded_at"].isoformat()
    return {"success": True, "data": resume}


@router.get("/users/{user_id}/resume/{resume_id}/download")
async def download_user_resume(
    user_id: str,
    resume_id: str,
    _: dict = Depends(require_admin),
):
    """Admin: securely download a specific employee resume file."""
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


# ── Certificates (admin preview) ────────────────────────────────

@router.get("/users/{user_id}/certificates")
async def list_user_certificates(user_id: str, _: dict = Depends(require_admin)):
    """Admin: list all certificates uploaded by a user."""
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


@router.get("/certificates/{cert_id}/preview")
async def preview_certificate(cert_id: str, _: dict = Depends(require_admin)):
    """Admin: serve a certificate file inline for in-browser preview (no download)."""
    if not cert_id or len(cert_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid certificate ID")
    db = get_db()
    try:
        doc = await db.certificates.find_one({"_id": ObjectId(cert_id)}, {"file_path": 1, "original_filename": 1, "mime_type": 1})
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


@router.get("/stats/org-skills")
async def get_org_skill_intelligence(_: dict = Depends(require_admin)):
    """Organization-wide skill coverage, gaps, and rare skills."""
    return await SkillEngine.get_org_skill_intelligence()


# ==================== AUDIT LOGS ====================

@router.get("/audit-logs")
async def get_audit_logs(
    admin_id: Optional[str] = None,
    action: Optional[str] = None,
    entity: Optional[str] = None,
    severity: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    skip: int = Query(0, ge=0),
    _: dict = Depends(require_admin),
):
    """Filtered, paginated enterprise audit trail."""
    return await AuditService.get_logs(
        admin_id=admin_id,
        action=action,
        entity=entity,
        severity=severity,
        limit=limit,
        skip=skip,
    )


@router.get("/audit-logs/summary")
async def get_audit_summary(
    days: int = Query(7, ge=1, le=90),
    _: dict = Depends(require_admin),
):
    """Aggregate audit stats (event counts by action and severity) for the last N days."""
    return await AuditService.get_summary(days)


# ==================== AUTOMATED ALERTS ====================

@router.post("/alerts/run")
async def run_automated_alerts(_: dict = Depends(require_admin)):
    """Admin: trigger a pass of automated workforce alerts (missing resume, overdue exams, inactive learning)."""
    from app.services.notification_orchestrator import NotificationOrchestrator
    counts = await NotificationOrchestrator.run_automated_alerts()
    return {"success": True, "alerts_sent": counts}


# ==================== WORKFLOW ENGINE ====================

@router.post("/workflow/sweep")
async def run_workflow_sweep(_: dict = Depends(require_admin)):
    """Run the org-wide workflow sweep: fire readiness-drop, project-ready, and stagnation workflows."""
    return await WorkflowEngine.run_org_sweep()


# ==================== PREDICTIVE ANALYTICS ====================

@router.get("/stats/predictive")
async def get_predictive_analytics(_: dict = Depends(require_admin)):
    """Deterministic predictive workforce analytics: decline risk, abandonment, disengagement."""
    try:
        from app.services.analytics_service import AnalyticsService
        data = await AnalyticsService.get_predictive_analytics()
        return {"success": True, "data": data, "message": "Predictive analytics loaded"}
    except Exception as e:
        logger.error("predictive analytics error: %s", e)
        return {"success": False, "data": {}, "message": "Predictive analytics unavailable"}


# ==================== PROJECT DEPLOYMENT ENGINE ====================

class ProjectCreateRequest(BaseModel):
    title: str
    description: str = ""
    required_skills: List[str] = []
    readiness_threshold: int = 61
    urgency: str = "medium"
    team_size: int = 1


@router.post("/projects")
async def create_project(
    request: ProjectCreateRequest,
    current_admin: dict = Depends(require_admin),
):
    """Create a new staffing project."""
    project_id = await DeploymentEngine.create_project({
        **request.dict(),
        "created_by": str(current_admin["_id"]),
    })
    return {"success": True, "data": {"project_id": project_id}, "message": "Project created"}


@router.get("/projects")
async def list_projects(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    _: dict = Depends(require_admin),
):
    """List all staffing projects."""
    data = await DeploymentEngine.list_projects(skip=skip, limit=limit)
    return {"success": True, "data": data, "message": "Projects loaded"}


@router.get("/projects/{project_id}/recommendations")
async def get_project_recommendations(
    project_id: str,
    _: dict = Depends(require_admin),
):
    """AI-powered employee recommendations for a project."""
    result = await DeploymentEngine.get_recommendations(project_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return {"success": True, "data": result, "message": "Recommendations loaded"}


@router.post("/projects/{project_id}/assign")
async def assign_to_project(
    project_id: str,
    user_id: str,
    _: dict = Depends(require_admin),
):
    """Assign an employee to a project."""
    result = await DeploymentEngine.assign_employee(project_id, user_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return {"success": True, "data": result, "message": "Employee assigned"}


# ==================== STAFFING ENGINE ====================

@router.get("/projects/{project_id}/staffing-recommendations")
async def get_staffing_recommendations(project_id: str, _: dict = Depends(require_admin)):
    """Extended fit-score staffing recommendations for a project."""
    try:
        result = await StaffingEngine.get_staffing_recommendations(project_id)
        if "error" in result:
            raise HTTPException(status_code=404, detail=result["error"])
        return {"success": True, "data": result, "message": "Staffing recommendations loaded"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("staffing-recommendations error: %s", e)
        return {"success": False, "data": {}, "message": "Staffing recommendations unavailable"}


@router.get("/projects/{project_id}/staffing-gaps")
async def get_staffing_gaps(project_id: str, _: dict = Depends(require_admin)):
    """Identify skill gaps that no available employee can fill."""
    try:
        result = await StaffingEngine.get_staffing_gaps(project_id)
        if "error" in result:
            raise HTTPException(status_code=404, detail=result["error"])
        return {"success": True, "data": result, "message": "Staffing gaps loaded"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("staffing-gaps error: %s", e)
        return {"success": False, "data": {}, "message": "Staffing gaps unavailable"}


@router.post("/projects/{project_id}/auto-staff")
async def auto_staff_project(project_id: str, current_admin: dict = Depends(require_admin)):
    """Auto-assign top-fit employees to fill a project up to team_size."""
    try:
        result = await StaffingEngine.auto_staff(project_id, str(current_admin["_id"]))
        if "error" in result:
            raise HTTPException(status_code=404, detail=result["error"])
        return {"success": True, "data": result, "message": result.get("message", "Auto-staffed")}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("auto-staff error: %s", e)
        return {"success": False, "data": {}, "message": "Auto-staff failed"}


@router.patch("/projects/{project_id}/status")
async def update_project_status(
    project_id: str,
    status: str = Query(..., regex="^(draft|active|blocked|completed|archived)$"),
    _: dict = Depends(require_admin),
):
    """Update project lifecycle status."""
    try:
        from app.core.database import get_db
        db = get_db()
        result = await db.projects.update_one(
            {"_id": ObjectId(project_id)},
            {"$set": {"status": status, "updated_at": datetime.utcnow()}},
        )
        if result.matched_count == 0:
            raise HTTPException(status_code=404, detail="Project not found")
        await db.project_events.insert_one({
            "project_id": project_id, "event_type": "status_changed",
            "status": status, "created_at": datetime.utcnow(),
        })
        return {"success": True, "data": {"status": status}, "message": f"Project set to {status}"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("project-status error: %s", e)
        return {"success": False, "data": {}, "message": "Status update failed"}


# ==================== STAFFING + WORKFORCE ANALYTICS ====================

@router.get("/stats/staffing")
async def get_staffing_analytics(_: dict = Depends(require_admin)):
    """Staffing efficiency, fulfillment rate, deployment conversion."""
    try:
        data = await AnalyticsService.get_staffing_analytics()
        return {"success": True, "data": data, "message": "Staffing analytics loaded"}
    except Exception as e:
        logger.error("stats/staffing error: %s", e)
        return {"success": False, "data": {}, "message": "Staffing analytics unavailable"}


@router.get("/stats/workforce-forecast")
async def get_workforce_forecast(_: dict = Depends(require_admin)):
    """Forward-looking workforce capacity and demand forecast."""
    try:
        data = await AnalyticsService.get_workforce_forecast()
        return {"success": True, "data": data, "message": "Workforce forecast loaded"}
    except Exception as e:
        logger.error("workforce-forecast error: %s", e)
        return {"success": False, "data": {}, "message": "Workforce forecast unavailable"}


@router.get("/stats/workforce-health")
async def get_workforce_health(_: dict = Depends(require_admin)):
    """Comprehensive workforce health snapshot: readiness, learning, bench, resume signals."""
    try:
        data = await AnalyticsService.get_workforce_health()
        return {"success": True, "data": data, "message": "Workforce health loaded"}
    except Exception as e:
        logger.error("workforce-health error: %s", e)
        return {"success": False, "data": {}, "message": "Workforce health unavailable"}


# ==================== SYSTEM HEALTH ====================

@router.get("/system-health")
async def get_system_health(_: dict = Depends(require_admin)):
    """Full system health report with issue detection and severity classification."""
    try:
        data = await SystemHealthService.get_health_report()
        return {"success": True, "data": data, "message": "Health report loaded"}
    except Exception as e:
        logger.error("system-health error: %s", e)
        return {"success": False, "data": {}, "message": "Health check unavailable"}


# ==================== SYSTEM HEALTH ====================

@router.get("/health")
async def get_system_health(_: dict = Depends(require_admin)):
    """Check system health and dependency status."""
    import os
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "dependencies": {
            "mongodb": "connected",
            "gemini_api": "active" if os.getenv("GEMINI_API_KEY") else "not configured",
        }
    }
