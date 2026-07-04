"""MongoDB storage service for resumes, job descriptions, and analysis results."""

from typing import Optional, List, Dict, Any, Tuple
from bson import ObjectId
from app.core.database import get_db
from app.models.schemas import (
    StoredResume,
    StoredJobDescription,
    StoredAnalysisResult,
    StoredInterviewSession,
)
from datetime import datetime
import re
import os
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
ALLOWED_EXTENSIONS = {".pdf", ".docx"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB


class StorageService:
    """Service for storing and retrieving data from MongoDB."""

    # ==================== RESUME OPERATIONS ====================

    @staticmethod
    async def store_resume(
        filename: str,
        original_filename: str,
        extracted_text: str,
        extracted_data: Dict[str, Any],
        skills: List[str] = None,
        categories: Dict[str, List[str]] = None,
        user_id: Optional[str] = None,
        file_path: Optional[str] = None,
    ) -> str:
        """Store a resume in MongoDB. Returns resume_id."""
        db = get_db()
        resume_doc = {
            "user_id": user_id,
            "filename": filename,
            "original_filename": original_filename,
            "file_path": file_path,
            "extracted_text": extracted_text,
            "extracted_data": extracted_data,
            "skills": skills or [],
            "categories": categories or {},
            "uploaded_at": datetime.utcnow(),
        }
        result = await db.resumes.insert_one(resume_doc)
        return str(result.inserted_id)

    @staticmethod
    async def get_resume(resume_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve a resume by ID."""
        db = get_db()
        try:
            oid = ObjectId(resume_id)
        except Exception:
            return None
        resume = await db.resumes.find_one({"_id": oid})
        return resume

    @staticmethod
    async def list_resumes(user_id: Optional[str] = None, limit: int = 20) -> List[Dict[str, Any]]:
        """List all resumes (optionally filtered by user_id)."""
        db = get_db()
        query = {"user_id": user_id} if user_id else {}
        resumes = await db.resumes.find(query).sort("uploaded_at", -1).limit(limit).to_list(limit)
        return resumes

    @staticmethod
    async def delete_resume(resume_id: str) -> bool:
        """Delete a resume by ID."""
        db = get_db()
        try:
            oid = ObjectId(resume_id)
        except Exception:
            return False
        result = await db.resumes.delete_one({"_id": oid})
        return result.deleted_count > 0

    @staticmethod
    async def update_resume(resume_id: str, update_data: Dict[str, Any]) -> bool:
        """Update resume data."""
        db = get_db()
        try:
            oid = ObjectId(resume_id)
        except Exception:
            return False
        result = await db.resumes.update_one(
            {"_id": oid},
            {"$set": update_data}
        )
        return result.modified_count > 0

    # ==================== JOB DESCRIPTION OPERATIONS ====================

    @staticmethod
    async def store_jd(
        title: str,
        company: str,
        description_text: str,
        skills: List[str] = None,
        categories: Dict[str, List[str]] = None,
        user_id: Optional[str] = None,
        file_path: Optional[str] = None,
    ) -> str:
        """Store a job description in MongoDB. Returns jd_id."""
        db = get_db()
        jd_doc = {
            "user_id": user_id,
            "title": title,
            "company": company,
            "description_text": description_text,
            "file_path": file_path,
            "skills": skills or [],
            "categories": categories or {},
            "created_at": datetime.utcnow(),
        }
        result = await db.job_descriptions.insert_one(jd_doc)
        return str(result.inserted_id)

    @staticmethod
    async def get_jd(jd_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve a job description by ID."""
        db = get_db()
        jd = await db.job_descriptions.find_one({"_id": ObjectId(jd_id)})
        return jd

    @staticmethod
    async def list_jds(user_id: Optional[str] = None, limit: int = 20) -> List[Dict[str, Any]]:
        """List all job descriptions (optionally filtered by user_id)."""
        db = get_db()
        query = {"user_id": user_id} if user_id else {}
        jds = await db.job_descriptions.find(query).sort("created_at", -1).limit(limit).to_list(limit)
        return jds

    @staticmethod
    async def delete_jd(jd_id: str) -> bool:
        """Delete a job description by ID."""
        db = get_db()
        result = await db.job_descriptions.delete_one({"_id": ObjectId(jd_id)})
        return result.deleted_count > 0

    # ==================== ANALYSIS RESULT OPERATIONS ====================

    @staticmethod
    async def store_analysis_result(
        resume_filename: str,
        jd_title: str,
        resume_skills: List[str],
        jd_skills: List[str],
        matched_skills: List[str],
        missing_skills: List[str],
        critical_missing: List[str],
        moderate_missing: List[str],
        optional_missing: List[str],
        score_breakdown: Dict[str, float],
        final_readiness_score: float,
        learning_plan: List[Dict[str, Any]],
        explanation: str,
        score_simulation: List[Dict[str, Any]],
        user_id: Optional[str] = None,
        resume_id: Optional[str] = None,
        jd_id: Optional[str] = None,
        family_matches: Optional[List[Dict[str, Any]]] = None,
        category_matches: Optional[List[Dict[str, Any]]] = None,
        semantic_skill_matches: Optional[List[Dict[str, Any]]] = None,
        soft_matched_skills: Optional[List[Dict[str, Any]]] = None,
        category_coverage: Optional[Dict[str, Any]] = None,
        uncovered_categories: Optional[List[str]] = None,
        soft_skill_gaps: Optional[List[str]] = None,
        learning_plans_status: str = "ready",
    ) -> str:
        """Store analysis result in MongoDB. Returns analysis_id."""
        db = get_db()

        # Convert string IDs to ObjectId if provided
        resume_oid = ObjectId(resume_id) if resume_id else None
        jd_oid = ObjectId(jd_id) if jd_id else None

        analysis_doc = {
            "user_id": user_id,
            "resume_id": resume_oid,
            "jd_id": jd_oid,
            "resume_filename": resume_filename,
            "jd_title": jd_title,
            "resume_skills": resume_skills,
            "jd_skills": jd_skills,
            "matched_skills": matched_skills,
            "family_matches": family_matches or [],
            "category_matches": category_matches or [],
            "semantic_skill_matches": semantic_skill_matches or [],
            "soft_matched_skills": soft_matched_skills or [],
            "missing_skills": missing_skills,
            "category_coverage": category_coverage or {},
            "uncovered_categories": uncovered_categories or [],
            "critical_missing": critical_missing,
            "moderate_missing": moderate_missing,
            "optional_missing": optional_missing,
            "soft_skill_gaps": soft_skill_gaps or [],
            "score_breakdown": score_breakdown,
            "final_readiness_score": final_readiness_score,
            "learning_plan": learning_plan,
            "learning_plans_status": learning_plans_status,
            "explanation": explanation,
            "score_simulation": score_simulation,
            "analyzed_at": datetime.utcnow(),
        }
        result = await db.analysis_results.insert_one(analysis_doc)
        return str(result.inserted_id)

    @staticmethod
    async def get_analysis_result(analysis_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve an analysis result by ID."""
        db = get_db()
        try:
            oid = ObjectId(analysis_id)
        except Exception:
            return None
        analysis = await db.analysis_results.find_one({"_id": oid})
        return analysis

    @staticmethod
    async def list_analysis_results(
        user_id: Optional[str] = None,
        resume_id: Optional[str] = None,
        jd_id: Optional[str] = None,
        limit: int = 20
    ) -> List[Dict[str, Any]]:
        """List analysis results with optional filters."""
        db = get_db()
        query = {}
        
        if user_id:
            query["user_id"] = user_id
        if resume_id:
            query["resume_id"] = ObjectId(resume_id)
        if jd_id:
            query["jd_id"] = ObjectId(jd_id)
        
        results = await db.analysis_results.find(query).sort("analyzed_at", -1).limit(limit).to_list(limit)
        return results

    @staticmethod
    async def delete_analysis_result(analysis_id: str) -> bool:
        """Delete an analysis result by ID."""
        db = get_db()
        result = await db.analysis_results.delete_one({"_id": ObjectId(analysis_id)})
        return result.deleted_count > 0

    # ==================== INTERVIEW SESSION OPERATIONS ====================

    @staticmethod
    async def store_interview_session(
        session_id: str,
        interview_type: str,
        user_id: Optional[str] = None,
        role: Optional[str] = None,
        resume_id: Optional[str] = None,
        mode: str = "text",
        resume_filename: Optional[str] = None,
        max_questions: int = 6,
    ) -> str:
        """Create a new interview session in MongoDB. Returns mongo_id."""
        db = get_db()
        
        resume_oid = ObjectId(resume_id) if resume_id else None
        
        session_doc = {
            "user_id": user_id,
            "session_id": session_id,
            "interview_type": interview_type,
            "role": role,
            "resume_id": resume_oid,
            "mode": mode,
            "resume_filename": resume_filename,
            "resume_summary": "NA",
            "extracted_text": "",
            "current_question": "",
            "current_stage": "intro",
            "questions_asked": 0,
            "max_questions": max_questions,
            "transcript": [],
            "topics_covered": [],
            "last_answer": "",
            "last_question_type": "",
            "status": "in_progress",
            "is_finished": False,
            "final_report": None,
            "created_at": datetime.utcnow(),
            "completed_at": None,
            "interview_state": {},
        }

        result = await db.interview_sessions.insert_one(session_doc)
        return str(result.inserted_id)

    @staticmethod
    async def get_interview_session(session_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve an interview session by session_id."""
        db = get_db()
        session = await db.interview_sessions.find_one({"session_id": session_id})
        return session

    @staticmethod
    async def update_interview_session(session_id: str, update_data: Dict[str, Any]) -> bool:
        """Update interview session data."""
        db = get_db()
        result = await db.interview_sessions.update_one(
            {"session_id": session_id},
            {"$set": update_data}
        )
        return result.modified_count > 0

    @staticmethod
    async def list_interview_sessions(
        user_id: Optional[str] = None,
        status: Optional[str] = None,
        limit: int = 20
    ) -> List[Dict[str, Any]]:
        """List interview sessions with optional filters."""
        db = get_db()
        query = {}
        
        if user_id:
            query["user_id"] = user_id
        if status:
            query["status"] = status
        
        sessions = await db.interview_sessions.find(query).sort("created_at", -1).limit(limit).to_list(limit)
        return sessions

    @staticmethod
    async def delete_interview_session(session_id: str) -> bool:
        """Delete an interview session by session_id."""
        db = get_db()
        result = await db.interview_sessions.delete_one({"session_id": session_id})
        return result.deleted_count > 0

    @staticmethod
    async def mark_interview_completed(session_id: str, final_report: Optional[Dict[str, Any]] = None) -> bool:
        """Mark an interview session as completed."""
        db = get_db()
        update_data = {
            "status": "completed",
            "is_finished": True,
            "completed_at": datetime.utcnow(),
        }
        if final_report:
            update_data["final_report"] = final_report
        
        result = await db.interview_sessions.update_one(
            {"session_id": session_id},
            {"$set": update_data}
        )
        return result.modified_count > 0

    # ==================== LEARNING PATH OPERATIONS ====================

    @staticmethod
    async def store_learning_path(
        user_id: str,
        active_plan: Dict[str, Any],
        completed_skills: List[str],
    ) -> str:
        """Store or update user's active learning path and completed skills."""
        db = get_db()
        doc = {
            "user_id": user_id,
            "active_plan": active_plan,
            "completed_skills": completed_skills,
            "updated_at": datetime.utcnow(),
        }
        await db.learning_paths.update_one(
            {"user_id": user_id},
            {"$set": doc},
            upsert=True
        )
        return user_id

    @staticmethod
    async def get_learning_path(user_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve user's learning path."""
        db = get_db()
        return await db.learning_paths.find_one({"user_id": user_id})

    # ==================== REAL FILE STORAGE ====================

    @staticmethod
    def validate_resume_file(filename: str, content_type: str, file_size: int) -> str:
        """
        Validate resume file. Returns error string or empty string if valid.
        Checks extension, MIME type, and size limit.
        """
        suffix = Path(filename or "").suffix.lower()
        if suffix not in ALLOWED_EXTENSIONS:
            return f"Only PDF and DOCX files are allowed (got {suffix or 'unknown'})"
        if content_type and content_type not in ALLOWED_MIME_TYPES:
            return f"Invalid MIME type: {content_type}"
        if file_size > MAX_FILE_SIZE:
            return f"File too large ({file_size // 1024 // 1024}MB). Max 10MB"
        return ""

    @staticmethod
    def _safe_filename(name: str) -> str:
        """Sanitize filename to prevent path traversal or unsafe characters."""
        name = os.path.basename(name)  # strip directory components
        name = re.sub(r'[^\w.\-]', '_', name)
        return name[:120] or "resume"

    @staticmethod
    async def save_resume_file(
        file_content: bytes,
        user_id: str,
        original_filename: str,
        mime_type: str,
    ) -> Dict[str, Any]:
        """
        Persist resume bytes to organized local storage.
        Path: uploads/resumes/{user_id}/v{N}_{safe_filename}
        Returns dict with file_path, stored_filename, version, file_size.
        """
        safe_name = StorageService._safe_filename(original_filename)
        user_dir = Path("uploads") / "resumes" / user_id
        user_dir.mkdir(parents=True, exist_ok=True)

        # Version = existing resume docs with has_file=True + 1
        db = get_db()
        version = await db.resumes.count_documents({"user_id": user_id, "has_file": True}) + 1

        stored_filename = f"v{version}_{safe_name}"
        file_path = user_dir / stored_filename

        with open(file_path, "wb") as fh:
            fh.write(file_content)

        logger.info("Saved resume file: %s (%d bytes, %s)", file_path, len(file_content), mime_type)
        return {
            "file_path": str(file_path),
            "stored_filename": stored_filename,
            "version": version,
            "file_size": len(file_content),
        }

    @staticmethod
    def build_resume_metadata(
        user_id: str,
        original_filename: str,
        stored_filename: str,
        file_path: str,
        file_size: int,
        mime_type: str,
        version: int,
    ) -> Dict[str, Any]:
        """Build the resume metadata document for MongoDB insertion."""
        return {
            "user_id": user_id,
            "filename": stored_filename,
            "original_filename": original_filename,
            "file_path": file_path,
            "file_size": file_size,
            "mime_type": mime_type,
            "version": version,
            "has_file": True,
            "extracted_text": "",
            "extracted_data": {},
            "skills": [],
            "categories": {},
            "uploaded_at": datetime.utcnow(),
        }

    @staticmethod
    async def list_resume_versions(user_id: str) -> List[Dict[str, Any]]:
        """List all resume uploads for a user, newest first, without heavy text fields."""
        db = get_db()
        cursor = db.resumes.find(
            {"user_id": user_id},
            {"extracted_text": 0, "extracted_data": 0},
        ).sort("uploaded_at", -1).limit(20)
        docs = await cursor.to_list(20)
        result = []
        for d in docs:
            d["_id"] = str(d["_id"])
            if isinstance(d.get("uploaded_at"), datetime):
                d["uploaded_at"] = d["uploaded_at"].isoformat()
            result.append(d)
        return result

    @staticmethod
    async def get_resume_file_path(resume_id: str, user_id: str) -> Optional[str]:
        """
        Return the filesystem path for a resume owned by user_id.
        Returns None if not found, not owned, or file missing.
        """
        if not resume_id or len(resume_id) != 24:
            return None
        db = get_db()
        try:
            doc = await db.resumes.find_one(
                {"_id": ObjectId(resume_id), "user_id": user_id},
                {"file_path": 1},
            )
        except Exception:
            return None
        if not doc:
            return None
        path = doc.get("file_path")
        if path and os.path.exists(path):
            return path
        return None
