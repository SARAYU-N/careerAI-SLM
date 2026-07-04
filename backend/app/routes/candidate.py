from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from app.services.candidate_service import CandidateService
from app.services.skill_engine import SkillEngine
from app.services.readiness_engine import ReadinessEngine
from app.services.storage_service import StorageService
from app.services.learning_service import LearningService, LearningPathService, RoadmapService, ConsistencyEngine
from app.routes.auth import get_current_user
from app.core.database import get_db
from pydantic import BaseModel
from typing import List, Optional
from bson import ObjectId
from datetime import datetime
import os
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/candidate", tags=["candidate"])


# ==================== SKILLS CRUD ====================

class SkillItem(BaseModel):
    name: str


@router.get("/skills")
async def get_skills(current_user: dict = Depends(get_current_user)):
    """Get all skills for the current user."""
    db = get_db()
    user = await db["users"].find_one({"_id": current_user["_id"]})
    return {"skills": user.get("skills", [])}


@router.post("/skills")
async def add_skill(skill: SkillItem, current_user: dict = Depends(get_current_user)):
    """Add a skill to the current user's profile."""
    skill_name = skill.name.strip()
    if not skill_name:
        raise HTTPException(status_code=400, detail="Skill name cannot be empty")

    db = get_db()
    user = await db["users"].find_one({"_id": current_user["_id"]})
    existing_skills = user.get("skills", [])

    if skill_name in existing_skills:
        raise HTTPException(status_code=400, detail="Skill already exists")

    updated_skills = existing_skills + [skill_name]
    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"skills": updated_skills, "updated_at": datetime.utcnow()}}
    )
    return {"skills": updated_skills, "message": f"Skill '{skill_name}' added"}


@router.delete("/skills/{skill_name}")
async def delete_skill(skill_name: str, current_user: dict = Depends(get_current_user)):
    """Remove a skill from the current user's profile."""
    db = get_db()
    user = await db["users"].find_one({"_id": current_user["_id"]})
    existing_skills = user.get("skills", [])

    if skill_name not in existing_skills:
        raise HTTPException(status_code=404, detail="Skill not found")

    updated_skills = [s for s in existing_skills if s != skill_name]
    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"skills": updated_skills, "updated_at": datetime.utcnow()}}
    )
    return {"skills": updated_skills, "message": f"Skill '{skill_name}' removed"}


@router.put("/skills")
async def update_skills(skills: List[str], current_user: dict = Depends(get_current_user)):
    """Replace all skills for the current user."""
    cleaned = [s.strip() for s in skills if s.strip()]
    db = get_db()
    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"skills": cleaned, "updated_at": datetime.utcnow()}}
    )
    return {"skills": cleaned, "message": "Skills updated"}


# ==================== PROFILE ====================

class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    job_title: Optional[str] = None
    location: Optional[str] = None
    bio: Optional[str] = None


@router.get("/profile")
async def get_profile(current_user: dict = Depends(get_current_user)):
    """Get the full profile for the current user."""
    db = get_db()
    user = await db["users"].find_one({"_id": current_user["_id"]})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user["_id"] = str(user["_id"])
    user.pop("password", None)
    return user


@router.patch("/profile")
async def update_profile(updates: ProfileUpdate, current_user: dict = Depends(get_current_user)):
    """Update profile fields (name, title, location, bio)."""
    db = get_db()
    update_data = {k: v for k, v in updates.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": update_data}
    )
    return {"message": "Profile updated"}


# ==================== DASHBOARD & XP ====================

@router.get("/dashboard")
async def get_dashboard(current_user: dict = Depends(get_current_user)):
    """Get all data for the candidate dashboard hub."""
    return await CandidateService.get_dashboard_data(str(current_user["_id"]))


@router.post("/reward")
async def reward_user(
    activity: str, 
    xp: int = 100, 
    current_user: dict = Depends(get_current_user)
):
    """Log an activity and reward the user with XP."""
    return await CandidateService.add_xp(str(current_user["_id"]), xp, activity)


@router.get("/copilot/chat")
async def copilot_chat(
    message: str,
    current_user: dict = Depends(get_current_user)
):
    return {
        "reply": f"Hi {current_user['full_name']}, I've analysed your recent activity. Keep building your skills and practising interviews to boost your readiness score!",
        "actions": [
            {"label": "Analyse Resume",  "link": "/resume/upload"},
            {"label": "Start Interview", "link": "/interview"},
            {"label": "Take Assessment", "link": "/assessment"},
            {"label": "Review Roadmap",  "link": "/resume/recommendations"},
        ]
    }


# ==================== ROADMAP PERSISTENCE ====================

class RoadmapStep(BaseModel):
    id: str
    title: str
    completed: bool = False
    priority: str = "Medium"


class RoadmapSave(BaseModel):
    title: str
    description: str = ""
    steps: List[RoadmapStep]


@router.get("/roadmap")
async def get_roadmap(current_user: dict = Depends(get_current_user)):
    """Get the user's persisted learning roadmap."""
    db = get_db()
    doc = await db["roadmaps"].find_one({"user_id": str(current_user["_id"])})
    if not doc:
        return {"roadmap": None}
    doc["_id"] = str(doc["_id"])
    return {"roadmap": doc}


@router.post("/roadmap")
async def save_roadmap(
    data: RoadmapSave,
    current_user: dict = Depends(get_current_user)
):
    """Save (upsert) the user's learning roadmap."""
    db = get_db()
    user_id = str(current_user["_id"])
    roadmap_doc = {
        "user_id": user_id,
        "title": data.title,
        "description": data.description,
        "steps": [s.dict() for s in data.steps],
        "updated_at": datetime.utcnow(),
    }
    await db["roadmaps"].update_one(
        {"user_id": user_id},
        {"$set": roadmap_doc, "$setOnInsert": {"created_at": datetime.utcnow()}},
        upsert=True
    )
    return {"message": "Roadmap saved", "roadmap": roadmap_doc}


@router.patch("/roadmap/progress")
async def update_roadmap_step(
    step_id: str,
    completed: bool,
    current_user: dict = Depends(get_current_user)
):
    """Toggle a single roadmap step's completion status."""
    db = get_db()
    user_id = str(current_user["_id"])
    now = datetime.utcnow()
    set_fields: dict = {
        "steps.$.completed": completed,
        "updated_at": now,
    }
    if completed:
        set_fields["steps.$.completed_at"] = now.isoformat()
    else:
        set_fields["steps.$.completed_at"] = None

    result = await db["roadmaps"].update_one(
        {"user_id": user_id, "steps.id": step_id},
        {"$set": set_fields}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Roadmap or step not found")

    # Check for 100% completion and fire milestone notification once
    if completed:
        roadmap_doc = await db["roadmaps"].find_one({"user_id": user_id})
        if roadmap_doc:
            steps = roadmap_doc.get("steps", [])
            all_done = steps and all(s.get("completed") for s in steps)
            if all_done:
                already_notified = await db["notifications"].find_one({
                    "user_id": user_id,
                    "type": "roadmap_completed",
                })
                if not already_notified:
                    await db["notifications"].insert_one({
                        "user_id": user_id,
                        "type": "roadmap_completed",
                        "category": "general",
                        "priority": "low",
                        "title": "Roadmap Complete!",
                        "message": "You have completed all steps in your learning roadmap. Your readiness score has been updated.",
                        "read": False,
                        "created_at": now,
                        "action_url": "/roadmap",
                        "dedup_key": f"roadmap_completed:{user_id}",
                        "metadata": {"roadmap_title": roadmap_doc.get("title", "")},
                    })

    return {"message": "Step updated"}


@router.delete("/roadmap")
async def delete_roadmap(current_user: dict = Depends(get_current_user)):
    """Delete the user's current roadmap (before following a new one)."""
    db = get_db()
    await db["roadmaps"].delete_one({"user_id": str(current_user["_id"])})
    return {"message": "Roadmap removed"}


# ==================== ORG INFO ====================

@router.get("/org-info")
async def get_org_info(current_user: dict = Depends(get_current_user)):
    """Return the employee's department name and manager name/email."""
    db = get_db()
    user = await db["users"].find_one({"_id": current_user["_id"]}, {"department_id": 1, "manager_id": 1, "employee_id": 1})
    if not user:
        return {"success": True, "data": {}}

    dept_name    = None
    manager_name = None
    manager_email = None

    dept_id    = user.get("department_id")
    manager_id = user.get("manager_id")

    import asyncio

    async def _get_dept():
        if not dept_id:
            return None
        try:
            oid = ObjectId(dept_id) if not isinstance(dept_id, ObjectId) else dept_id
            doc = await db["departments"].find_one({"_id": oid}, {"name": 1})
            return doc.get("name") if doc else None
        except Exception:
            return None

    async def _get_manager():
        if not manager_id:
            return None, None
        try:
            oid = ObjectId(manager_id) if not isinstance(manager_id, ObjectId) else manager_id
            doc = await db["users"].find_one({"_id": oid}, {"full_name": 1, "email": 1})
            if doc:
                return doc.get("full_name"), doc.get("email")
        except Exception:
            pass
        return None, None

    dept_name, (manager_name, manager_email) = await asyncio.gather(_get_dept(), _get_manager())

    return {
        "success": True,
        "data": {
            "department_name":  dept_name,
            "manager_name":     manager_name,
            "manager_email":    manager_email,
            "employee_id":      user.get("employee_id"),
        },
    }


# ==================== RESUME SCORE HISTORY ====================

@router.get("/resume-scores")
async def get_resume_scores(current_user: dict = Depends(get_current_user)):
    """Get the user's last 3 resume scores."""
    db = get_db()
    user = await db["users"].find_one({"_id": current_user["_id"]})
    scores = user.get("resume_scores", []) if user else []
    analysis = user.get("latest_resume_analysis") if user else None
    return {"resume_scores": scores, "latest_analysis": analysis}


# ==================== AI COPILOT ====================

@router.get("/resume")
async def get_my_resume(current_user: dict = Depends(get_current_user)):
    """Get the current user's most recent resume metadata."""
    db = get_db()
    resume = await db["resumes"].find_one(
        {"user_id": str(current_user["_id"])},
        sort=[("uploaded_at", -1)]
    )
    if not resume:
        return {"success": True, "data": None}
    resume["_id"] = str(resume["_id"])
    if isinstance(resume.get("uploaded_at"), datetime):
        resume["uploaded_at"] = resume["uploaded_at"].isoformat()
    return {"success": True, "data": resume}


@router.get("/copilot")
async def get_copilot_insights(current_user: dict = Depends(get_current_user)):
    """
    AI Career Copilot: skill evolution, recommendations, readiness level,
    missing skills, and actionable priorities — all from MongoDB.
    """
    user_id = str(current_user["_id"])
    skill_data = await SkillEngine.get_user_skill_evolution(user_id)
    readiness_data = await ReadinessEngine.get_user_readiness(user_id)

    return {
        "readiness": {
            "composite_score": readiness_data.get("composite_score"),
            "readiness_level": readiness_data.get("readiness_level"),
            "components": readiness_data.get("components", {}),
            "history": readiness_data.get("history", []),
        },
        "skill_evolution": {
            "stagnant_skills": skill_data.get("stagnant_skills", []),
            "emerging_skills": skill_data.get("emerging_skills", []),
            "learning_velocity": skill_data.get("learning_velocity"),
            "discipline_score": skill_data.get("discipline_score"),
            "engagement_score": skill_data.get("engagement_score"),
            "adaptability_score": skill_data.get("adaptability_score"),
            "growth_momentum": skill_data.get("growth_momentum"),
            "mastery_trend": skill_data.get("mastery_trend", []),
        },
        "recommendations": skill_data.get("recommendations", []),
    }


# ==================== RESUME FILE STORAGE ====================

@router.post("/resume/upload")
async def upload_resume(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Upload a resume file for persistent storage (independent of the analysis workflow)."""
    try:
        original_name = file.filename or "resume"
        content_type = file.content_type or ""
        content = await file.read()

        err = StorageService.validate_resume_file(original_name, content_type, len(content))
        if err:
            raise HTTPException(status_code=400, detail=err)

        user_id = str(current_user["_id"])
        file_info = await StorageService.save_resume_file(
            file_content=content,
            user_id=user_id,
            original_filename=original_name,
            mime_type=content_type,
        )
        metadata = StorageService.build_resume_metadata(
            user_id=user_id,
            original_filename=original_name,
            stored_filename=file_info["stored_filename"],
            file_path=file_info["file_path"],
            file_size=file_info["file_size"],
            mime_type=content_type,
            version=file_info["version"],
        )
        db = get_db()
        result = await db.resumes.insert_one(metadata)
        logger.info("[RESUME][UPLOAD][user=%s][ts=%s] file=%s size=%d",
                    user_id, metadata["uploaded_at"].isoformat(), original_name, file_info["file_size"])
        return {
            "success": True,
            "data": {
                "resume_id": str(result.inserted_id),
                "original_filename": original_name,
                "version": file_info["version"],
                "file_size": file_info["file_size"],
                "uploaded_at": metadata["uploaded_at"].isoformat(),
            },
            "message": "Resume uploaded successfully",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Resume upload error: %s", e)
        raise HTTPException(status_code=500, detail="Upload failed. Please try again.")


@router.get("/resume/history")
async def get_resume_history(current_user: dict = Depends(get_current_user)):
    """List all resume versions uploaded by the current user."""
    try:
        versions = await StorageService.list_resume_versions(str(current_user["_id"]))
        return {"success": True, "data": versions}
    except Exception as e:
        logger.error("Resume history error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load history"}


@router.get("/resume/{resume_id}/download")
async def download_my_resume(resume_id: str, current_user: dict = Depends(get_current_user)):
    """Download the current user's own resume by resume_id."""
    if not resume_id or len(resume_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid resume ID")
    user_id = str(current_user["_id"])
    file_path = await StorageService.get_resume_file_path(resume_id, user_id)
    if not file_path:
        raise HTTPException(status_code=404, detail="Resume not found or file missing from server")
    db = get_db()
    try:
        doc = await db.resumes.find_one({"_id": ObjectId(resume_id)}, {"original_filename": 1, "mime_type": 1})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid resume ID")
    return FileResponse(
        path=file_path,
        filename=doc.get("original_filename", "resume.pdf") if doc else "resume.pdf",
        media_type=doc.get("mime_type", "application/octet-stream") if doc else "application/octet-stream",
    )


# ── Phase 2: Learning Progress (candidate self-service) ───────────

@router.get("/learning/assignments")
async def get_my_learning_assignments(current_user: dict = Depends(get_current_user)):
    """Get all learning assignments for the current user."""
    try:
        user_id = str(current_user["_id"])
        data = await LearningService.get_learning_overview(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("candidate/learning/assignments error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to load learning assignments"}


class ProgressUpdate(BaseModel):
    progress: int  # 0–100


@router.patch("/learning/assignments/{assignment_id}/progress")
async def update_learning_progress(
    assignment_id: str,
    body: ProgressUpdate,
    current_user: dict = Depends(get_current_user),
):
    """Update progress on one of the current user's course assignments."""
    if not assignment_id or len(assignment_id) != 24:
        return {"success": False, "message": "Invalid assignment ID"}
    try:
        user_id = str(current_user["_id"])
        result = await LearningService.update_progress(assignment_id, user_id, body.progress)
        return result
    except Exception as e:
        logger.error("candidate/learning/progress error: %s", e)
        return {"success": False, "message": "Failed to update progress"}


# ── Phase 5: AI Recommendations (candidate self-view) ────────────

@router.get("/learning/recommendations")
async def get_my_recommendations(current_user: dict = Depends(get_current_user)):
    """AI-powered learning recommendations for the current user."""
    try:
        user_id = str(current_user["_id"])
        data = await LearningService.get_recommendations(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("candidate/learning/recommendations error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to generate recommendations"}


# ── Phase 3: Deployment Readiness Gate (candidate self-view) ─────

@router.get("/deployment-readiness")
async def get_my_deployment_readiness(current_user: dict = Depends(get_current_user)):
    """Current user's deployment readiness gate evaluation."""
    try:
        user_id = str(current_user["_id"])
        data = await ReadinessEngine.evaluate_deployment_readiness(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("candidate/deployment-readiness error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to evaluate deployment readiness"}


# ── Phase 1: Org Learning Paths (candidate self-view) ────────────

@router.get("/learning/paths")
async def get_my_path_assignments(current_user: dict = Depends(get_current_user)):
    """Current user's organization learning path assignments."""
    try:
        user_id = str(current_user["_id"])
        data = await LearningPathService.get_user_path_assignments(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("candidate/learning/paths error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load path assignments"}


class PathItemComplete(BaseModel):
    item_key: str  # course title (lowercase) to mark as done


@router.patch("/learning/paths/{path_assignment_id}/complete-item")
async def complete_path_item(
    path_assignment_id: str,
    body: PathItemComplete,
    current_user: dict = Depends(get_current_user),
):
    """Mark an individual course/item in an org learning path as completed."""
    if not path_assignment_id or len(path_assignment_id) != 24:
        return {"success": False, "message": "Invalid assignment ID"}
    try:
        user_id = str(current_user["_id"])
        result = await LearningPathService.complete_path_item(
            path_assignment_id, user_id, body.item_key
        )
        return result
    except Exception as e:
        logger.error("candidate/learning/paths complete-item error: %s", e)
        return {"success": False, "message": "Failed to update path item"}


# ── Phase 2: Personal Roadmaps (candidate self-service) ──────────

class RoadmapCreate(BaseModel):
    title: str
    goal: str = ""
    milestones: Optional[List[str]] = []
    learning_targets: Optional[List[str]] = []


@router.get("/learning/roadmaps")
async def get_my_roadmaps(current_user: dict = Depends(get_current_user)):
    """Current user's personal career roadmaps."""
    try:
        user_id = str(current_user["_id"])
        data = await RoadmapService.get_user_roadmaps(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("candidate/learning/roadmaps GET error: %s", e)
        return {"success": False, "data": [], "message": "Failed to load roadmaps"}


@router.post("/learning/roadmaps")
async def create_roadmap(body: RoadmapCreate, current_user: dict = Depends(get_current_user)):
    """Create a personal career roadmap."""
    if not body.title.strip():
        return {"success": False, "message": "Title is required"}
    try:
        user_id = str(current_user["_id"])
        result = await RoadmapService.create_roadmap(
            user_id=user_id,
            title=body.title,
            goal=body.goal,
            milestones=body.milestones,
            learning_targets=body.learning_targets,
        )
        return {"success": True, "data": result}
    except Exception as e:
        logger.error("candidate/learning/roadmaps POST error: %s", e)
        return {"success": False, "message": "Failed to create roadmap"}


class MilestoneComplete(BaseModel):
    milestone_index: int


@router.patch("/learning/roadmaps/{roadmap_id}/milestones/complete")
async def complete_roadmap_milestone(
    roadmap_id: str,
    body: MilestoneComplete,
    current_user: dict = Depends(get_current_user),
):
    """Mark a milestone in a personal roadmap as completed."""
    if not roadmap_id or len(roadmap_id) != 24:
        return {"success": False, "message": "Invalid roadmap ID"}
    try:
        user_id = str(current_user["_id"])
        result = await RoadmapService.complete_milestone(roadmap_id, user_id, body.milestone_index)
        return result
    except Exception as e:
        logger.error("candidate/learning/roadmaps milestone error: %s", e)
        return {"success": False, "message": "Failed to complete milestone"}


@router.delete("/learning/roadmaps/{roadmap_id}")
async def delete_roadmap(roadmap_id: str, current_user: dict = Depends(get_current_user)):
    """Soft-delete a personal roadmap."""
    if not roadmap_id or len(roadmap_id) != 24:
        return {"success": False, "message": "Invalid roadmap ID"}
    try:
        user_id = str(current_user["_id"])
        ok = await RoadmapService.delete_roadmap(roadmap_id, user_id)
        return {"success": ok}
    except Exception as e:
        logger.error("candidate/learning/roadmaps DELETE error: %s", e)
        return {"success": False, "message": "Failed to delete roadmap"}


# ── Phase 5: Consistency Metrics (candidate self-view) ───────────

@router.get("/learning/consistency")
async def get_my_consistency(current_user: dict = Depends(get_current_user)):
    """Current user's learning consistency metrics: streak, velocity, engagement score."""
    try:
        user_id = str(current_user["_id"])
        data = await ConsistencyEngine.get_consistency_metrics(user_id)
        return {"success": True, "data": data}
    except Exception as e:
        logger.error("candidate/learning/consistency error: %s", e)
        return {"success": False, "data": {}, "message": "Failed to load consistency metrics"}


# ── Certificates ─────────────────────────────────────────────────

CERT_UPLOAD_FOLDER = "uploads/certificates"
os.makedirs(CERT_UPLOAD_FOLDER, exist_ok=True)

CERT_ALLOWED_EXTENSIONS = {".pdf", ".docx", ".jpg", ".jpeg", ".png"}
CERT_MAX_SIZE = 2 * 1024 * 1024  # 2 MB
CERT_MAX_PER_USER = 5


@router.post("/certificates")
async def upload_certificate(
    file: UploadFile = File(None),
    title: str = Form(...),
    issued_by: str = Form(""),
    issue_date: str = Form(""),
    certificate_url: str = Form(""),
    current_user: dict = Depends(get_current_user),
):
    """Add a certificate via URL link and/or file upload (max 2MB, max 5 per user)."""
    import re
    user_id = str(current_user["_id"])
    db = get_db()

    has_file = file is not None and file.filename
    has_url = certificate_url.strip() != ""

    if not has_file and not has_url:
        raise HTTPException(status_code=400, detail="Provide a certificate URL or upload a file")

    count = await db.certificates.count_documents({"user_id": user_id})
    if count >= CERT_MAX_PER_USER:
        raise HTTPException(status_code=400, detail=f"Maximum {CERT_MAX_PER_USER} certificates allowed. Delete an old one first.")

    file_path = None
    original_filename = None
    mime_type = None

    if has_file:
        ext = os.path.splitext(file.filename or "")[1].lower()
        if ext not in CERT_ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail=f"File type not allowed. Use: {', '.join(CERT_ALLOWED_EXTENSIONS)}")
        content = await file.read()
        if len(content) > CERT_MAX_SIZE:
            raise HTTPException(status_code=400, detail="File too large (max 2 MB)")
        safe_name = re.sub(r"[^\w.\-]", "_", file.filename or "certificate")
        ts = datetime.utcnow().strftime("%Y%m%d%H%M%S")
        stored_name = f"{user_id}_{ts}_{safe_name}"
        file_path = os.path.join(CERT_UPLOAD_FOLDER, stored_name)
        with open(file_path, "wb") as f:
            f.write(content)
        original_filename = file.filename
        mime_type = file.content_type or "application/octet-stream"

    doc = {
        "user_id": user_id,
        "title": title.strip(),
        "issued_by": issued_by.strip(),
        "issue_date": issue_date.strip(),
        "certificate_url": certificate_url.strip(),
        "original_filename": original_filename,
        "file_path": file_path,
        "mime_type": mime_type,
        "uploaded_at": datetime.utcnow(),
    }
    result = await db.certificates.insert_one(doc)
    return {"success": True, "data": {"id": str(result.inserted_id), "title": title}}


@router.get("/certificates")
async def list_my_certificates(current_user: dict = Depends(get_current_user)):
    """List all certificates the current user has uploaded."""
    user_id = str(current_user["_id"])
    db = get_db()
    docs = await db.certificates.find({"user_id": user_id}).sort("uploaded_at", -1).to_list(50)
    result = []
    for d in docs:
        d["_id"] = str(d["_id"])
        if isinstance(d.get("uploaded_at"), datetime):
            d["uploaded_at"] = d["uploaded_at"].isoformat()
        d.pop("file_path", None)  # don't expose disk path to client
        result.append(d)
    return {"success": True, "data": result}


@router.delete("/certificates/{cert_id}")
async def delete_certificate(cert_id: str, current_user: dict = Depends(get_current_user)):
    """Delete one of the current user's certificates."""
    if not cert_id or len(cert_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid certificate ID")
    user_id = str(current_user["_id"])
    db = get_db()
    try:
        doc = await db.certificates.find_one({"_id": ObjectId(cert_id), "user_id": user_id}, {"file_path": 1})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    if not doc:
        raise HTTPException(status_code=404, detail="Certificate not found")
    fp = doc.get("file_path")
    if fp and os.path.exists(fp):
        try:
            os.remove(fp)
        except Exception:
            pass
    await db.certificates.delete_one({"_id": ObjectId(cert_id)})
    return {"success": True}


# ── Certification Requests (admin-initiated) ─────────────────────

@router.get("/certification-requests")
async def list_my_certification_requests(current_user: dict = Depends(get_current_user)):
    """List active certification requests targeting the current user's department."""
    user_id = str(current_user["_id"])
    user_dept = current_user.get("department_id")
    db = get_db()

    match_conditions = [
        {"target_departments": {"$size": 0}},
        {"target_departments": {"$exists": False}},
    ]
    if user_dept:
        match_conditions.append({"target_departments": user_dept})

    requests = await db.certification_requests.find({
        "is_active": True,
        "$or": match_conditions,
    }).sort("created_at", -1).to_list(100)

    result = []
    for r in requests:
        rid = str(r["_id"])
        cert = await db.certificates.find_one(
            {"request_id": rid, "user_id": user_id},
            {"_id": 1, "title": 1, "uploaded_at": 1, "original_filename": 1}
        )
        result.append({
            "id": rid,
            "course_name": r.get("course_name", ""),
            "platform": r.get("platform", ""),
            "description": r.get("description", ""),
            "deadline": r["deadline"].isoformat() if isinstance(r.get("deadline"), datetime) else r.get("deadline"),
            "created_at": r["created_at"].isoformat() if isinstance(r.get("created_at"), datetime) else None,
            "status": "submitted" if cert else "pending",
            "submitted_cert_id": str(cert["_id"]) if cert else None,
            "submitted_at": cert["uploaded_at"].isoformat() if cert and isinstance(cert.get("uploaded_at"), datetime) else None,
            "submitted_filename": cert.get("original_filename") if cert else None,
        })

    return {"success": True, "data": result}


@router.post("/certification-requests/{request_id}/submit")
async def submit_certification_request(
    request_id: str,
    file: UploadFile = File(...),
    title: str = Form(""),
    current_user: dict = Depends(get_current_user),
):
    """Upload a certificate for an admin-initiated certification request."""
    import re
    if not request_id or len(request_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid request ID")

    db = get_db()
    try:
        req = await db.certification_requests.find_one({"_id": ObjectId(request_id), "is_active": True})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    if not req:
        raise HTTPException(status_code=404, detail="Certification request not found")

    user_id = str(current_user["_id"])
    user_dept = current_user.get("department_id")
    td = req.get("target_departments", [])
    if td and (not user_dept or user_dept not in td):
        raise HTTPException(status_code=403, detail="This certification request is not assigned to your department")

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in CERT_ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type not allowed. Use: {', '.join(CERT_ALLOWED_EXTENSIONS)}")
    content = await file.read()
    if len(content) > CERT_MAX_SIZE:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")

    existing = await db.certificates.find_one({"request_id": request_id, "user_id": user_id})
    if existing:
        old_fp = existing.get("file_path")
        if old_fp and os.path.exists(old_fp):
            try:
                os.remove(old_fp)
            except Exception:
                pass
        await db.certificates.delete_one({"_id": existing["_id"]})

    safe_name = re.sub(r"[^\w.\-]", "_", file.filename or "certificate")
    ts = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    stored_name = f"{user_id}_{ts}_{safe_name}"
    file_path = os.path.join(CERT_UPLOAD_FOLDER, stored_name)
    with open(file_path, "wb") as f:
        f.write(content)

    cert_title = title.strip() or req.get("course_name", "Certificate")
    doc = {
        "user_id": user_id,
        "title": cert_title,
        "issued_by": req.get("platform", ""),
        "issue_date": "",
        "original_filename": file.filename,
        "file_path": file_path,
        "mime_type": file.content_type or "application/octet-stream",
        "uploaded_at": datetime.utcnow(),
        "request_id": request_id,
    }
    result = await db.certificates.insert_one(doc)
    return {"success": True, "data": {"id": str(result.inserted_id), "title": cert_title}}
