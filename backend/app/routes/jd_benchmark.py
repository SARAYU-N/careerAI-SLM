import json
import logging
from datetime import datetime
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from bson import ObjectId
from app.routes.auth import require_admin, get_current_user
from app.core.database import get_db
from app.services.ai_gateway import ai_gateway
from app.services.admin_service import AdminService

logger = logging.getLogger(__name__)

admin_router  = APIRouter(prefix="/api/admin/jd-benchmarks",  tags=["jd-benchmarks"])
candidate_router = APIRouter(prefix="/api/candidate/jd-benchmarks", tags=["jd-benchmarks"])


class JDBenchmarkCreate(BaseModel):
    role: str
    description: str


def _serialize(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc


async def _extract_skills(jd_text: str, role: str, user_id: str) -> dict:
    """Use AI to extract required and nice-to-have skills from a JD."""
    prompt = f"""You are a technical recruiter parsing a job description.
Extract skills from the following Job Description for the role: {role}

JD Text:
{jd_text[:3000]}

Return a JSON object with exactly these keys:
- "required_skills": list of must-have technical skills (strings, max 20)
- "nice_to_have_skills": list of preferred/bonus skills (strings, max 10)
- "experience_years": minimum years of experience as an integer (0 if not mentioned)

Return ONLY the raw JSON object, no markdown, no explanation."""
    try:
        res = await ai_gateway.generate_content(
            prompt=prompt,
            user_id=user_id,
            task_type="jd_skill_extraction",
            use_cache=False,
        )
        text = res.get("text", "").strip()
        # Strip markdown code fences if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        return json.loads(text)
    except Exception as e:
        logger.warning(f"AI skill extraction failed: {e}")
        return {"required_skills": [], "nice_to_have_skills": [], "experience_years": 0}


# ─────────────────────── ADMIN ROUTES ───────────────────────

@admin_router.get("")
async def list_benchmarks(_: dict = Depends(require_admin)):
    db = get_db()
    docs = await db["job_benchmarks"].find().sort("created_at", -1).to_list(100)
    return [_serialize(d) for d in docs]


@admin_router.post("", status_code=201)
async def create_benchmark(
    payload: JDBenchmarkCreate,
    admin: dict = Depends(require_admin),
):
    if not payload.role.strip():
        raise HTTPException(status_code=400, detail="Role is required")
    if not payload.description.strip():
        raise HTTPException(status_code=400, detail="Job description text is required")

    admin_id = str(admin.get("_id", "admin"))
    extracted = await _extract_skills(payload.description, payload.role, admin_id)

    doc = {
        "role": payload.role.strip(),
        "description": payload.description.strip(),
        "required_skills":    extracted.get("required_skills", []),
        "nice_to_have_skills": extracted.get("nice_to_have_skills", []),
        "experience_years":   int(extracted.get("experience_years", 0)),
        "uploaded_by": admin_id,
        "created_at": datetime.utcnow(),
    }
    result = await get_db()["job_benchmarks"].insert_one(doc)
    doc["_id"] = result.inserted_id
    return _serialize(doc)


@admin_router.get("/{benchmark_id}/employee-matches")
async def get_employee_matches(benchmark_id: str, _: dict = Depends(require_admin)):
    result = await AdminService.get_jd_employee_matches(benchmark_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@admin_router.delete("/{benchmark_id}", status_code=200)
async def delete_benchmark(benchmark_id: str, _: dict = Depends(require_admin)):
    try:
        oid = ObjectId(benchmark_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid benchmark ID")
    result = await get_db()["job_benchmarks"].delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Benchmark not found")
    return {"message": "Benchmark deleted"}


# ─────────────────────── CANDIDATE ROUTES ───────────────────────

@candidate_router.get("")
async def list_benchmarks_candidate(_: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db["job_benchmarks"].find({}, {"description": 0}).sort("created_at", -1).to_list(100)
    return [_serialize(d) for d in docs]


@candidate_router.get("/{benchmark_id}/compare")
async def compare_with_benchmark(
    benchmark_id: str,
    current_user: dict = Depends(get_current_user),
):
    try:
        oid = ObjectId(benchmark_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid benchmark ID")

    db = get_db()
    benchmark = await db["job_benchmarks"].find_one({"_id": oid})
    if not benchmark:
        raise HTTPException(status_code=404, detail="Benchmark not found")

    user_id = str(current_user["_id"])

    # Get the user's latest resume analysis
    analyses = await db["analysis_results"].find(
        {"user_id": user_id}
    ).sort("created_at", -1).limit(1).to_list(1)

    if not analyses:
        raise HTTPException(
            status_code=404,
            detail="No resume analysis found. Please upload and analyze your resume first.",
        )

    analysis = analyses[0]
    candidate_skills_raw: List[str] = analysis.get("matched_skills", []) or []
    candidate_skills = [s.lower().strip() for s in candidate_skills_raw if s]

    required: List[str] = benchmark.get("required_skills", [])
    nice_to_have: List[str] = benchmark.get("nice_to_have_skills", [])

    required_lower = [s.lower().strip() for s in required]
    nice_lower     = [s.lower().strip() for s in nice_to_have]

    matched_required  = [r for r, rl in zip(required, required_lower)     if rl in candidate_skills]
    missing_required  = [r for r, rl in zip(required, required_lower)     if rl not in candidate_skills]
    matched_nice      = [n for n, nl in zip(nice_to_have, nice_lower)     if nl in candidate_skills]
    missing_nice      = [n for n, nl in zip(nice_to_have, nice_lower)     if nl not in candidate_skills]

    total_required = len(required)
    match_pct = round((len(matched_required) / total_required) * 100, 1) if total_required else 0.0

    readiness = (
        "Strong Match" if match_pct >= 75 else
        "Partial Match" if match_pct >= 45 else
        "Significant Gaps"
    )

    return {
        "benchmark": {
            "id": str(benchmark["_id"]),
            "role": benchmark["role"],
            "experience_years": benchmark.get("experience_years", 0),
            "required_skills": required,
            "nice_to_have_skills": nice_to_have,
        },
        "candidate_score": analysis.get("final_readiness_score"),
        "match_percentage": match_pct,
        "readiness_label": readiness,
        "matched_required": matched_required,
        "missing_required": missing_required,
        "matched_nice_to_have": matched_nice,
        "missing_nice_to_have": missing_nice,
        "analysis_date": analysis.get("created_at"),
    }
