from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from typing import List, Dict, Any, Optional
from datetime import datetime
import asyncio
import os
import shutil
import hashlib
import logging
import time
import json as _json
from pathlib import Path
from bson import ObjectId

from app.core.database import get_db
from app.routes.auth import get_current_user, require_admin, require_candidate
from app.services.assessment.engine import (
    AdvancedAssessmentConfig,
    AdvancedQuestionGenerator,
    AdvancedGradingEngine,
    QuestionType,
    DifficultyLevel,
    LearningObjective
)
from app.services.ai_gateway import ai_gateway
from app.services.resume.skill_taxonomy import resolve_skill_targets, skill_key, cluster_codeable_skills
from google.genai import types as genai_types
from collections import defaultdict

router = APIRouter(prefix="/api/admin-exams", tags=["Admin Exams & Bench Progress"])
logger = logging.getLogger(__name__)

# ── Per-question time budgets (minutes) ──
_TIME_PER_QUESTION = {
    "multiple_choice": 1.5,
    "short_answer": 3.0,
    "code_debug": 6.0,
    "coding": 12.0,
}
_MIN_EXAM_MINUTES = 5
_BUFFER_MULTIPLIER = 1.15  # 15 % reading / context-switch buffer


def _calc_time_limit(questions: list) -> int:
    """Auto-calculate exam time limit (minutes) from question types."""
    total = sum(
        _TIME_PER_QUESTION.get(q.get("question_type", ""), 2.0)
        for q in questions
    )
    return max(_MIN_EXAM_MINUTES, round(total * _BUFFER_MULTIPLIER))

# ==================== UTILS ====================

def _save_uploaded_file(file: UploadFile) -> str:
    uploads_dir = Path("uploads")
    uploads_dir.mkdir(exist_ok=True)
    safe_name = Path(file.filename or "upload").name
    file_path = uploads_dir / safe_name
    with file_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return str(file_path)

def _extract_document_content(filepath: str) -> str:
    path = Path(filepath)
    ext = path.suffix.lower()
    content = ""
    
    try:
        if ext == '.pdf':
            import fitz
            doc = fitz.open(filepath)
            for page in doc:
                content += page.get_text()
            doc.close()
        elif ext == '.docx':
            from docx import Document
            doc = Document(filepath)
            for para in doc.paragraphs:
                content += para.text + "\n"
        elif ext == '.pptx':
            from pptx import Presentation
            prs = Presentation(filepath)
            for slide in prs.slides:
                for shape in slide.shapes:
                    if hasattr(shape, "text"):
                        content += shape.text + "\n"
        elif ext == '.txt':
            with open(filepath, 'r', encoding='utf-8') as f:
                content = f.read()
    except Exception as e:
        logger.error(f"Error extracting content in admin router: {e}")
        
    return content

def serialize_mongo_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Helper to convert MongoDB object IDs to strings and format dates"""
    if not doc:
        return doc
    new_doc = {}
    for k, v in doc.items():
        if k == "_id":
            new_doc["id"] = str(v)
        elif isinstance(v, ObjectId):
            new_doc[k] = str(v)
        elif isinstance(v, datetime):
            new_doc[k] = v.isoformat()
        else:
            new_doc[k] = v
    return new_doc

def _multi_tech_rule(technology: str) -> str:
    """If `technology` is a comma-separated list of skills, add a rule requiring
    the generated snippet to exercise all of them together (skill-cluster validation)."""
    techs = [t.strip() for t in technology.split(",") if t.strip()]
    if len(techs) < 2:
        return ""
    return f"\n- The code MUST meaningfully exercise ALL of these technologies together in one cohesive snippet: {', '.join(techs)}"


def _ai_questions(prompt: str, task_type: str, attempts: int = 2) -> list:
    """Call the AI gateway expecting a {"questions": [...]} JSON response.
    Retries on provider failure or unparseable output instead of silently
    dropping the question — returns [] only after all attempts fail."""
    for attempt in range(1, attempts + 1):
        result = ai_gateway.generate_content_sync(
            prompt=prompt,
            user_id="system",
            task_type=task_type,
            config=genai_types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.7,
            ),
        )
        if result.get("fallback") or result.get("error"):
            logger.warning("[QUESTION_GEN] task=%s attempt=%d/%d provider_failure=%s",
                           task_type, attempt, attempts, result.get("error", "fallback"))
            continue
        raw = result.get("text", "")
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1].rsplit("```", 1)[0]
        try:
            questions = _json.loads(raw).get("questions", [])
        except Exception as e:
            logger.warning("[QUESTION_GEN] task=%s attempt=%d/%d unparseable_json=%s",
                           task_type, attempt, attempts, e)
            continue
        if questions:
            return questions
        logger.warning("[QUESTION_GEN] task=%s attempt=%d/%d empty_questions", task_type, attempt, attempts)
    logger.error("[QUESTION_GEN] task=%s all %d attempts failed — question(s) dropped", task_type, attempts)
    return []


def _generate_code_debug_questions(technology: str, topic: str, count: int, difficulty: str) -> list:
    """Generate code debug questions using AI — returns list of question dicts."""
    prompt = f"""Generate exactly {count} code debugging challenge(s) for the technology "{technology}" on the topic "{topic}".
Difficulty level: {difficulty}.

For each challenge, write a realistic code snippet (15-40 lines) that contains exactly ONE bug.
The bug type should match difficulty:
- beginner: syntax errors, typos, wrong variable names, missing returns
- intermediate: logic errors, off-by-one, wrong condition, incorrect operator
- advanced: edge cases, null handling, concurrency issues, security vulnerabilities{_multi_tech_rule(technology)}

Return a JSON object with this exact structure:
{{
  "questions": [
    {{
      "question_text": "Find and fix the bug in the following {technology} code that [brief description of what the code should do]",
      "buggy_code": "the complete code WITH the bug (use \\n for newlines)",
      "correct_code": "the complete code WITH the bug fixed (use \\n for newlines)",
      "bug_line": 5,
      "bug_description": "brief explanation of what the bug is and why it causes issues",
      "language": "<language name for syntax highlighting: python, java, typescript, javascript, sql, csharp, go, rust, ruby, php, kotlin, swift, html, css, shell, yaml, xml, plaintext>",
      "knowledge_area": "<specific sub-topic within {topic}>",
      "difficulty_level": "{difficulty}",
      "hint": "a subtle hint that guides without revealing the answer",
      "explanation": "detailed explanation of the bug, why the fix works, and the concept being tested",
      "tags": ["relevant", "tags"]
    }}
  ]
}}

IMPORTANT RULES:
- Each buggy_code must be complete, realistic, runnable code — not fragments
- The bug must be exactly ONE specific issue, not multiple bugs
- The correct_code must fix ONLY the bug, keeping everything else identical
- Each question should cover a different knowledge area within {topic}
- bug_line is the 1-indexed line number where the bug exists
- Use \\n for newlines in code strings (valid JSON)
- The "language" field must be a valid Monaco editor language identifier"""

    try:
        questions = _ai_questions(prompt, "code_debug_gen")

        formatted = []
        for q in questions:
            qid = hashlib.md5(f"{q.get('buggy_code','')}{time.time()}".encode()).hexdigest()[:8]
            formatted.append({
                "question_id": qid,
                "question_text": q.get("question_text", f"Find and fix the bug in this {technology} code"),
                "question_type": "code_debug",
                "correct_answer": q.get("correct_code", ""),
                "options": None,
                "hint": q.get("hint", ""),
                "explanation": q.get("explanation", ""),
                "difficulty_level": difficulty,
                "learning_objective": "apply",
                "knowledge_area": q.get("knowledge_area", topic),
                "estimated_time_seconds": 180,
                "tags": q.get("tags", []),
                "buggy_code": q.get("buggy_code", ""),
                "correct_code": q.get("correct_code", ""),
                "bug_line": q.get("bug_line", 1),
                "bug_description": q.get("bug_description", ""),
                "language": q.get("language", "plaintext"),
                "technology": technology,
            })
        return formatted

    except Exception as e:
        logger.error(f"Error generating code debug questions: {e}")
        return []


def _generate_coding_questions(technology: str, topic: str, count: int, difficulty: str) -> list:
    """Generate coding (write-from-scratch) questions using AI."""
    prompt = f"""Generate exactly {count} coding challenge(s) for the technology "{technology}" on the topic "{topic}".
Difficulty level: {difficulty}.

Each challenge should ask the candidate to write a complete function or code block from scratch.
Match difficulty:
- beginner: simple utility functions, basic loops, string manipulation
- intermediate: data structures, algorithms, API handlers, class design
- advanced: complex algorithms, system design snippets, optimization problems{_multi_tech_rule(technology)}

Return a JSON object with this exact structure:
{{
  "questions": [
    {{
      "question_text": "Write a {technology} function/code that [clear problem description with input/output examples]",
      "starter_code": "minimal boilerplate or function signature that the candidate starts with (use \\n for newlines)",
      "correct_code": "a complete, correct reference solution (use \\n for newlines)",
      "test_cases": "Example:\\nInput: [1, 2, 3] → Output: 6\\nInput: [] → Output: 0",
      "language": "<language for syntax highlighting: python, java, typescript, javascript, sql, csharp, go, rust, ruby, php, kotlin, swift, html, css, shell, yaml, xml, plaintext>",
      "knowledge_area": "<specific sub-topic within {topic}>",
      "difficulty_level": "{difficulty}",
      "hint": "a subtle hint that guides without giving the solution",
      "explanation": "walkthrough of the correct approach and why it works",
      "tags": ["relevant", "tags"]
    }}
  ]
}}

IMPORTANT RULES:
- question_text must clearly describe what to build, with input/output examples
- starter_code should be a minimal skeleton (function signature + placeholder comment)
- correct_code must be a complete, working solution
- Each question should cover a different knowledge area within {topic}
- Use \\n for newlines in code strings (valid JSON)
- The "language" field must be a valid Monaco editor language identifier"""

    try:
        questions = _ai_questions(prompt, "coding_question_gen")

        formatted = []
        for q in questions:
            qid = hashlib.md5(f"{q.get('correct_code','')}{time.time()}".encode()).hexdigest()[:8]
            formatted.append({
                "question_id": qid,
                "question_text": q.get("question_text", f"Write {technology} code for the given problem"),
                "question_type": "coding",
                "correct_answer": q.get("correct_code", ""),
                "options": None,
                "hint": q.get("hint", ""),
                "explanation": q.get("explanation", ""),
                "difficulty_level": difficulty,
                "learning_objective": "apply",
                "knowledge_area": q.get("knowledge_area", topic),
                "estimated_time_seconds": 300,
                "tags": q.get("tags", []),
                "starter_code": q.get("starter_code", ""),
                "correct_code": q.get("correct_code", ""),
                "test_cases": q.get("test_cases", ""),
                "language": q.get("language", "plaintext"),
                "technology": technology,
            })
        return formatted

    except Exception as e:
        logger.error(f"Error generating coding questions: {e}")
        return []


def _generate_skill_mcqs(skills: list, difficulty: str = "intermediate") -> list:
    """Generate exactly one multiple-choice question per skill, each tagged to
    that exact skill — used to give broad MCQ coverage of a candidate's whole
    claimed-skill list without letting them pick the question count."""
    if not skills:
        return []
    skills_list = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(skills))
    prompt = f"""Generate exactly {len(skills)} multiple-choice questions — ONE question per skill, in the same order as this list:
{skills_list}

Difficulty level: {difficulty}.

Return a JSON object with this exact structure:
{{
  "questions": [
    {{
      "skill": "<exact skill name copied from the list above>",
      "question_text": "a practical, applied question testing real understanding of that skill (not trivia)",
      "options": ["option A", "option B", "option C", "option D"],
      "correct_answer": "<the exact text of the correct option, copied verbatim from options>",
      "explanation": "why the correct answer is right and the others are wrong",
      "hint": "a subtle hint that guides without revealing the answer"
    }}
  ]
}}

IMPORTANT RULES:
- Produce exactly {len(skills)} questions, one per skill, in the same order as the list
- options must contain exactly 4 choices with only one correct
- correct_answer must exactly match one of the strings in options"""

    try:
        questions = _ai_questions(prompt, "skill_mcq_gen")

        formatted = []
        for i, q in enumerate(questions):
            skill_name = q.get("skill") or (skills[i] if i < len(skills) else "")
            qid = hashlib.md5(f"{skill_name}{q.get('question_text','')}{time.time()}".encode()).hexdigest()[:8]
            formatted.append({
                "question_id": qid,
                "question_text": q.get("question_text", f"Question about {skill_name}"),
                "question_type": "multiple_choice",
                "correct_answer": q.get("correct_answer", ""),
                "options": q.get("options", []),
                "hint": q.get("hint", ""),
                "explanation": q.get("explanation", ""),
                "difficulty_level": difficulty,
                "learning_objective": "understand",
                "knowledge_area": skill_name,
                "estimated_time_seconds": 90,
                "tags": [skill_name],
                "skill_keys": [skill_key(skill_name)],
            })
        return formatted

    except Exception as e:
        logger.error(f"Error generating skill MCQs: {e}")
        return []


# ==================== MANAGER EXAM CREATION ====================

@router.post("/exams/create")
async def create_company_exam(
    title: str = Form(...),
    topic: str = Form(...),
    description: str = Form(...),
    mcq_count: int = Form(5),
    saq_count: int = Form(2),
    document: UploadFile = File(None),
    raw_text: str = Form(None),
    current_admin: dict = Depends(require_admin)
):
    """
    Creates a customized organization exam.
    Managers can either upload a PDF/DOCX or input text directly.
    Gemini is used to generate adaptive, high-quality questions.
    """
    try:
        content = topic or title
        filename = "raw_input.txt"

        if document:
            filename = document.filename
            filepath = _save_uploaded_file(document)
            extracted = _extract_document_content(filepath)
            if extracted and not extracted.isspace():
                content = extracted
        elif raw_text:
            content = raw_text

        # Configure the question generator
        cfg = AdvancedAssessmentConfig(
            mcq_count=mcq_count,
            saq_count=saq_count,
            essay_count=0,
            true_false_count=0,
            fill_blank_count=0
        )
        generator = AdvancedQuestionGenerator(cfg)
        
        # Establish question distribution (e.g. mix of difficulty levels and bloom objectives)
        distribution = {
            (DifficultyLevel.BEGINNER, QuestionType.MCQ, LearningObjective.REMEMBER): max(1, mcq_count // 3),
            (DifficultyLevel.INTERMEDIATE, QuestionType.MCQ, LearningObjective.UNDERSTAND): max(1, mcq_count // 3),
            (DifficultyLevel.ADVANCED, QuestionType.MCQ, LearningObjective.APPLY): max(1, mcq_count - (mcq_count // 3) * 2),
        }
        if saq_count > 0:
            distribution[(DifficultyLevel.INTERMEDIATE, QuestionType.SAQ, LearningObjective.APPLY)] = saq_count
            
        logger.info(f"Generating custom exam questions via Gemini. Dist: {distribution}")
        questions = generator.generate_batched_questions(content, distribution)
        
        if not questions:
            raise HTTPException(status_code=500, detail="Gemini failed to generate questions. Verify API key and document content.")
        
        # Format questions for MongoDB
        formatted_questions = []
        for q in questions:
            formatted_questions.append({
                "question_id": q.question_id,
                "question_text": q.question_text,
                "question_type": q.question_type.value,
                "correct_answer": q.correct_answer,
                "options": q.options,
                "hint": q.hint,
                "explanation": q.explanation,
                "difficulty_level": q.difficulty_level.name.lower(),
                "learning_objective": q.learning_objective.name.lower(),
                "knowledge_area": q.knowledge_area or topic,
                "estimated_time_seconds": q.estimated_time_seconds,
                "tags": q.tags
            })
            
        # Save custom exam to MongoDB
        db = get_db()
        exam_doc = {
            "title": title,
            "topic": topic,
            "description": description,
            "questions": formatted_questions,
            "time_limit_minutes": _calc_time_limit(formatted_questions),
            "created_by": str(current_admin["_id"]),
            "created_by_name": current_admin.get("full_name", "Manager"),
            "created_at": datetime.utcnow(),
            "source_filename": filename,
            "active": True
        }

        result = await db["company_exams"].insert_one(exam_doc)
        exam_doc["_id"] = result.inserted_id
        
        logger.info(f"Custom company exam '{title}' created successfully by admin {current_admin['full_name']}")
        return {"status": "success", "exam": serialize_mongo_doc(exam_doc)}
        
    except Exception as e:
        logger.error(f"Error creating company exam: {e}")
        raise HTTPException(status_code=500, detail="Error creating company exam")

@router.get("/exams")
async def list_company_exams(current_user: dict = Depends(require_candidate)):
    """List all custom organizational exams."""
    db = get_db()
    cursor = db["company_exams"].find({"active": True, "source": {"$ne": "self_service"}}).sort("created_at", -1)
    exams = await cursor.to_list(100)
    return [serialize_mongo_doc(e) for e in exams]


@router.post("/exams")
async def create_company_exam_alias(
    title: str = Form(...),
    topic: str = Form(...),
    description: str = Form(...),
    difficulty: str = Form("intermediate"),
    mcq_count: int = Form(5),
    saq_count: int = Form(0),
    code_debug_count: int = Form(0),
    coding_count: int = Form(0),
    technology: str = Form(""),
    document: UploadFile = File(None),
    raw_text: str = Form(None),
    current_admin: dict = Depends(require_admin)
):
    """POST /exams — creates exam with MCQ, SAQ, Code Debug, and/or Coding questions."""
    need_text_questions = mcq_count > 0 or saq_count > 0
    need_code_debug = code_debug_count > 0 and technology.strip()
    need_coding = coding_count > 0 and technology.strip()

    content = topic or title
    filename = "raw_input.txt"
    if document:
        filename = document.filename
        filepath = _save_uploaded_file(document)
        extracted = _extract_document_content(filepath)
        if extracted and not extracted.isspace():
            content = extracted
    elif raw_text:
        content = raw_text

    if not need_text_questions and not need_code_debug and not need_coding:
        raise HTTPException(status_code=400, detail="Set at least one question type count > 0.")

    formatted_questions = []

    # Generate MCQ/SAQ questions if needed
    if need_text_questions and content:
        cfg = AdvancedAssessmentConfig(mcq_count=mcq_count, saq_count=saq_count, essay_count=0, true_false_count=0, fill_blank_count=0)
        generator = AdvancedQuestionGenerator(cfg)
        diff_map = {"beginner": DifficultyLevel.BEGINNER, "intermediate": DifficultyLevel.INTERMEDIATE, "advanced": DifficultyLevel.ADVANCED}
        diff_level = diff_map.get(difficulty, DifficultyLevel.INTERMEDIATE)
        distribution = {}
        if mcq_count > 0:
            distribution[(diff_level, QuestionType.MCQ, LearningObjective.UNDERSTAND)] = mcq_count
        if saq_count > 0:
            distribution[(diff_level, QuestionType.SAQ, LearningObjective.APPLY)] = saq_count

        questions = generator.generate_batched_questions(content, distribution)
        if not questions and not need_code_debug:
            raise HTTPException(status_code=500, detail="Failed to generate questions.")

        for q in (questions or []):
            formatted_questions.append({
                "question_id": q.question_id, "question_text": q.question_text,
                "question_type": q.question_type.value, "correct_answer": q.correct_answer,
                "options": q.options, "hint": q.hint, "explanation": q.explanation,
                "difficulty_level": q.difficulty_level.name.lower(),
                "learning_objective": q.learning_objective.name.lower(),
                "knowledge_area": q.knowledge_area or topic,
                "estimated_time_seconds": q.estimated_time_seconds, "tags": q.tags
            })

    # Generate Code Debug questions if needed
    if need_code_debug:
        code_questions = _generate_code_debug_questions(
            technology=technology.strip(),
            topic=topic,
            count=code_debug_count,
            difficulty=difficulty,
        )
        if not code_questions and not formatted_questions and not need_coding:
            raise HTTPException(status_code=500, detail="Failed to generate code debug questions.")
        formatted_questions.extend(code_questions)

    # Generate Coding (write-from-scratch) questions if needed
    if need_coding:
        coding_questions = _generate_coding_questions(
            technology=technology.strip(),
            topic=topic,
            count=coding_count,
            difficulty=difficulty,
        )
        if not coding_questions and not formatted_questions:
            raise HTTPException(status_code=500, detail="Failed to generate coding questions.")
        formatted_questions.extend(coding_questions)

    if not formatted_questions:
        raise HTTPException(status_code=500, detail="No questions could be generated.")

    db = get_db()
    exam_doc = {
        "title": title, "topic": topic, "description": description,
        "difficulty": difficulty,
        "technology": technology.strip() if technology.strip() else None,
        "questions": formatted_questions,
        "time_limit_minutes": _calc_time_limit(formatted_questions),
        "created_by": str(current_admin["_id"]),
        "created_by_name": current_admin.get("full_name", "Admin"),
        "created_at": datetime.utcnow(),
        "source_filename": filename, "active": True
    }
    result = await db["company_exams"].insert_one(exam_doc)
    exam_doc["_id"] = result.inserted_id
    return {"status": "success", "exam": serialize_mongo_doc(exam_doc)}


@router.post("/exams/{exam_id}/assign")
async def assign_exam(
    exam_id: str,
    mode: str = Form("all", description="'all' | 'department' | 'skills' | 'users'"),
    department: Optional[str] = Form(None, description="Department name for department mode"),
    skill_tags: Optional[str] = Form(None, description="Comma-separated skill names for skills mode"),
    user_ids: Optional[str] = Form(None, description="Comma-separated user IDs for users mode"),
    assign_to: str = Form("all", description="Legacy: 'all' or comma-separated user IDs"),
    deadline: Optional[str] = Form(None, description="ISO date string for deadline, e.g. 2025-06-30"),
    current_admin: dict = Depends(require_admin)
):
    """Assign an exam using one of 4 targeting modes: all, department, skills, or specific users."""
    try:
        exam_oid = ObjectId(exam_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid exam ID")

    deadline_dt: Optional[datetime] = None
    if deadline:
        try:
            deadline_dt = datetime.fromisoformat(deadline.replace("Z", "+00:00")).replace(tzinfo=None)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid deadline format. Use ISO date string.")

    db = get_db()
    exam = await db["company_exams"].find_one({"_id": exam_oid, "active": True})
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    # ── Resolve target users based on mode ──
    base_filter = {"role": "candidate", "is_active": True}

    if mode == "department" and department:
        dept_names = [d.strip() for d in department.split(",") if d.strip()]
        dept_docs = await db["departments"].find({"name": {"$in": dept_names}}).to_list(100)
        dept_ids = [str(d["_id"]) for d in dept_docs]
        if dept_ids:
            cursor = db["users"].find({**base_filter, "department_id": {"$in": dept_ids}})
        else:
            cursor = db["users"].find({**base_filter, "department": {"$in": dept_names}})
        target_users = await cursor.to_list(500)

    elif mode == "skills" and skill_tags:
        tags = [t.strip() for t in skill_tags.split(",") if t.strip()]
        skill_filters = [{"skills": {"$regex": t, "$options": "i"}} for t in tags]
        cursor = db["users"].find({**base_filter, "$or": skill_filters})
        target_users = await cursor.to_list(500)

    elif mode == "users" and user_ids:
        ids = [uid.strip() for uid in user_ids.split(",") if uid.strip()]
        oids = []
        for uid in ids:
            try:
                oids.append(ObjectId(uid))
            except Exception:
                pass
        target_users = await db["users"].find({"_id": {"$in": oids}}).to_list(200) if oids else []

    else:
        # "all" mode or legacy fallback
        if assign_to != "all" and mode == "all":
            # Legacy: assign_to contains comma-sep IDs
            ids = [uid.strip() for uid in assign_to.split(",") if uid.strip()]
            oids = []
            for uid in ids:
                try:
                    oids.append(ObjectId(uid))
                except Exception:
                    pass
            target_users = await db["users"].find({"_id": {"$in": oids}}).to_list(200) if oids else []
        else:
            cursor = db["users"].find(base_filter)
            target_users = await cursor.to_list(500)

    if not target_users:
        raise HTTPException(status_code=400, detail="No valid users found for the selected targeting mode")

    # ── Batch dedup: fetch all existing assignments for this exam in one query ──
    now = datetime.utcnow()
    existing_cursor = db["exam_assignments"].find({"exam_id": exam_id}, {"user_id": 1})
    already_assigned = {doc["user_id"] async for doc in existing_cursor}

    new_assignments = []
    new_notifications = []
    deadline_notice = f" Deadline: {deadline_dt.strftime('%b %d, %Y')}." if deadline_dt else ""

    for user in target_users:
        user_id_str = str(user["_id"])
        if user_id_str in already_assigned:
            continue
        new_assignments.append({
            "exam_id": exam_id,
            "exam_title": exam.get("title"),
            "user_id": user_id_str,
            "user_name": user.get("full_name"),
            "user_email": user.get("email"),
            "assigned_by": str(current_admin["_id"]),
            "assigned_by_name": current_admin.get("full_name", "Admin"),
            "assigned_at": now,
            "deadline": deadline_dt,
            "status": "pending",
            "score": None,
            "submitted_at": None,
            "assignment_mode": mode,
        })
        new_notifications.append({
            "user_id": user_id_str,
            "type": "exam_assigned",
            "category": "exams",
            "priority": "high",
            "title": "New Exam Assigned",
            "message": f"You have been assigned: \"{exam.get('title')}\".{deadline_notice} Complete it at your earliest convenience.",
            "read": False,
            "created_at": now,
            "action_url": "/exams",
            "dedup_key": f"exam_assigned:{user_id_str}:{exam_id}",
            "metadata": {"exam_id": exam_id, "exam_title": exam.get("title")},
        })

    assigned_count = len(new_assignments)
    if new_assignments:
        await db["exam_assignments"].insert_many(new_assignments)
    if new_notifications:
        await db["notifications"].insert_many(new_notifications)

    # Audit log
    await db["audit_logs"].insert_one({
        "admin_id": str(current_admin["_id"]),
        "action": "EXAM_ASSIGN",
        "target_type": "EXAM",
        "target_id": exam_id,
        "details": {"mode": mode, "assigned_count": assigned_count, "total_targets": len(target_users)},
        "timestamp": now,
    })

    logger.info(f"Exam '{exam.get('title')}' assigned to {assigned_count} users via mode={mode} by {current_admin.get('full_name')}")
    return {"status": "success", "assigned": assigned_count, "total_targets": len(target_users), "skipped": len(target_users) - assigned_count}


@router.get("/assigned-exams")
async def get_assigned_exams(_: dict = Depends(require_admin)):
    """Get all exam assignments with completion status."""
    db = get_db()
    cursor = db["exam_assignments"].find().sort("assigned_at", -1)
    assignments = await cursor.to_list(500)
    return [serialize_mongo_doc(a) for a in assignments]


@router.get("/assigned-exams/{assignment_id}/result")
async def get_assignment_result(assignment_id: str, _: dict = Depends(require_admin)):
    """Return the result_summary for a completed assignment (admin view)."""
    db = get_db()
    try:
        oid = ObjectId(assignment_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid assignment id")
    doc = await db["exam_assignments"].find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return {
        "assignment_id": assignment_id,
        "user_name":     doc.get("user_name"),
        "exam_title":    doc.get("exam_title"),
        "score":         doc.get("score"),
        "status":        doc.get("status"),
        "submitted_at":  doc.get("submitted_at"),
        "result_summary": doc.get("result_summary"),  # None for old submissions
    }


@router.get("/assigned-exams/by-exam/{exam_id}")
async def get_exam_assignments(exam_id: str, _: dict = Depends(require_admin)):
    """Get assignment status for a specific exam — who received, attempted, missed."""
    db = get_db()
    cursor = db["exam_assignments"].find({"exam_id": exam_id}).sort("assigned_at", -1)
    assignments = await cursor.to_list(200)
    attempted = [a for a in assignments if a.get("status") == "completed"]
    pending = [a for a in assignments if a.get("status") == "pending"]
    return {
        "total_assigned": len(assignments),
        "attempted": len(attempted),
        "missed": len(pending),
        "assignments": [serialize_mongo_doc(a) for a in assignments],
    }


@router.get("/candidate/company-exam-assignments")
async def get_candidate_exam_assignments(current_user: dict = Depends(require_candidate)):
    """Return all exams assigned to the current candidate with status (pending/completed/overdue)."""
    db = get_db()
    user_id_str = str(current_user["_id"])
    cursor = db["exam_assignments"].find({"user_id": user_id_str}).sort("assigned_at", -1)
    assignments = await cursor.to_list(100)
    now = datetime.utcnow()
    result = []
    for a in assignments:
        doc = serialize_mongo_doc(a)
        # Serialize deadline if present
        raw_deadline = a.get("deadline")
        if isinstance(raw_deadline, datetime):
            doc["deadline"] = raw_deadline.isoformat()
            # Compute overdue status for pending assignments
            if doc.get("status") == "pending" and raw_deadline < now:
                doc["status"] = "overdue"
        # Attach question count + metadata from the exam doc
        try:
            exam = await db["company_exams"].find_one({"_id": ObjectId(doc["exam_id"])}, {"questions": 1, "topic": 1, "description": 1, "time_limit_minutes": 1})
            if exam:
                doc["question_count"] = len(exam.get("questions", []))
                doc["topic"] = exam.get("topic", "")
                doc["description"] = exam.get("description", "")
                doc["time_limit_minutes"] = exam.get("time_limit_minutes") or _calc_time_limit(exam.get("questions", []))
        except Exception:
            doc["question_count"] = 0
        result.append(doc)
    return result


@router.post("/candidate/company-exams/{exam_id}/start")
async def start_assigned_exam(exam_id: str, current_user: dict = Depends(require_candidate)):
    """Get exam questions for a candidate to take — only if assigned."""
    try:
        oid = ObjectId(exam_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid exam ID")

    db = get_db()
    user_id_str = str(current_user["_id"])

    # Verify the candidate has an assignment for this exam
    assignment = await db["exam_assignments"].find_one({"exam_id": exam_id, "user_id": user_id_str})
    if not assignment:
        raise HTTPException(status_code=403, detail="You are not assigned to this exam")

    exam = await db["company_exams"].find_one({"_id": oid, "active": True})
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found or no longer active")

    # Record server-side start time on the assignment
    started_at = datetime.utcnow()
    await db["exam_assignments"].update_one(
        {"exam_id": exam_id, "user_id": user_id_str},
        {"$set": {"started_at": started_at}},
    )

    serialized = serialize_mongo_doc(exam)
    serialized["questions"] = exam.get("questions", [])
    serialized["started_at"] = started_at.isoformat()
    serialized["time_limit_minutes"] = exam.get("time_limit_minutes") or _calc_time_limit(exam.get("questions", []))
    return serialized


@router.delete("/exams/{exam_id}")
async def delete_company_exam(exam_id: str, current_admin: dict = Depends(require_admin)):
    """Delete (deactivate) a custom company exam."""
    db = get_db()
    res = await db["company_exams"].update_one(
        {"_id": ObjectId(exam_id)},
        {"$set": {"active": False}}
    )
    if res.modified_count == 0:
        raise HTTPException(status_code=404, detail="Exam not found or already deleted.")
    return {"status": "success", "message": "Exam deleted successfully"}


@router.get("/exams/analytics")
async def get_exam_analytics(_: dict = Depends(require_admin)):
    """Per-exam analytics: assigned count, completed, avg score, completion rate."""
    db = get_db()
    exams = await db["company_exams"].find(
        {"active": True, "source": {"$ne": "self_service"}}
    ).sort("created_at", -1).to_list(100)
    result = []
    for exam in exams:
        exam_id_str = str(exam["_id"])
        assignments = await db["exam_assignments"].find({"exam_id": exam_id_str}).to_list(500)
        total    = len(assignments)
        done     = [a for a in assignments if a.get("status") == "completed"]
        pending  = [a for a in assignments if a.get("status") in ("pending", "overdue")]
        overdue  = [a for a in assignments if a.get("status") == "overdue"]
        scores   = [a["score"] for a in done if a.get("score") is not None]
        avg_score = round(sum(scores) / len(scores), 1) if scores else None
        completion_rate = round(len(done) / total * 100) if total else 0
        result.append({
            "id": exam_id_str,
            "title": exam.get("title", ""),
            "topic": exam.get("topic", ""),
            "difficulty": exam.get("difficulty", "intermediate"),
            "created_at": exam.get("created_at").isoformat() if isinstance(exam.get("created_at"), datetime) else None,
            "created_by_name": exam.get("created_by_name", ""),
            "total_assigned": total,
            "total_completed": len(done),
            "total_pending": len(pending),
            "total_overdue": len(overdue),
            "avg_score": avg_score,
            "completion_rate": completion_rate,
            "question_count": len(exam.get("questions", [])),
        })
    return result


@router.get("/exams/{exam_id}/detail")
async def get_exam_detail(exam_id: str, _: dict = Depends(require_admin)):
    """Full exam details + all assignment statuses."""
    try:
        oid = ObjectId(exam_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid exam ID")
    db = get_db()
    exam = await db["company_exams"].find_one({"_id": oid})
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    assignments = await db["exam_assignments"].find({"exam_id": exam_id}).sort("assigned_at", -1).to_list(500)
    done_assignments = [a for a in assignments if a.get("status") == "completed"]
    scores = [a["score"] for a in done_assignments if a.get("score") is not None]
    return {
        "exam": serialize_mongo_doc(exam),
        "analytics": {
            "total_assigned": len(assignments),
            "total_completed": len(done_assignments),
            "avg_score": round(sum(scores) / len(scores), 1) if scores else None,
            "completion_rate": round(len(done_assignments) / len(assignments) * 100) if assignments else 0,
        },
        "assignments": [serialize_mongo_doc(a) for a in assignments],
    }


# ==================== BENCH EMPLOYEE CAPABILITY MONITOR ====================

# ==================== MANAGER LEARNING ASSIGNMENTS ====================

@router.post("/assign")
async def create_assignment(
    user_id: str = Form(...),
    assignment_type: str = Form(...), # "task" | "course" | "exam"
    title: str = Form(...),
    description: str = Form(...),
    resource_id: str = Form(None), # Optional reference to a company exam
    current_admin: dict = Depends(require_admin)
):
    """Admin assigns a learning task, course, or custom exam to a bench employee."""
    db = get_db()

    # Verify employee exists
    try:
        user = await db["users"].find_one({"_id": ObjectId(user_id)})
    except Exception:
        user = None
    if not user:
        raise HTTPException(status_code=404, detail="Employee not found")
        
    assignment_doc = {
        "admin_id": str(current_admin["_id"]),
        "admin_name": current_admin.get("full_name", "Manager"),
        "user_id": user_id,
        "user_name": user.get("full_name"),
        "type": assignment_type,
        "title": title,
        "description": description,
        "resource_id": resource_id,
        "status": "pending",
        "assigned_at": datetime.utcnow(),
        "completed_at": None,
        "score": None,
        "notes": ""
    }
    
    result = await db["admin_assignments"].insert_one(assignment_doc)
    assignment_doc["_id"] = result.inserted_id
    
    logger.info(f"Assigned {assignment_type} '{title}' to employee {user['full_name']} by manager {current_admin['full_name']}")
    return {"status": "success", "assignment": serialize_mongo_doc(assignment_doc)}

@router.get("/assignments")
async def list_all_assignments(current_admin: dict = Depends(require_admin)):
    """List all organizational assignments."""
    db = get_db()
    cursor = db["admin_assignments"].find().sort("assigned_at", -1)
    assignments = await cursor.to_list(200)
    return [serialize_mongo_doc(a) for a in assignments]

# ==================== CANDIDATE (EMPLOYEE) ASSIGNMENTS & PROGRESS ====================

@router.get("/candidate/assignments")
async def list_candidate_assignments(current_user: dict = Depends(require_candidate)):
    """Get active and completed tasks assigned specifically to the logged-in candidate."""
    db = get_db()
    cursor = db["admin_assignments"].find({"user_id": str(current_user["_id"])}).sort("assigned_at", -1)
    assignments = await cursor.to_list(100)
    return [serialize_mongo_doc(a) for a in assignments]

@router.post("/candidate/assignments/{assignment_id}/complete")
async def complete_assignment(
    assignment_id: str,
    notes: Dict[str, str],
    current_user: dict = Depends(require_candidate)
):
    """Mark a self-learn course/task as complete, log notes, and award XP."""
    db = get_db()
    user_id_str = str(current_user["_id"])
    completion_notes = notes.get("notes", "Completed learning activity.")

    try:
        oid = ObjectId(assignment_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid assignment ID")

    # Primary: course_assignments (written by admin-learning assign flow)
    assignment = await db["course_assignments"].find_one({"_id": oid, "user_id": user_id_str})
    if assignment:
        await db["course_assignments"].update_one(
            {"_id": oid},
            {"$set": {
                "status": "completed",
                "progress": 100,
                "completed_at": datetime.utcnow(),
                "notes": completion_notes,
            }},
        )
        xp_award = 300 if assignment.get("category") in ("course", "certification") else 150
        await db["users"].update_one({"_id": current_user["_id"]}, {"$inc": {"xp": xp_award}})
        return {"status": "success", "message": f"Course completed! Awarded {xp_award} XP.", "xp_gained": xp_award}

    # Fallback: admin_assignments (legacy collection)
    assignment = await db["admin_assignments"].find_one({"_id": oid, "user_id": user_id_str})
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found or does not belong to you.")
    await db["admin_assignments"].update_one(
        {"_id": oid},
        {"$set": {"status": "completed", "completed_at": datetime.utcnow(), "notes": completion_notes}},
    )
    xp_award = 300 if assignment.get("type") == "course" else 150
    await db["users"].update_one({"_id": current_user["_id"]}, {"$inc": {"xp": xp_award}})
    return {"status": "success", "message": f"Task completed! Awarded {xp_award} XP.", "xp_gained": xp_award}


# ==================== SELF-SERVICE SKILL VALIDATION ====================

_SS_MCQ_CAP = 15
_SS_DEBUG_CLUSTER_CAP = 3
_SS_CODING_CLUSTER_CAP = 3


@router.post("/candidate/validate-skills")
async def request_skill_validation(current_user: dict = Depends(require_candidate)):
    """
    Self-service skill validation: auto-generates ONE exam covering the candidate's
    currently claimed (unverified) skills that actually matter for their target role
    — MCQs for broad coverage, plus combined debug/coding questions for clusters of
    related code-eligible skills (e.g. claimed HTML + CSS + JavaScript become one
    'Frontend Development' coding question instead of three separate ones).
    Claimed skills that were never matched to a role (e.g. extra resume noise) are
    left out — verification is scoped to what staffing/matching actually weighs.
    No admin step required. Reuses the standard exam-assignment/start/submit flow
    the candidate already has.
    """
    db = get_db()
    user_id_str = str(current_user["_id"])

    # Idempotent: reuse an already-generated, not-yet-completed self-service exam
    existing = await db["exam_assignments"].find_one({
        "user_id": user_id_str,
        "assignment_mode": "self_service",
        "status": {"$in": ["pending", "overdue"]},
    })
    if existing:
        return {"status": "success", "exam_id": existing["exam_id"], "assignment_id": str(existing["_id"]), "reused": True}

    user_doc = await db["users"].find_one(
        {"_id": current_user["_id"]},
        {"skill_status": 1, "full_name": 1, "email": 1, "matching_skills": 1},
    )
    skill_status = (user_doc or {}).get("skill_status") or {}
    matching_skills = (user_doc or {}).get("matching_skills") or []
    matched_keys = {skill_key(s) for s in matching_skills}
    # Scope to skills matched against a role; fall back to all claimed skills if the
    # candidate has never run a role-matched analysis yet. "assessed" skills (failed
    # a previous validation) stay eligible so candidates can retry them.
    claimed = {
        k: v for k, v in skill_status.items()
        if v.get("status") in ("claimed", "assessed") and (not matched_keys or k in matched_keys)
    }
    if not claimed:
        raise HTTPException(status_code=400, detail="No unverified skills matched to your role yet. Analyze your resume against a role first.")

    claimed_names = [v.get("display_name", k) for k, v in claimed.items()][:_SS_MCQ_CAP]

    clusters = cluster_codeable_skills(claimed)
    debug_clusters = clusters[:_SS_DEBUG_CLUSTER_CAP]
    coding_clusters = clusters[_SS_DEBUG_CLUSTER_CAP:_SS_DEBUG_CLUSTER_CAP + _SS_CODING_CLUSTER_CAP]

    # All generation calls are independent — run them concurrently in threads so
    # total wall time is one AI call, not (1 + clusters) sequential calls.
    gen_results = await asyncio.gather(
        asyncio.to_thread(_generate_skill_mcqs, claimed_names, "intermediate"),
        *[asyncio.to_thread(_generate_code_debug_questions, ", ".join(c), "Skill Validation", 1, "intermediate")
          for c in debug_clusters],
        *[asyncio.to_thread(_generate_coding_questions, ", ".join(c), "Skill Validation", 1, "intermediate")
          for c in coding_clusters],
    )

    generation_warnings = []
    mcqs = gen_results[0]
    if len(mcqs) < len(claimed_names):
        covered = {ka for q in mcqs for ka in q.get("tags", [])}
        missing = [s for s in claimed_names if s not in covered]
        generation_warnings.append(f"MCQ coverage incomplete: got {len(mcqs)}/{len(claimed_names)} (missing: {', '.join(missing) or 'unknown'})")
    formatted_questions = list(mcqs)

    cluster_results = list(zip(
        ["code_debug"] * len(debug_clusters) + ["coding"] * len(coding_clusters),
        debug_clusters + coding_clusters,
        gen_results[1:],
    ))
    for qtype, cluster, qs in cluster_results:
        if not qs:
            generation_warnings.append(f"{qtype} question for cluster [{', '.join(cluster)}] failed to generate")
            continue
        for q in qs:
            q["skill_keys"] = [skill_key(s) for s in cluster]
        formatted_questions.extend(qs)

    if generation_warnings:
        logger.warning("[SELF_SERVICE_EXAM] user=%s generation_warnings=%s", user_id_str, generation_warnings)

    if not formatted_questions:
        raise HTTPException(status_code=500, detail="Failed to generate validation questions. Please try again shortly.")

    now = datetime.utcnow()
    exam_doc = {
        "title": "Skill Validation Exam",
        "topic": "Skill Validation",
        "description": f"Auto-generated exam covering {len(claimed_names)} of your claimed skills — MCQs plus combined coding challenges for related skill clusters.",
        "difficulty": "intermediate",
        "technology": None,
        "questions": formatted_questions,
        "time_limit_minutes": _calc_time_limit(formatted_questions),
        "created_by": "system",
        "created_by_name": "Self-Service Skill Validation",
        "created_at": now,
        "source": "self_service",
        "target_user_id": user_id_str,
        "active": True,
        "generation_warnings": generation_warnings,
    }
    result = await db["company_exams"].insert_one(exam_doc)
    exam_id = str(result.inserted_id)

    assignment_doc = {
        "exam_id": exam_id,
        "exam_title": exam_doc["title"],
        "user_id": user_id_str,
        "user_name": (user_doc or {}).get("full_name"),
        "user_email": (user_doc or {}).get("email"),
        "assigned_by": "system",
        "assigned_by_name": "Self-Service",
        "assigned_at": now,
        "deadline": None,
        "status": "pending",
        "score": None,
        "submitted_at": None,
        "assignment_mode": "self_service",
    }
    assign_result = await db["exam_assignments"].insert_one(assignment_doc)

    logger.info("[SELF_SERVICE_EXAM] user=%s exam=%s skills=%d clusters=%d questions=%d",
                user_id_str, exam_id, len(claimed_names), len(debug_clusters) + len(coding_clusters), len(formatted_questions))

    return {
        "status": "success",
        "exam_id": exam_id,
        "assignment_id": str(assign_result.inserted_id),
        "question_count": len(formatted_questions),
        "generation_warnings": generation_warnings,
        "reused": False,
    }


@router.post("/candidate/company-exams/{exam_id}/submit")
async def submit_company_exam(
    exam_id: str,
    data: Dict[str, Any],
    current_user: dict = Depends(require_candidate)
):
    """
    Submits a completed company-wide custom exam.
    Grades it with AdvancedGradingEngine, logs results into the SQLite learner stats,
    rewards candidate with XP, and marks any matching exam assignment as completed!
    """
    try:
        db = get_db()
        user_id_str = str(current_user["_id"])

        try:
            exam_oid = ObjectId(exam_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid exam ID")

        # 1. Fetch custom exam questions
        exam = await db["company_exams"].find_one({"_id": exam_oid})
        if not exam:
            raise HTTPException(status_code=404, detail="Custom exam not found")
            
        answers = data.get("answers", {})
        hints_used = data.get("hints_used", [])
        start_time_str = data.get("start_time")

        if start_time_str:
            try:
                start_time = datetime.fromisoformat(start_time_str.replace("Z", "+00:00")).replace(tzinfo=None)
            except Exception:
                start_time = datetime.utcnow()
        else:
            start_time = datetime.utcnow()

        # ── Time-limit enforcement ──
        time_limit = exam.get("time_limit_minutes") or _calc_time_limit(exam.get("questions", []))
        elapsed_minutes = (datetime.utcnow() - start_time).total_seconds() / 60
        grace_minutes = 1  # 1-minute grace for network latency
        overtime = elapsed_minutes > (time_limit + grace_minutes)
        auto_submitted = data.get("auto_submitted", False)
            
        # Reconstruct questions for the AdvancedGradingEngine
        questions = exam.get("questions", [])
        
        cfg = AdvancedAssessmentConfig()
        grader = AdvancedGradingEngine(cfg)
        
        # Grade using existing grading logic (handles MCQ and SAQ fuzzy matching)
        results = grader.grade_assessment(
            questions=questions,
            answers=answers,
            hints_used=hints_used,
            learner_id=user_id_str,
            assessment_start_time=start_time
        )
        
        # Enrich code_debug detailed results with language/technology metadata
        q_meta = {q["question_id"]: q for q in questions}
        for dr in results.get("detailed_results", []):
            qm = q_meta.get(dr["question_id"], {})
            if dr.get("question_type") == "code_debug":
                dr["language"] = qm.get("language", "")
                dr["technology"] = qm.get("technology", "")
                dr["buggy_code"] = qm.get("buggy_code", "")
                dr["bug_line"] = qm.get("bug_line")
            elif dr.get("question_type") == "coding":
                dr["language"] = qm.get("language", "")
                dr["technology"] = qm.get("technology", "")
                dr["starter_code"] = qm.get("starter_code", "")
                dr["test_cases"] = qm.get("test_cases", "")

        score = results["performance_analytics"]["overall_score"]
        logger.info("[ASSESSMENT][SUBMIT][user=%s][ts=%s] exam='%s' score=%.1f",
                    user_id_str, datetime.utcnow().isoformat(), exam.get("title", ""), score)

        # 2. Persist completed exam session to MongoDB adaptive_assessment_sessions
        try:
            _ts = datetime.utcnow()
            session_id = hashlib.md5(f"{user_id_str}{_ts.isoformat()}".encode()).hexdigest()[:12]
            await db["adaptive_assessment_sessions"].update_one(
                {"session_id": session_id},
                {"$set": {
                    "session_id":      session_id,
                    "learner_id":      user_id_str,
                    "document_name":   exam.get("title", "Custom Exam"),
                    "questions_data":  questions,
                    "answers_data":    answers,
                    "overall_score":   score,
                    "time_taken":      int((datetime.utcnow() - start_time).total_seconds()),
                    "time_limit_minutes": time_limit,
                    "overtime":        overtime,
                    "auto_submitted":  auto_submitted,
                    "hints_used":      len(hints_used),
                    "assessment_mode": "exam",
                    "completed_at":    _ts,
                    "created_at":      _ts,
                }},
                upsert=True,
            )
        except Exception as e:
            logger.error(f"Error persisting company exam result to MongoDB: {e}")
            
        # 3. Award candidate XP based on their score
        xp_gain = int(score * 2.5) # E.g., 90 score -> 225 XP
        await db["users"].update_one(
            {"_id": current_user["_id"]},
            {"$inc": {"xp": xp_gain}}
        )
        
        # 4. Mark the exam_assignments record as completed (handles both pending and overdue)
        completed_at = datetime.utcnow()
        perf = results["performance_analytics"]
        ka   = results.get("learning_analytics", {}).get("knowledge_area_analysis", {})
        recs = results.get("adaptive_recommendations", {})
        result_summary = {
            "correct":          perf.get("questions_correct", 0),
            "wrong":            perf.get("questions_total", 0) - perf.get("questions_correct", 0),
            "total":            perf.get("questions_total", 0),
            "time_minutes":     perf.get("time_taken_minutes", 0),
            "topics":           [
                {"name": area, "correct": v["correct"], "total": v["total"],
                 "pct": round(v["success_rate"] * 100)}
                for area, v in ka.items()
            ],
            "focus_areas":      recs.get("focus_areas", []),
            "study_suggestions": recs.get("study_suggestions", []),
        }
        await db["exam_assignments"].update_one(
            {"exam_id": exam_id, "user_id": user_id_str, "status": {"$in": ["pending", "overdue"]}},
            {"$set": {"status": "completed", "score": score, "submitted_at": completed_at,
                      "overtime": overtime, "auto_submitted": auto_submitted,
                      "result_summary": result_summary}}
        )

        # Also handle legacy admin_assignments entries for backward compat
        legacy = await db["admin_assignments"].find_one({
            "user_id": user_id_str, "type": "exam", "resource_id": exam_id, "status": "pending"
        })
        if legacy:
            await db["admin_assignments"].update_one(
                {"_id": legacy["_id"]},
                {"$set": {"status": "completed", "completed_at": completed_at, "score": score,
                          "notes": f"Scored {score}% on custom assessment."}}
            )

        # Create completion notification for the user
        await db["notifications"].insert_one({
            "user_id": user_id_str,
            "type": "assessment_completed",
            "category": "exams",
            "priority": "medium",
            "title": "Exam Submitted",
            "message": f"Your submission for \"{exam.get('title')}\" has been graded. Score: {score:.1f}%.",
            "read": False,
            "created_at": completed_at,
            "action_url": "/exams",
            "dedup_key": f"exam_submitted:{user_id_str}:{exam_id}",
            "metadata": {"exam_id": exam_id, "exam_title": exam.get("title"), "score": score},
        })

        # 5. Skill validation: flip any claimed skills this exam targets to verified/assessed.
        # Self-service exams tag each question with the exact skill_keys it covers, so each
        # skill is scored off only the questions that actually test it (more accurate than a
        # single blended exam score for exams that span many unrelated skills).
        try:
            user_doc = await db["users"].find_one({"_id": current_user["_id"]}, {"skill_status": 1})
            existing_status = (user_doc or {}).get("skill_status") or {}
            status_updates = {}

            if any(q.get("skill_keys") for q in questions):
                skill_stats = defaultdict(lambda: {"correct": 0, "total": 0})
                for dr in results.get("detailed_results", []):
                    qm = q_meta.get(dr["question_id"], {})
                    for key in qm.get("skill_keys") or []:
                        skill_stats[key]["total"] += 1
                        if dr.get("is_correct"):
                            skill_stats[key]["correct"] += 1
                for key, stat in skill_stats.items():
                    if key not in existing_status or stat["total"] == 0:
                        continue
                    skill_pct = round((stat["correct"] / stat["total"]) * 100, 1)
                    new_status = "verified" if skill_pct >= 60 else "assessed"
                    status_updates[f"skill_status.{key}.status"] = new_status
                    status_updates[f"skill_status.{key}.last_exam_score"] = skill_pct
                    if new_status == "verified":
                        status_updates[f"skill_status.{key}.verified_at"] = completed_at
                logger.info("[SKILL_VALIDATION] user=%s exam='%s' per_skill=%s",
                            user_id_str, exam.get("title", ""), dict(skill_stats))
            else:
                skill_targets = resolve_skill_targets(exam.get("topic", ""), exam.get("technology"))
                new_status = "verified" if score >= 60 else "assessed"
                for key in skill_targets:
                    if key not in existing_status:
                        continue  # only validate skills the candidate actually claimed
                    status_updates[f"skill_status.{key}.status"] = new_status
                    status_updates[f"skill_status.{key}.last_exam_score"] = score
                    if new_status == "verified":
                        status_updates[f"skill_status.{key}.verified_at"] = completed_at
                logger.info("[SKILL_VALIDATION] user=%s exam='%s' score=%.1f status=%s skills=%s",
                            user_id_str, exam.get("title", ""), score, new_status, skill_targets)

            if status_updates:
                await db["users"].update_one({"_id": current_user["_id"]}, {"$set": status_updates})
        except Exception as e:
            logger.error("[SKILL_VALIDATION] failed user=%s exam=%s error=%s", user_id_str, exam_id, e)

        return {
            "status": "success",
            "score": score,
            "xp_gained": xp_gain,
            "results": results
        }
        
    except Exception as e:
        logger.error(f"Error submitting custom company exam: {e}")
        raise HTTPException(status_code=500, detail="Error submitting exam")

@router.get("/candidate/progress")
async def get_candidate_progress_hub(current_user: dict = Depends(require_candidate)):
    """
    Compiles learning accomplishments for the current candidate:
    assigned tasks/courses (from course_assignments), exam history, overall XP and stats.
    """
    db = get_db()
    user_id_str = str(current_user["_id"])

    # 1. Fetch assigned courses from course_assignments (written by admin-learning assign flow)
    course_docs = await db["course_assignments"].find(
        {"user_id": user_id_str}
    ).sort("assigned_at", -1).to_list(100)

    # Batch-fetch admin names for display
    admin_ids = list({d.get("assigned_by") for d in course_docs if d.get("assigned_by")})
    admin_map: dict = {}
    if admin_ids:
        try:
            admins = await db["users"].find(
                {"_id": {"$in": [ObjectId(aid) for aid in admin_ids if len(aid) == 24]}},
                {"_id": 1, "full_name": 1},
            ).to_list(50)
            admin_map = {str(a["_id"]): a.get("full_name", "Admin") for a in admins}
        except Exception:
            pass

    def _fmt(doc: dict) -> dict:
        for f in ("assigned_at", "completed_at", "deadline"):
            v = doc.get(f)
            if hasattr(v, "isoformat"):
                doc[f] = v.isoformat()
        return {
            "id":          str(doc["_id"]),
            "title":       doc.get("title", ""),
            "description": doc.get("description", ""),
            "type":        "course",
            "status":      doc.get("status", "pending"),
            "progress":    doc.get("progress", 0),
            "deadline":    doc.get("deadline"),
            "assigned_at": doc.get("assigned_at"),
            "completed_at":doc.get("completed_at"),
            "notes":       doc.get("notes", ""),
            "admin_name":  admin_map.get(doc.get("assigned_by", ""), "Admin"),
            "category":    doc.get("category", "course"),
        }

    pending_assignments   = [_fmt(d) for d in course_docs if d.get("status") in ("pending", "in_progress", "overdue")]
    completed_assignments = [_fmt(d) for d in course_docs if d.get("status") == "completed"]
    
    # 2. Fetch MongoDB assessment analytics
    exam_history = []
    avg_score = 0.0
    streak = current_user.get("streak", 0)

    try:
        lp_doc = await db["assessment_learner_profiles"].find_one(
            {"learner_id": user_id_str},
            {"average_score": 1, "streak_count": 1},
        )
        if lp_doc:
            avg_score = round(lp_doc.get("average_score", 0.0), 1)
            streak = lp_doc.get("streak_count", streak)

        sessions = await db["adaptive_assessment_sessions"].find(
            {"learner_id": user_id_str},
            {"session_id": 1, "document_name": 1, "overall_score": 1,
             "time_taken": 1, "completed_at": 1, "assessment_mode": 1},
        ).sort("completed_at", -1).to_list(100)

        for s in sessions:
            completed_at = s.get("completed_at")
            exam_history.append({
                "session_id":         s.get("session_id"),
                "title":              s.get("document_name"),
                "score":              round(s.get("overall_score") or 0.0, 1),
                "time_taken_seconds": s.get("time_taken", 0),
                "completed_at":       completed_at.isoformat() if hasattr(completed_at, "isoformat") else completed_at,
                "mode":               s.get("assessment_mode"),
            })
    except Exception as e:
        logger.error(f"Error fetching MongoDB assessment history for candidate progress: {e}")
        
    # Calculate simple stats
    total_exams = len(exam_history)
    
    # Get latest readiness score from resume analyses
    latest_analysis = await db["analysis_results"].find_one(
        {"user_id": user_id_str},
        sort=[("analyzed_at", -1)]
    )
    readiness_score = latest_analysis.get("final_readiness_score", 0) if latest_analysis else 0
    
    return {
        "status": "success",
        "stats": {
            "xp": current_user.get("xp", 100),
            "level": current_user.get("level", 1),
            "streak": streak,
            "average_exam_score": avg_score,
            "total_exams_taken": total_exams,
            "readiness_score": readiness_score,
            "pending_tasks_count": len(pending_assignments),
            "completed_tasks_count": len(completed_assignments)
        },
        "pending_assignments": pending_assignments,
        "completed_assignments": completed_assignments,
        "exam_history": exam_history
    }
