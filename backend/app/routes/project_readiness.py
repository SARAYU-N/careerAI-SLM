import logging
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from bson import ObjectId
from app.routes.auth import require_admin, get_current_user
from app.core.database import get_db

logger = logging.getLogger(__name__)

admin_router = APIRouter(prefix="/api/admin/project-readiness", tags=["project-readiness"])
candidate_router = APIRouter(prefix="/api/candidate/project-readiness", tags=["project-readiness"])


# ─────────────────────── Schemas ───────────────────────

class ProjectCreate(BaseModel):
    title: str
    description: str = ""
    required_skills: List[str]
    nice_to_have_skills: List[str] = []
    seniority_level: str = "mid"
    department_id: str = ""
    team_size: Optional[int] = None
    deadline: Optional[str] = None

class ProjectUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    required_skills: Optional[List[str]] = None
    nice_to_have_skills: Optional[List[str]] = None
    seniority_level: Optional[str] = None
    department_id: Optional[str] = None
    team_size: Optional[int] = None
    deadline: Optional[str] = None
    status: Optional[str] = None


def _serialize(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    if "admin_id" in doc and isinstance(doc["admin_id"], ObjectId):
        doc["admin_id"] = str(doc["admin_id"])
    return doc


def _get_candidate_skills(analysis, user_doc) -> set:
    """Build a set of lowercase skill names from best available data."""
    raw = []
    if analysis:
        raw = (
            analysis.get("matched_skills")
            or analysis.get("top_skills")
            or analysis.get("resume_skills")
            or []
        )
        missing = analysis.get("missing_skills") or []
        raw = list(set(raw) - set(missing))
    if not raw:
        raw = user_doc.get("extracted_skills") or user_doc.get("skills") or []
    return {s.lower().strip() for s in raw if s}


async def _resolve_dept_name(db, dept_id: str) -> str:
    if not dept_id:
        return ""
    try:
        dept = await db.departments.find_one({"_id": ObjectId(dept_id)}, {"name": 1})
        return dept.get("name", "") if dept else ""
    except Exception:
        return ""


# ─────────────────────── ADMIN ROUTES ───────────────────────

@admin_router.get("")
async def list_projects(
    status: Optional[str] = None,
    _: dict = Depends(require_admin),
):
    db = get_db()
    query = {}
    if status:
        query["status"] = status
    docs = await db["project_requirements"].find(query).sort("created_at", -1).to_list(200)
    results = []
    for d in docs:
        dept_name = await _resolve_dept_name(db, d.get("department_id", ""))
        d = _serialize(d)
        d["department_name"] = dept_name
        results.append(d)
    return results


@admin_router.post("", status_code=201)
async def create_project(
    payload: ProjectCreate,
    admin: dict = Depends(require_admin),
):
    if not payload.title.strip():
        raise HTTPException(status_code=400, detail="Project title is required")
    if not payload.required_skills:
        raise HTTPException(status_code=400, detail="At least one required skill is needed")

    doc = {
        "admin_id": str(admin["_id"]),
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "required_skills": [s.strip() for s in payload.required_skills if s.strip()],
        "nice_to_have_skills": [s.strip() for s in payload.nice_to_have_skills if s.strip()],
        "seniority_level": payload.seniority_level,
        "department_id": payload.department_id.strip(),
        "team_size": payload.team_size,
        "deadline": payload.deadline,
        "status": "open",
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow(),
    }
    result = await get_db()["project_requirements"].insert_one(doc)
    doc["_id"] = result.inserted_id
    db = get_db()
    dept_name = await _resolve_dept_name(db, doc.get("department_id", ""))
    serialized = _serialize(doc)
    serialized["department_name"] = dept_name
    return serialized


@admin_router.get("/{project_id}")
async def get_project(project_id: str, _: dict = Depends(require_admin)):
    try:
        oid = ObjectId(project_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid project ID")
    doc = await get_db()["project_requirements"].find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Project not found")
    return _serialize(doc)


@admin_router.patch("/{project_id}")
async def update_project(
    project_id: str,
    payload: ProjectUpdate,
    _: dict = Depends(require_admin),
):
    try:
        oid = ObjectId(project_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid project ID")

    updates = {}
    if payload.title is not None:
        updates["title"] = payload.title.strip()
    if payload.description is not None:
        updates["description"] = payload.description.strip()
    if payload.required_skills is not None:
        updates["required_skills"] = [s.strip() for s in payload.required_skills if s.strip()]
    if payload.nice_to_have_skills is not None:
        updates["nice_to_have_skills"] = [s.strip() for s in payload.nice_to_have_skills if s.strip()]
    if payload.seniority_level is not None:
        updates["seniority_level"] = payload.seniority_level
    if payload.department_id is not None:
        updates["department_id"] = payload.department_id.strip()
    if payload.team_size is not None:
        updates["team_size"] = payload.team_size
    if payload.deadline is not None:
        updates["deadline"] = payload.deadline
    if payload.status is not None:
        updates["status"] = payload.status

    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")

    updates["updated_at"] = datetime.utcnow()
    result = await get_db()["project_requirements"].update_one({"_id": oid}, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Project not found")
    doc = await get_db()["project_requirements"].find_one({"_id": oid})
    return _serialize(doc)


@admin_router.delete("/{project_id}", status_code=200)
async def delete_project(project_id: str, _: dict = Depends(require_admin)):
    try:
        oid = ObjectId(project_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid project ID")
    result = await get_db()["project_requirements"].delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"message": "Project deleted"}


@admin_router.get("/{project_id}/talent-match")
async def get_talent_matches(
    project_id: str,
    _: dict = Depends(require_admin),
):
    """Rank candidates in the project's department by skill match."""
    db = get_db()
    try:
        oid = ObjectId(project_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid project ID")

    project = await db["project_requirements"].find_one({"_id": oid})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    required_skills = project.get("required_skills", [])

    # Filter employees by department if set
    emp_query = {"role": "candidate", "is_active": {"$ne": False}}
    dept_id = project.get("department_id", "")
    if dept_id:
        emp_query["department_id"] = dept_id

    employees = await db.users.find(emp_query).to_list(500)
    matches = []

    for emp in employees:
        emp_id = str(emp["_id"])

        analysis = await db.analysis_results.find_one(
            {"user_id": emp_id}, sort=[("analyzed_at", -1)]
        )
        candidate_skills = _get_candidate_skills(analysis, emp)

        skill_breakdown = []
        total_score = 0
        for skill_name in required_skills:
            has_skill = skill_name.lower().strip() in candidate_skills
            skill_breakdown.append({
                "skill": skill_name,
                "has_skill": has_skill,
            })
            if has_skill:
                total_score += 1

        match_pct = round(total_score / len(required_skills) * 100, 1) if required_skills else 0.0

        matched_nice = [s for s in project.get("nice_to_have_skills", []) if s.lower().strip() in candidate_skills]

        readiness_label = (
            "Ready" if match_pct >= 75 else
            "Developing" if match_pct >= 45 else
            "Not Ready"
        )

        resume_score = None
        if analysis:
            resume_score = analysis.get("final_readiness_score")

        completed_exams = await db.exam_assignments.find(
            {"user_id": emp_id, "status": "completed"}
        ).to_list(100)
        exam_avg = None
        if completed_exams:
            scores = [e["score"] for e in completed_exams if e.get("score") is not None]
            exam_avg = round(sum(scores) / len(scores), 1) if scores else None

        matches.append({
            "user_id": emp_id,
            "full_name": emp.get("full_name", ""),
            "email": emp.get("email", ""),
            "department_id": emp.get("department_id"),
            "match_pct": match_pct,
            "readiness_label": readiness_label,
            "skill_breakdown": skill_breakdown,
            "matched_nice_to_have": matched_nice,
            "resume_score": resume_score,
            "exam_avg": exam_avg,
        })

    matches.sort(key=lambda x: -x["match_pct"])
    strong = [m for m in matches if m["match_pct"] >= 75]
    partial = [m for m in matches if 45 <= m["match_pct"] < 75]
    weak = [m for m in matches if m["match_pct"] < 45]

    return {
        "project": {
            "id": str(project["_id"]),
            "title": project.get("title", ""),
            "required_skills": required_skills,
            "nice_to_have_skills": project.get("nice_to_have_skills", []),
            "seniority_level": project.get("seniority_level", ""),
        },
        "total_employees": len(matches),
        "strong_matches": len(strong),
        "partial_matches": len(partial),
        "weak_matches": len(weak),
        "matches": matches,
    }


# ─────────────────────── CANDIDATE ROUTES ───────────────────────

@candidate_router.get("")
async def list_projects_candidate(
    current_user: dict = Depends(get_current_user),
):
    """List open projects for the candidate's department only."""
    db = get_db()
    user_dept = current_user.get("department_id", "")

    query = {"status": "open"}
    if user_dept:
        query["$or"] = [
            {"department_id": user_dept},
            {"department_id": ""},
            {"department_id": {"$exists": False}},
        ]

    docs = await db["project_requirements"].find(
        query, {"description": 0},
    ).sort("created_at", -1).to_list(100)

    results = []
    for d in docs:
        dept_name = await _resolve_dept_name(db, d.get("department_id", ""))
        d = _serialize(d)
        d["department_name"] = dept_name
        results.append(d)
    return results


@candidate_router.get("/{project_id}/readiness")
async def get_my_readiness(
    project_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Compare current user's skills against a project's requirements."""
    db = get_db()
    try:
        oid = ObjectId(project_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid project ID")

    project = await db["project_requirements"].find_one({"_id": oid})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    user_id = str(current_user["_id"])

    analysis = await db.analysis_results.find_one(
        {"user_id": user_id}, sort=[("analyzed_at", -1)]
    )
    if not analysis:
        raise HTTPException(
            status_code=404,
            detail="No resume analysis found. Please upload and analyse your resume first.",
        )

    candidate_skills = _get_candidate_skills(analysis, current_user)

    required_skills = project.get("required_skills", [])
    nice_to_have = project.get("nice_to_have_skills", [])

    skill_breakdown = []
    matched_count = 0
    for skill_name in required_skills:
        has_skill = skill_name.lower().strip() in candidate_skills
        if has_skill:
            matched_count += 1
        skill_breakdown.append({
            "skill": skill_name,
            "has_skill": has_skill,
        })

    match_pct = round(matched_count / len(required_skills) * 100, 1) if required_skills else 0.0

    matched_nice = [s for s in nice_to_have if s.lower().strip() in candidate_skills]
    missing_nice = [s for s in nice_to_have if s.lower().strip() not in candidate_skills]

    readiness_label = (
        "Strong Match" if match_pct >= 75 else
        "Partial Match" if match_pct >= 45 else
        "Significant Gaps"
    )

    dept_name = await _resolve_dept_name(db, project.get("department_id", ""))

    return {
        "project": {
            "id": str(project["_id"]),
            "title": project.get("title", ""),
            "description": project.get("description", ""),
            "seniority_level": project.get("seniority_level", ""),
            "department_id": project.get("department_id", ""),
            "department_name": dept_name,
            "required_skills": required_skills,
            "nice_to_have_skills": nice_to_have,
        },
        "match_percentage": match_pct,
        "readiness_label": readiness_label,
        "skill_breakdown": skill_breakdown,
        "matched_nice_to_have": matched_nice,
        "missing_nice_to_have": missing_nice,
        "candidate_score": analysis.get("final_readiness_score"),
        "analysis_date": analysis.get("analyzed_at") or analysis.get("created_at"),
    }
