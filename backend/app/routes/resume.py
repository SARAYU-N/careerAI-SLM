from fastapi import APIRouter, File, UploadFile, Form, HTTPException, Depends
import asyncio
import shutil
import os
import logging

logger = logging.getLogger(__name__)

from app.models.schemas import (
    AnalysisResult,
    UploadResumeResponse,
)
from app.services.storage_service import StorageService

# Import all the resume analysis functions
from app.services.resume.parser import (
    extract_resume_data, extract_text_from_pdf, extract_text_from_docx,
    extract_sections, normalize_with_onet, categorize_skills,
    parse_role_skills_text, is_role_skills_format, extract_skills_with_ai,
)
from app.services.resume.skill_taxonomy import get_families, skill_key
from app.services.resume.matching import (
    smart_match,
    category_overlap_score,
    compute_final_score,
    extract_jd_responsibilities,
    experience_relevance_score,
)
from app.services.resume.explainability import (
    classify_missing_skills,
    generate_score_breakdown,
    generate_explanation
)
from app.services.resume.gemini_service import generate_learning_plan_batch
from app.services.resume.resource_service import ResourceService
from app.services.resume.simulation_engine import simulate_skill_improvement
from app.routes.auth import require_candidate, require_admin, get_current_user

router = APIRouter(prefix="/api/resume", tags=["resume"])

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def _assert_owner_or_admin(doc: dict, current_user: dict, not_found_detail: str) -> None:
    """A resume/JD/analysis result belongs to the user who created it. Admins can see any."""
    if current_user.get("role") == "admin":
        return
    if doc.get("user_id") != str(current_user["_id"]):
        # 404 instead of 403 — don't confirm to a caller that a given ID exists but isn't theirs
        raise HTTPException(status_code=404, detail=not_found_detail)


def _skill_key(skill: str) -> str:
    return skill.lower().replace("(", "").replace(")", "").strip()


def _build_claimed_skill_updates(existing_status: dict, skills: list) -> dict:
    """Build $set entries for skills that aren't already tracked in skill_status.
    Never touches skills that are already verified/assessed/claimed."""
    from datetime import datetime as _dt
    existing_status = existing_status or {}
    updates = {}
    for skill in skills:
        key = _skill_key(skill)
        if not key or key in existing_status:
            continue
        updates[f"skill_status.{key}"] = {
            "display_name": skill,
            "status": "claimed",
            "source": "resume",
            "families": sorted(get_families(skill)),
            "claimed_at": _dt.utcnow(),
            "last_exam_score": None,
            "verified_at": None,
        }
    return updates


async def _enhance_skills_background(resume_id: str, user_id: str, resume_text: str, onet_skills: list):
    """Background task: run AI skill supplement after response is returned, patch resume + user doc."""
    try:
        ai_extra = await asyncio.to_thread(extract_skills_with_ai, resume_text, onet_skills)
        if not ai_extra:
            return
        seen = set(_skill_key(s) for s in onet_skills)
        new_skills = [s for s in ai_extra if _skill_key(s) not in seen]
        if not new_skills:
            return
        from app.core.database import get_db
        from bson import ObjectId
        db = get_db()
        combined = onet_skills + new_skills
        user_doc = await db.users.find_one({"_id": ObjectId(user_id)}, {"skill_status": 1})
        existing_status = user_doc.get("skill_status") if user_doc else None
        update_fields = {"extracted_skills": combined}
        update_fields.update(_build_claimed_skill_updates(existing_status, new_skills))
        await db.resumes.update_one({"_id": ObjectId(resume_id)}, {"$set": {"skills": combined}})
        await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": update_fields})
        logger.info("[BG_SKILL_ENHANCE] user=%s added=%d skills=%s", user_id, len(new_skills), new_skills)
    except Exception as e:
        logger.error("[BG_SKILL_ENHANCE] failed user=%s error=%s", user_id, e)


async def _generate_ai_plans_background(
    analysis_id: str,
    missing_skills: list,
    resume_skills: list,
    critical_missing: list,
):
    """Background task: generate AI learning plans and merge into stored analysis."""
    try:
        logger.info("[BG_LEARNING_PLANS] starting for analysis_id=%s skills=%d", analysis_id, len(missing_skills))
        ai_plans = await asyncio.to_thread(
            generate_learning_plan_batch, missing_skills, resume_skills=resume_skills
        )
        if not ai_plans:
            logger.warning("[BG_LEARNING_PLANS] no AI plans generated, keeping templates")
            return

        ai_by_skill = {}
        for plan in ai_plans:
            resources = ResourceService.get_all_resources(plan["skill"])
            ai_by_skill[plan["skill"].lower()] = {
                "skill":          plan["skill"],
                "priority":       "High" if plan["skill"] in critical_missing else "Medium",
                "recommendation": plan["recommendation"],
                "roadmap_steps":  plan["roadmap_steps"],
                "estimated_time": plan["estimated_time"],
                "career_impact":  plan["career_impact"],
                "resources":      resources,
            }

        from app.core.database import get_db
        from bson import ObjectId
        db = get_db()
        doc = await db.analysis_results.find_one({"_id": ObjectId(analysis_id)})
        existing = doc.get("learning_plan", []) if doc else []

        merged = []
        for plan in existing:
            ai_version = ai_by_skill.get(plan["skill"].lower())
            merged.append(ai_version if ai_version else plan)

        await db.analysis_results.update_one(
            {"_id": ObjectId(analysis_id)},
            {"$set": {"learning_plan": merged, "learning_plans_status": "ready"}},
        )
        logger.info("[BG_LEARNING_PLANS] done for analysis_id=%s ai_upgraded=%d total=%d", analysis_id, len(ai_by_skill), len(merged))
    except Exception as e:
        logger.error("[BG_LEARNING_PLANS] failed for analysis_id=%s error=%s", analysis_id, e)
        try:
            from app.core.database import get_db
            from bson import ObjectId
            db = get_db()
            await db.analysis_results.update_one(
                {"_id": ObjectId(analysis_id)},
                {"$set": {"learning_plans_status": "ready"}},
            )
        except Exception:
            pass


@router.post("/analyze", response_model=AnalysisResult)
async def analyze(
    resume: UploadFile = File(...),
    job_description_file: UploadFile = File(None),
    job_description_text: str = Form(None),
    jd_title: str = Form(None),
    current_user: dict = Depends(require_candidate)
):
    """Analyze resume against job description and return matching scores and recommendations."""
    user_id = str(current_user["_id"])
    
    try:
        # Save Resume — sanitize to a bare filename so a crafted upload name
        # (e.g. "../../etc/passwd") can't write outside UPLOAD_FOLDER.
        safe_resume_name = os.path.basename(resume.filename or "resume_upload")
        resume_path = os.path.join(UPLOAD_FOLDER, safe_resume_name)

        def _save_resume_file():
            with open(resume_path, "wb") as buffer:
                shutil.copyfileobj(resume.file, buffer)

        await asyncio.to_thread(_save_resume_file)

        resume_data = await asyncio.to_thread(extract_resume_data, resume_path)
        if "error" in resume_data:
            raise HTTPException(status_code=422, detail=resume_data["error"])

        onet_skills = resume_data["cleaned_skills"]
        resume_categories = resume_data["onet_categorized_skills"]
        resume_text = "\n".join(
            resume_data["sections"]["skills"] +
            resume_data["sections"]["projects"] +
            resume_data["sections"]["experience"]
        )

        _skills_lines = resume_data["sections"]["skills"]
        logger.info(
            "[RESUME_SECTION_LINES] count=%d lines=%r",
            len(_skills_lines), _skills_lines[:10]
        )
        logger.info(
            "[RESUME_SKILLS_ONET] count=%d skills=%s",
            len(onet_skills), onet_skills
        )
        _raw_text = resume_data.get("_raw_text", "")
        logger.info("[RESUME_TEXT_SAMPLE] snippet=%r", _raw_text[:800])

        # Use O*NET skills immediately — AI supplement runs in background after response
        resume_skills = onet_skills[:]
        logger.info(
            "[RESUME_SKILLS_COMBINED] onet=%d (ai supplement deferred to background)",
            len(resume_skills),
        )

        # Store resume in MongoDB
        resume_id = await StorageService.store_resume(
            filename=f"resume_{user_id}_{resume.filename}" if user_id else resume.filename,
            original_filename=resume.filename,
            extracted_text=resume_text,
            extracted_data=resume_data,
            skills=resume_skills,
            categories=resume_categories,
            user_id=user_id,
            file_path=resume_path
        )

        # Handle JD Input (Flexible)
        jd_text = ""
        if not jd_title and job_description_text:
            # Upload page sends role-based skill text starting with "Role: <name>"
            first_line = job_description_text.split("\n", 1)[0]
            if first_line.lower().startswith("role:"):
                jd_title = first_line.split(":", 1)[1].strip()
        jd_title = jd_title.strip() if jd_title else "Uploaded Job Description"
        jd_company = "Unknown"
        jd_filename = None

        # Case 1: JD uploaded as file
        if job_description_file:
            jd_safe_name = os.path.basename(job_description_file.filename or "jd_upload")
            jd_path = os.path.join(UPLOAD_FOLDER, jd_safe_name)

            def _save_jd_file():
                with open(jd_path, "wb") as buffer:
                    shutil.copyfileobj(job_description_file.file, buffer)

            await asyncio.to_thread(_save_jd_file)

            if jd_path.endswith(".pdf"):
                jd_text = await asyncio.to_thread(extract_text_from_pdf, jd_path)
            elif jd_path.endswith(".docx"):
                jd_text = await asyncio.to_thread(extract_text_from_docx, jd_path)

            jd_filename = jd_safe_name

        # Case 2: JD entered as raw text
        elif job_description_text:
            jd_text = job_description_text

        else:
            raise HTTPException(
                status_code=400,
                detail="Please provide job description as file or text."
            )

        # Parse JD skills — use direct parsing for role-skills text,
        # O*NET normalization for raw JD files/text
        if is_role_skills_format(jd_text):
            jd_skills = parse_role_skills_text(jd_text)
            logger.info(
                "[JD_SKILLS_DIRECT] count=%d skills=%s (parsed from role-skills text)",
                len(jd_skills), jd_skills
            )
        else:
            jd_skills = normalize_with_onet([jd_text])
            logger.info(
                "[JD_SKILLS_ONET] count=%d skills=%s (normalized from raw JD)",
                len(jd_skills), jd_skills
            )
        jd_categories = categorize_skills(jd_skills)

        # Store JD in MongoDB
        jd_id = await StorageService.store_jd(
            title=jd_title,
            company=jd_company,
            description_text=jd_text,
            skills=jd_skills,
            categories=jd_categories,
            user_id=user_id,
            file_path=os.path.join(UPLOAD_FOLDER, jd_filename) if jd_filename else None
        )

        # ── Experience relevance (local embeddings, no cloud) ────────────────
        resume_exp_text = "\n".join(
            resume_data["sections"]["experience"] +
            resume_data["sections"]["projects"]
        )
        jd_resp_text = extract_jd_responsibilities(jd_text)
        exp_relevance = experience_relevance_score(resume_exp_text, jd_resp_text)
        logger.info(
            "[EXPERIENCE_RELEVANCE] score=%.4f resume_exp_chars=%d jd_resp_chars=%d",
            exp_relevance, len(resume_exp_text), len(jd_resp_text),
        )

        # ── 4-tier smart matching ─────────────────────────────────────────────
        match_result = await asyncio.to_thread(smart_match, resume_skills, jd_skills, resume_text, jd_text)

        # Emit structured debug logs so each pipeline stage is visible
        dbg = match_result["debug"]
        logger.info("[CANONICAL_RESUME_SKILLS] count=%d skills=%s",
                    len(dbg["CANONICAL_RESUME_SKILLS"]), dbg["CANONICAL_RESUME_SKILLS"])
        logger.info("[CANONICAL_JD_SKILLS] count=%d skills=%s",
                    len(dbg["CANONICAL_JD_SKILLS"]), dbg["CANONICAL_JD_SKILLS"])
        logger.info("[EXACT_MATCHES] count=%d matches=%s",
                    len(dbg["EXACT_MATCHES"]), dbg["EXACT_MATCHES"])
        logger.info("[FAMILY_MATCHES] count=%d matches=%s",
                    len(dbg["FAMILY_MATCHES"]), dbg["FAMILY_MATCHES"])
        logger.info("[CATEGORY_MATCHES] count=%d matches=%s",
                    len(dbg["CATEGORY_MATCHES"]), dbg["CATEGORY_MATCHES"])
        logger.info("[SEMANTIC_MATCHES] count=%d matches=%s",
                    len(dbg["SEMANTIC_MATCHES"]), dbg["SEMANTIC_MATCHES"])
        logger.info("[GAPS] count=%d skills=%s",
                    len(dbg["GAPS"]), dbg["GAPS"])
        logger.info("[FINAL_MATCH_BREAKDOWN] %s", dbg["FINAL_MATCH_BREAKDOWN"])

        # Unpack match tiers
        matched_skills    = match_result["exact_matches"]
        family_matches    = match_result["family_matches"]
        category_matches  = match_result["category_matches"]
        sem_skill_matches = match_result["semantic_matches"]
        soft_matches      = family_matches + category_matches + sem_skill_matches
        missing_skills    = match_result["gaps"]   # only true gaps
        cat_covered       = match_result["category_coverage"]
        uncovered_cats    = match_result["uncovered_categories"]

        # Scores
        s_score     = match_result["weighted_skill_score"]   # partial-credit skill score
        c_score     = category_overlap_score(resume_categories, jd_categories)
        tfidf_score = match_result["tfidf_score"]
        sem_score   = match_result["semantic_score"]         # full-text semantic

        logger.info(
            "[ONET_MATCHES] family=%d category=%d onet_total=%d",
            len(family_matches), len(category_matches),
            len(family_matches) + len(category_matches),
        )

        final_score = compute_final_score(s_score, c_score, tfidf_score, sem_score, exp_relevance)
        logger.info(
            "[FINAL_SCORE_COMPONENTS] skill=%.4f exp_relevance=%.4f semantic=%.4f tfidf=%.4f category=%.4f final=%.2f",
            s_score, exp_relevance, sem_score, tfidf_score, c_score, final_score,
        )

        # Gap severity — classify only true gaps (not family/category/semantic matches)
        classification = classify_missing_skills(missing_skills)

        score_simulation = simulate_skill_improvement(
            resume_skills,
            jd_skills,
            c_score,
            tfidf_score,
            sem_score,
            missing_skills,
            classification["critical_missing"],
            classification["moderate_missing"],
            classification["optional_missing"],
            current_final_score=final_score,
        )

        missing_for_learning = (
            classification["critical_missing"]
            + classification["moderate_missing"]
            + classification["optional_missing"]
        )

        # Instant template-based plans so the response returns immediately
        from app.services.resume.roadmap_templates import get_roadmap_template
        learning_output = []
        for skill in missing_for_learning:
            tpl = get_roadmap_template(skill, resume_skills)
            plan_data = {
                "skill": tpl["skill"] if tpl else skill,
                "recommendation": tpl["recommendation"] if tpl else f"Build practical experience with {skill} through hands-on projects and official documentation.",
                "roadmap_steps": tpl["roadmap_steps"] if tpl else [
                    f"Research {skill} fundamentals and core concepts",
                    f"Follow official {skill} tutorials or documentation",
                    f"Build a small hands-on project using {skill}",
                    f"Apply {skill} in a real-world or portfolio project",
                ],
                "estimated_time": tpl["estimated_time"] if tpl else "3-4 weeks",
                "career_impact": tpl["career_impact"] if tpl else "Medium",
            }
            resources = ResourceService.get_all_resources(skill)
            learning_output.append({
                **plan_data,
                "priority": "High" if skill in classification["critical_missing"] else "Medium",
                "resources": resources,
            })

        breakdown = generate_score_breakdown(s_score, c_score, tfidf_score, sem_score, exp_relevance)
        explanation_text = generate_explanation(
            final_score, matched_skills, classification["critical_missing"]
        )

        # Prepare analysis result — template plans are instant, AI plans arrive async
        ai_skills = classification["critical_missing"][:5]
        lp_status = "generating" if ai_skills else "ready"

        analysis_result = AnalysisResult(
            jd_title=jd_title,
            resume_skills=resume_skills,
            jd_skills=jd_skills,
            matched_skills=matched_skills,
            family_matches=family_matches,
            category_matches=category_matches,
            semantic_skill_matches=sem_skill_matches,
            soft_matched_skills=soft_matches,
            missing_skills=missing_skills,
            category_coverage=cat_covered,
            uncovered_categories=uncovered_cats,
            critical_missing=classification["critical_missing"],
            moderate_missing=classification["moderate_missing"],
            optional_missing=classification["optional_missing"],
            soft_skill_gaps=classification["soft_skill_gaps"],
            score_breakdown=breakdown,
            final_readiness_score=final_score,
            learning_plan=learning_output,
            learning_plans_status=lp_status,
            explanation=explanation_text,
            score_simulation=score_simulation,
        )

        # Store analysis result in MongoDB
        analysis_id = await StorageService.store_analysis_result(
            resume_filename=resume.filename,
            jd_title=jd_title,
            resume_skills=resume_skills,
            jd_skills=jd_skills,
            matched_skills=matched_skills,
            family_matches=family_matches,
            category_matches=category_matches,
            semantic_skill_matches=sem_skill_matches,
            soft_matched_skills=soft_matches,
            missing_skills=missing_skills,
            category_coverage=cat_covered,
            uncovered_categories=uncovered_cats,
            critical_missing=classification["critical_missing"],
            moderate_missing=classification["moderate_missing"],
            optional_missing=classification["optional_missing"],
            soft_skill_gaps=classification["soft_skill_gaps"],
            score_breakdown=breakdown,
            final_readiness_score=final_score,
            learning_plan=learning_output,
            learning_plans_status=lp_status,
            explanation=explanation_text,
            score_simulation=score_simulation,
            user_id=user_id,
            resume_id=resume_id,
            jd_id=jd_id,
        )

        # ── Update user profile: skills, score history (max 3), analysis snapshot ──
        if user_id:
            from app.core.database import get_db
            db = get_db()
            from datetime import datetime as _dt
            score_entry = {"score": round(final_score), "analyzed_at": _dt.utcnow(), "resume_filename": resume.filename}
            user_doc = await db["users"].find_one({"_id": current_user["_id"]})
            existing_scores = user_doc.get("resume_scores", []) if user_doc else []
            updated_scores = (existing_scores + [score_entry])[-3:]
            update_fields = {
                "extracted_skills": resume_skills,
                "matching_skills": matched_skills,
                "missing_skills": missing_skills,
                "resume_scores": updated_scores,
                "latest_resume_analysis": {
                    "score": round(final_score),
                    "resume_filename": resume.filename,
                    "jd_title": jd_title,
                    "matched_skills": matched_skills,
                    "missing_skills": missing_skills,
                    "critical_missing": classification["critical_missing"],
                    "moderate_missing": classification["moderate_missing"],
                    "score_breakdown": breakdown,
                    "explanation": explanation_text,
                    "analyzed_at": _dt.utcnow(),
                },
                "updated_at": _dt.utcnow(),
            }
            existing_skill_status = user_doc.get("skill_status") if user_doc else None
            claimed_updates = _build_claimed_skill_updates(existing_skill_status, resume_skills)
            update_fields.update(claimed_updates)
            await db["users"].update_one(
                {"_id": current_user["_id"]},
                {"$set": update_fields}
            )

            # Surface skill_status on the response so the results page can show validation state
            merged_skill_status = dict(existing_skill_status or {})
            for path, entry in claimed_updates.items():
                merged_skill_status[path.split("skill_status.", 1)[1]] = entry
            analysis_result.skill_status = merged_skill_status

        # Background: AI skill supplement (non-blocking — patches resume/user doc after response)
        asyncio.create_task(
            _enhance_skills_background(
                resume_id=resume_id,
                user_id=user_id,
                resume_text=_raw_text or resume_text,
                onet_skills=onet_skills,
            )
        )

        # Background: AI learning plans for top critical skills
        if ai_skills:
            asyncio.create_task(
                _generate_ai_plans_background(
                    analysis_id=analysis_id,
                    missing_skills=ai_skills,
                    resume_skills=resume_skills,
                    critical_missing=classification["critical_missing"],
                )
            )

        return analysis_result

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error analyzing resume: %s", e)
        raise HTTPException(status_code=400, detail="Error analyzing resume")


@router.post("/upload", response_model=UploadResumeResponse)
async def upload_resume(file: UploadFile = File(...), current_user: dict = Depends(require_candidate)):
    """Upload and extract resume data, store in MongoDB."""
    user_id = str(current_user["_id"])
    ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc"}
    MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

    try:
        safe_name = os.path.basename(file.filename or "upload")
        ext = os.path.splitext(safe_name)[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}. Allowed: {', '.join(ALLOWED_EXTENSIONS)}")

        contents = await file.read()
        if len(contents) > MAX_FILE_SIZE:
            raise HTTPException(status_code=400, detail="File too large. Maximum size is 10 MB.")

        file_path = os.path.join(UPLOAD_FOLDER, safe_name)

        def _write_upload():
            with open(file_path, "wb") as buffer:
                buffer.write(contents)

        await asyncio.to_thread(_write_upload)

        extracted_data = await asyncio.to_thread(extract_resume_data, file_path)
        if "error" in extracted_data:
            raise HTTPException(status_code=422, detail=extracted_data["error"])

        # Extract text and skills
        resume_text = "\n".join(
            extracted_data["sections"]["skills"] +
            extracted_data["sections"]["projects"] +
            extracted_data["sections"]["experience"]
        )
        resume_skills = extracted_data["cleaned_skills"]
        resume_categories = extracted_data["onet_categorized_skills"]
        
        # Store in MongoDB
        resume_id = await StorageService.store_resume(
            filename=f"resume_{user_id}_{safe_name}" if user_id else safe_name,
            original_filename=safe_name,
            extracted_text=resume_text,
            extracted_data=extracted_data,
            skills=resume_skills,
            categories=resume_categories,
            user_id=user_id,
            file_path=file_path
        )

        return UploadResumeResponse(
            filename=safe_name,
            extracted_data={
                **extracted_data,
                "resume_id": resume_id  # Return the MongoDB ID
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error uploading resume: %s", e)
        raise HTTPException(status_code=400, detail="Error uploading resume")


# ==================== DATA RETRIEVAL ENDPOINTS ====================

@router.get("/resumes")
async def get_user_resumes(limit: int = 20, current_user: dict = Depends(get_current_user)):
    """Get all resumes for the current user (or all, for admins)."""
    try:
        scope_id = None if current_user.get("role") == "admin" else str(current_user["_id"])
        resumes = await StorageService.list_resumes(user_id=scope_id, limit=limit)
        # Convert ObjectId to string for JSON serialization
        for resume in resumes:
            resume["_id"] = str(resume["_id"])
        return {"resumes": resumes}
    except Exception as e:
        logger.error("Error retrieving resumes: %s", e)
        raise HTTPException(status_code=400, detail="Error retrieving resumes")


@router.get("/resumes/{resume_id}")
async def get_resume_by_id(resume_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific resume by ID."""
    try:
        resume = await StorageService.get_resume(resume_id)
        if not resume:
            raise HTTPException(status_code=404, detail="Resume not found")
        _assert_owner_or_admin(resume, current_user, "Resume not found")
        resume["_id"] = str(resume["_id"])
        return resume
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error retrieving resume %s: %s", resume_id, e)
        raise HTTPException(status_code=400, detail="Error retrieving resume")


@router.get("/jds")
async def get_user_jds(limit: int = 20, current_user: dict = Depends(get_current_user)):
    """Get all job descriptions for the current user (or all, for admins)."""
    try:
        scope_id = None if current_user.get("role") == "admin" else str(current_user["_id"])
        jds = await StorageService.list_jds(user_id=scope_id, limit=limit)
        # Convert ObjectId to string for JSON serialization
        for jd in jds:
            jd["_id"] = str(jd["_id"])
        return {"jds": jds}
    except Exception as e:
        logger.error("Error retrieving job descriptions: %s", e)
        raise HTTPException(status_code=400, detail="Error retrieving job descriptions")


@router.get("/jds/{jd_id}")
async def get_jd_by_id(jd_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific job description by ID."""
    try:
        jd = await StorageService.get_jd(jd_id)
        if not jd:
            raise HTTPException(status_code=404, detail="Job description not found")
        _assert_owner_or_admin(jd, current_user, "Job description not found")
        jd["_id"] = str(jd["_id"])
        return jd
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error retrieving job description %s: %s", jd_id, e)
        raise HTTPException(status_code=400, detail="Error retrieving job description")


@router.get("/analysis-results")
async def get_user_analysis_results(limit: int = 20, current_user: dict = Depends(get_current_user)):
    """Get all analysis results for the current user (or all, for admins)."""
    try:
        scope_id = None if current_user.get("role") == "admin" else str(current_user["_id"])
        results = await StorageService.list_analysis_results(user_id=scope_id, limit=limit)
        # Convert ObjectId to string for JSON serialization
        for result in results:
            result["_id"] = str(result["_id"])
            if result.get("resume_id"):
                result["resume_id"] = str(result["resume_id"])
            if result.get("jd_id"):
                result["jd_id"] = str(result["jd_id"])
        return {"analysis_results": results}
    except Exception as e:
        logger.error("Error retrieving analysis results: %s", e)
        raise HTTPException(status_code=400, detail="Error retrieving analysis results")


@router.get("/analysis-results/{analysis_id}")
async def get_analysis_result_by_id(analysis_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific analysis result by ID."""
    try:
        result = await StorageService.get_analysis_result(analysis_id)
        if not result:
            raise HTTPException(status_code=404, detail="Analysis result not found")
        _assert_owner_or_admin(result, current_user, "Analysis result not found")
        result["_id"] = str(result["_id"])
        if result.get("resume_id"):
            result["resume_id"] = str(result["resume_id"])
        if result.get("jd_id"):
            result["jd_id"] = str(result["jd_id"])
        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error retrieving analysis result %s: %s", analysis_id, e)
        raise HTTPException(status_code=400, detail="Error retrieving analysis result")


@router.delete("/resumes/{resume_id}")
async def delete_resume_by_id(resume_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a resume by ID."""
    try:
        resume = await StorageService.get_resume(resume_id)
        if not resume:
            raise HTTPException(status_code=404, detail="Resume not found")
        _assert_owner_or_admin(resume, current_user, "Resume not found")
        success = await StorageService.delete_resume(resume_id)
        if not success:
            raise HTTPException(status_code=404, detail="Resume not found")
        return {"message": "Resume deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error deleting resume %s: %s", resume_id, e)
        raise HTTPException(status_code=400, detail="Error deleting resume")


@router.delete("/analysis-results/{analysis_id}")
async def delete_analysis_result_by_id(analysis_id: str, current_user: dict = Depends(get_current_user)):
    """Delete an analysis result by ID."""
    try:
        result = await StorageService.get_analysis_result(analysis_id)
        if not result:
            raise HTTPException(status_code=404, detail="Analysis result not found")
        _assert_owner_or_admin(result, current_user, "Analysis result not found")
        success = await StorageService.delete_analysis_result(analysis_id)
        if not success:
            raise HTTPException(status_code=404, detail="Analysis result not found")
        return {"message": "Analysis result deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Error deleting analysis result %s: %s", analysis_id, e)
        raise HTTPException(status_code=400, detail="Error deleting analysis result")


# ==================== ROLE SKILL GENERATION ====================

from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import json as _json
import re as _re

class RoleSkillsRequest(BaseModel):
    department: str
    role: str


def _build_role_skills_prompt(department: str, role: str) -> str:
    return (
        f"You are an HR tech specialist at a technology consulting company.\n"
        f"Generate the expected skills for a **{role}** working in the **{department}** department.\n\n"
        f"Return a JSON object with exactly these three sections:\n"
        f'{{\n'
        f'  "role_skills": ["skill1", "skill2", ...],\n'
        f'  "industry_essentials": ["skill1", "skill2", ...],\n'
        f'  "domain_awareness": ["topic1", "topic2", ...]\n'
        f'}}\n\n'
        f"Guidelines:\n"
        f"- role_skills: 8-12 core technical skills specific to this role (tools, languages, frameworks)\n"
        f"- industry_essentials: 4-6 skills every tech professional should have regardless of role "
        f"(e.g. Git, Prompt Engineering, Agile, Communication, Cloud Computing)\n"
        f"- domain_awareness: 3-5 domain topics relevant to the department context "
        f"(e.g. for a finance project: Financial Terminology, CRM Concepts, Compliance Awareness; "
        f"for consulting: Client Management, Stakeholder Communication, SOW Understanding)\n\n"
        f"CRITICAL — each item must be ONE atomic skill, not a bundle:\n"
        f'- Do NOT join multiple concepts with "&", "/", or "and" (bad: "Docker & Kubernetes Orchestration"; '
        f'good: "Docker", "Kubernetes")\n'
        f'- Do NOT add parenthetical qualifiers or examples (bad: "PostgreSQL & NoSQL (MongoDB)"; '
        f'good: "PostgreSQL", "MongoDB")\n'
        f'- Do NOT prefix a skill with a vague adjective just to sound specific (bad: "Cross-functional '
        f'Communication", "AI-Augmented Development"; good: "Communication", "AI Tools")\n'
        f"- Each item should be a short, well-known skill/tool/technology name (2-4 words max) that would "
        f"appear verbatim on a resume\n\n"
        f"Focus on current 2024-2025 market trends. Include emerging skills where relevant.\n"
        f"Return ONLY the JSON object, no explanation."
    )


def _parse_role_skills_response(text: str) -> dict:
    text = _re.sub(r"<think>.*?</think>", "", text, flags=_re.DOTALL).strip()
    text = _re.sub(r"```(?:json)?\s*", "", text)
    text = _re.sub(r"```", "", text).strip()
    try:
        return _json.loads(text)
    except Exception:
        for pattern in (r"(\{[\s\S]*\})",):
            m = _re.search(pattern, text)
            if m:
                try:
                    return _json.loads(m.group(1))
                except Exception:
                    pass
    return {"role_skills": [], "industry_essentials": [], "domain_awareness": []}


@router.post("/role-skills")
async def generate_role_skills(
    request: RoleSkillsRequest,
    current_user: dict = Depends(require_candidate),
):
    """Generate expected skills for a department+role combination.
    Returns manually defined skills if admin has set them, otherwise AI-generates."""
    from app.core.database import get_db
    from app.services.ai_gateway import ai_gateway

    db = get_db()
    dept = request.department.strip()
    role = request.role.strip()

    if not dept or not role:
        raise HTTPException(status_code=400, detail="Department and role are required")

    # 1. Check for admin-defined manual skills
    manual = await db.role_benchmarks_manual.find_one({
        "department": {"$regex": f"^{_re.escape(dept)}$", "$options": "i"},
        "role": {"$regex": f"^{_re.escape(role)}$", "$options": "i"},
    })
    if manual and manual.get("skills"):
        return {
            "department": dept,
            "role": role,
            "source": "manual",
            "role_skills": manual["skills"].get("role_skills", []),
            "industry_essentials": manual["skills"].get("industry_essentials", []),
            "domain_awareness": manual["skills"].get("domain_awareness", []),
        }

    # 2. Check cache (AI-generated results cached for 7 days)
    from datetime import datetime, timedelta
    cache_key = f"{dept}:{role}".lower()
    cached = await db.role_skills_cache.find_one({
        "cache_key": cache_key,
        "created_at": {"$gte": datetime.utcnow() - timedelta(days=7)},
    })
    if cached and cached.get("skills"):
        return {
            "department": dept,
            "role": role,
            "source": "cached",
            **cached["skills"],
        }

    # 3. Generate via AI
    prompt = _build_role_skills_prompt(dept, role)
    try:
        result = await asyncio.to_thread(
            ai_gateway.generate_content_sync,
            prompt=prompt,
            user_id=str(current_user["_id"]),
            task_type="jd_skill_extraction",
        )
        text = result.get("text", "")
        skills = _parse_role_skills_response(text)
    except Exception as e:
        logger.error("Role skills generation failed: %s", e)
        skills = {"role_skills": [], "industry_essentials": [], "domain_awareness": []}

    # 4. Cache the result
    if any(skills.get(k) for k in ("role_skills", "industry_essentials", "domain_awareness")):
        await db.role_skills_cache.update_one(
            {"cache_key": cache_key},
            {"$set": {"cache_key": cache_key, "skills": skills, "department": dept, "role": role, "created_at": datetime.utcnow()}},
            upsert=True,
        )

    return {
        "department": dept,
        "role": role,
        "source": "ai_generated",
        **skills,
    }


# ==================== ADMIN: MANUAL ROLE SKILLS ====================

class ManualRoleSkillsRequest(BaseModel):
    department: str
    role: str
    role_skills: List[str] = []
    industry_essentials: List[str] = []
    domain_awareness: List[str] = []


@router.post("/admin/role-skills")
async def set_manual_role_skills(
    request: ManualRoleSkillsRequest,
    current_admin: dict = Depends(require_admin),
):
    """Admin sets manual skill expectations for a department+role combination."""
    from app.core.database import get_db
    db = get_db()
    dept = request.department.strip()
    role = request.role.strip()
    if not dept or not role:
        raise HTTPException(status_code=400, detail="Department and role are required")

    from datetime import datetime
    skills = {
        "role_skills": [s.strip() for s in request.role_skills if s.strip()],
        "industry_essentials": [s.strip() for s in request.industry_essentials if s.strip()],
        "domain_awareness": [s.strip() for s in request.domain_awareness if s.strip()],
    }
    await db.role_benchmarks_manual.update_one(
        {"department": {"$regex": f"^{_re.escape(dept)}$", "$options": "i"}, "role": {"$regex": f"^{_re.escape(role)}$", "$options": "i"}},
        {"$set": {"department": dept, "role": role, "skills": skills, "updated_by": str(current_admin["_id"]), "updated_at": datetime.utcnow()}},
        upsert=True,
    )
    return {"message": f"Skills saved for {role} in {dept}", "skills": skills}


@router.get("/admin/role-skills")
async def list_manual_role_skills(current_admin: dict = Depends(require_admin)):
    """List all manually defined role skill sets."""
    from app.core.database import get_db
    db = get_db()
    docs = await db.role_benchmarks_manual.find().sort("department", 1).to_list(200)
    result = []
    for d in docs:
        d["_id"] = str(d["_id"])
        if hasattr(d.get("updated_at"), "isoformat"):
            d["updated_at"] = d["updated_at"].isoformat()
        result.append(d)
    return {"data": result}


@router.delete("/admin/role-skills/{entry_id}")
async def delete_manual_role_skills(entry_id: str, current_admin: dict = Depends(require_admin)):
    """Delete a manually defined role skill set."""
    from app.core.database import get_db
    from bson import ObjectId
    db = get_db()
    try:
        await db.role_benchmarks_manual.delete_one({"_id": ObjectId(entry_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    return {"message": "Deleted"}


# ==================== STATE PERSISTENCE & DASHBOARD ENDPOINTS ====================
from typing import Optional, List, Dict, Any

class LearningPathPayload(BaseModel):
    active_plan: Optional[Dict[str, Any]] = None
    completed_skills: Optional[List[str]] = None

api_router = APIRouter(prefix="/api", tags=["state"])

@api_router.get("/resume/latest")
async def get_latest_resume(current_user: dict = Depends(require_candidate)):
    """Get the latest uploaded resume for the current user."""
    user_id = str(current_user["_id"])
    resumes = await StorageService.list_resumes(user_id=user_id, limit=1)
    if not resumes:
        raise HTTPException(status_code=404, detail="No resume found")
    resume = resumes[0]
    resume["_id"] = str(resume["_id"])
    return resume

@api_router.get("/analysis/latest")
async def get_latest_analysis(current_user: dict = Depends(require_candidate)):
    """Get the latest analysis result for the current user."""
    user_id = str(current_user["_id"])
    results = await StorageService.list_analysis_results(user_id=user_id, limit=1)
    if not results:
        raise HTTPException(status_code=404, detail="No analysis result found")
    result = results[0]
    result["_id"] = str(result["_id"])
    if result.get("resume_id"):
        result["resume_id"] = str(result["resume_id"])
    if result.get("jd_id"):
        result["jd_id"] = str(result["jd_id"])
    return result

@api_router.get("/learning-path/latest")
async def get_latest_learning_path(current_user: dict = Depends(require_candidate)):
    """Get the latest learning path for the current user."""
    user_id = str(current_user["_id"])
    path = await StorageService.get_learning_path(user_id=user_id)
    if not path:
        return {"user_id": user_id, "active_plan": None, "completed_skills": []}
    path["_id"] = str(path["_id"])
    return path

@api_router.post("/learning-path")
async def save_learning_path(payload: LearningPathPayload, current_user: dict = Depends(require_candidate)):
    """Save or update the learning path for the current user."""
    user_id = str(current_user["_id"])
    existing = await StorageService.get_learning_path(user_id=user_id)
    
    active_plan = payload.active_plan
    completed_skills = payload.completed_skills
    
    if existing:
        if active_plan is None:
            active_plan = existing.get("active_plan")
        if completed_skills is None:
            completed_skills = existing.get("completed_skills", [])
    else:
        if active_plan is None:
            active_plan = {}
        if completed_skills is None:
            completed_skills = []
            
    await StorageService.store_learning_path(
        user_id=user_id,
        active_plan=active_plan,
        completed_skills=completed_skills
    )
    return {"status": "success", "message": "Learning path saved"}

@api_router.get("/dashboard/state")
async def get_dashboard_state(current_user: dict = Depends(require_candidate)):
    """Get aggregated dashboard state for the current user."""
    user_id = str(current_user["_id"])
    
    # 1. Fetch resumes
    resumes = await StorageService.list_resumes(user_id=user_id, limit=20)
    resume_history = []
    for r in resumes:
        resume_history.append({
            "id": str(r["_id"]),
            "filename": r.get("original_filename") or r.get("filename"),
            "date": r.get("uploaded_at").isoformat() if r.get("uploaded_at") else None
        })
        
    # 2. Fetch analysis results
    analyses = await StorageService.list_analysis_results(user_id=user_id, limit=20)
    analysis_history = []
    for a in analyses:
        analysis_history.append({
            "id": str(a["_id"]),
            "score": a.get("final_readiness_score") or 0.0,
            "jobTitle": a.get("jd_title") or "Unknown Position",
            "date": a.get("analyzed_at").isoformat() if a.get("analyzed_at") else None,
            "matched_skills_count": len(a.get("matched_skills") or []),
            "missing_skills_count": len(a.get("missing_skills") or [])
        })
        
    # 3. Fetch interview history
    interviews = await StorageService.list_interview_sessions(user_id=user_id, limit=20)
    interview_history = []
    for i in interviews:
        score = 0.0
        final_report = i.get("final_report")
        if final_report:
            score = final_report.get("total_score") or final_report.get("overall_score") or 0.0
        interview_history.append({
            "session_id": i.get("session_id"),
            "role": i.get("role") or i.get("interview_type") or "Interview",
            "overallScore": score,
            "date": i.get("created_at").isoformat() if i.get("created_at") else None,
            "status": i.get("status")
        })
        
    # 4. Fetch assessment history from SQLite
    assessment_history = []
    try:
        from app.routes.assessment import db_manager
        import json
        learner_data = await asyncio.to_thread(db_manager.export_learner_data, user_id)
        for s in learner_data.get("sessions", []):
            # s is a tuple: (session_id, document_name, questions_data, answers_data, overall_score, time_taken, hints_used, assessment_mode, completed_at)
            try:
                q_len = len(json.loads(s[2])) if s[2] else 5
            except Exception:
                q_len = 5
            
            assessment_history.append({
                "session_id": s[0],
                "topic": s[1] or "Assessment",
                "score": int(s[4]) if s[4] is not None else 0,
                "total": q_len,
                "date": s[8] if isinstance(s[8], str) else (s[8].isoformat() if s[8] else None)
            })
    except Exception as e:
        print(f"Error fetching assessment sessions: {e}")
        
    # 5. Fetch active learning path
    path_doc = await StorageService.get_learning_path(user_id=user_id)
    active_plan = path_doc.get("active_plan") if path_doc else None
    completed_skills = path_doc.get("completed_skills", []) if path_doc else []
    
    # 6. Compute stats/metrics
    completed_interviews = [i for i in interview_history if i.get("status") == "completed"]
    avg_resume_score = sum(a["score"] for a in analysis_history) / len(analysis_history) if analysis_history else 0.0
    latest_score = analysis_history[0]["score"] if analysis_history else 0.0
    
    total_plan_skills = len(analyses[0].get("learning_plan", [])) if (analyses and analyses[0].get("learning_plan")) else 0
    learning_progress = (len(completed_skills) / total_plan_skills * 100) if total_plan_skills > 0 else 0.0
    
    metrics = {
        "avg_resume_score": round(avg_resume_score, 1),
        "total_resumes": len(resume_history),
        "total_interviews": len(completed_interviews),
        "total_assessments": len(assessment_history),
        "overall_readiness_score": round(latest_score, 1),
        "learning_progress": round(learning_progress, 1)
    }
    
    # 7. Skill validation summary (claim -> tested -> verified pipeline)
    from app.core.database import get_db
    db = get_db()
    user_doc = await db.users.find_one(
        {"_id": current_user["_id"]},
        {"skill_status": 1, "extracted_skills": 1, "matching_skills": 1, "missing_skills": 1},
    )
    skill_status = (user_doc or {}).get("skill_status") or {}
    matching_skills = (user_doc or {}).get("matching_skills") or []
    matched_keys = {skill_key(s) for s in matching_skills}
    # Only count claimed skills that actually matter for the candidate's target role —
    # a resume can extract dozens of skills that were never part of any role match.
    # "assessed" = failed a previous validation; still unverified and retryable.
    unverified_skill_count = sum(
        1 for k, v in skill_status.items()
        if v.get("status") in ("claimed", "assessed") and (not matched_keys or k in matched_keys)
    )

    return {
        "resume_history": resume_history,
        "analysis_history": analysis_history,
        "interview_history": interview_history,
        "assessment_history": assessment_history,
        "active_learning_plan": active_plan,
        "completed_skills": completed_skills,
        "metrics": metrics,
        "skill_status": skill_status,
        "unverified_skill_count": unverified_skill_count,
        "extracted_skills": (user_doc or {}).get("extracted_skills") or [],
        "matching_skills": (user_doc or {}).get("matching_skills") or [],
        "missing_skills": (user_doc or {}).get("missing_skills") or [],
    }

