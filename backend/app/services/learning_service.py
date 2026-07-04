from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from bson import ObjectId
from app.core.database import get_db
from app.services.notification_orchestrator import NotificationOrchestrator
import asyncio
import logging

logger = logging.getLogger(__name__)

# Curated recommendation catalog — used by AI recommendation engine
_COURSE_CATALOG: List[Dict] = [
    {"title": "Python for Data Science", "category": "course", "skill_tags": ["python", "data science", "pandas"], "description": "Comprehensive Python covering data analysis and ML basics."},
    {"title": "Machine Learning Fundamentals", "category": "course", "skill_tags": ["machine learning", "ml", "ai", "sklearn"], "description": "Core ML concepts: supervised, unsupervised, and reinforcement learning."},
    {"title": "Cloud Practitioner Certification", "category": "certification", "skill_tags": ["aws", "cloud", "azure", "gcp"], "description": "Vendor-neutral cloud fundamentals for certification prep."},
    {"title": "Kubernetes & Docker Essentials", "category": "upskilling", "skill_tags": ["kubernetes", "docker", "devops", "containers"], "description": "Container orchestration and deployment essentials."},
    {"title": "Data Structures & Algorithms", "category": "course", "skill_tags": ["programming", "java", "python", "cpp"], "description": "Interview-ready DSA mastery for software engineers."},
    {"title": "NLP with Transformers", "category": "course", "skill_tags": ["nlp", "transformers", "llm", "ai", "huggingface"], "description": "Modern NLP using HuggingFace Transformers and LLMs."},
    {"title": "Deep Learning with TensorFlow/PyTorch", "category": "certification", "skill_tags": ["tensorflow", "pytorch", "deep learning", "neural network"], "description": "Production deep learning with TF/PyTorch."},
    {"title": "Communication & Presentation Skills", "category": "upskilling", "skill_tags": [], "description": "Essential soft skills for technical professionals."},
    {"title": "SQL & Database Design", "category": "course", "skill_tags": ["sql", "database", "postgresql", "mongodb"], "description": "Relational database mastery from queries to schema design."},
    {"title": "React.js Frontend Development", "category": "course", "skill_tags": ["react", "javascript", "frontend", "typescript"], "description": "Modern React with hooks, state management, and TypeScript."},
    {"title": "System Design Interview Prep", "category": "upskilling", "skill_tags": ["system design", "architecture", "scalability"], "description": "Large-scale system design for senior engineering roles."},
    {"title": "Agile & Scrum Certification", "category": "certification", "skill_tags": ["agile", "scrum", "project management"], "description": "Agile/Scrum frameworks and project delivery skills."},
]


class LearningService:
    """
    Enterprise learning assignment, tracking, and AI recommendation engine.
    Collection: course_assignments
    All data from MongoDB — no mocks or hardcoded analytics.
    """

    # ================================================================
    # PHASE 1 — COURSE ASSIGNMENT
    # ================================================================

    @staticmethod
    async def resolve_target_users(
        mode: str,
        department: Optional[str] = None,
        skill_tags: Optional[List[str]] = None,
        user_ids: Optional[List[str]] = None,
    ) -> List[str]:
        """Resolve candidate user IDs by assignment mode."""
        db = get_db()
        base_filter: Dict = {"role": "candidate", "is_active": True}

        if mode == "all":
            docs = await db.users.find(base_filter, {"_id": 1}).to_list(500)
            return [str(d["_id"]) for d in docs]

        if mode == "department" and department:
            docs = await db.users.find({**base_filter, "department": department}, {"_id": 1}).to_list(500)
            return [str(d["_id"]) for d in docs]

        if mode == "skill_gap" and skill_tags:
            tags_lower = [t.lower().strip() for t in skill_tags if t.strip()]
            all_users = await db.users.find(base_filter, {"_id": 1}).to_list(500)
            all_uids = [str(d["_id"]) for d in all_users]
            if not all_uids:
                return []
            # Get latest analysis per user
            analyses = await db.analysis_results.find(
                {"user_id": {"$in": all_uids}}
            ).sort("analyzed_at", -1).to_list(1000)
            latest_map: Dict[str, Any] = {}
            for a in analyses:
                uid = a["user_id"]
                if uid not in latest_map:
                    latest_map[uid] = a
            result = []
            for uid in all_uids:
                la = latest_map.get(uid)
                if la:
                    missing = [s.lower().strip() for s in (la.get("missing_skills") or [])]
                    if any(t in missing for t in tags_lower):
                        result.append(uid)
                else:
                    result.append(uid)  # No analysis = include (has gaps)
            return result

        if mode == "specific" and user_ids:
            oids = []
            for uid in user_ids:
                try:
                    oids.append(ObjectId(uid))
                except Exception:
                    pass
            if not oids:
                return []
            # Accept any active user when assigning specifically (not just candidates)
            docs = await db.users.find(
                {"_id": {"$in": oids}, "is_active": True}, {"_id": 1}
            ).to_list(500)
            return [str(d["_id"]) for d in docs]

        return []

    @staticmethod
    async def assign_courses(
        *,
        assigned_by: str,
        user_ids: List[str],
        title: str,
        description: str = "",
        category: str = "course",
        deadline: Optional[datetime] = None,
        assignment_mode: str = "specific",
        skill_tags: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Batch-assign a course to multiple users with duplicate prevention."""
        if not user_ids or not title.strip():
            return {"assigned": 0, "skipped": 0, "errors": 0, "message": "Missing required fields"}

        db = get_db()
        now = datetime.utcnow()
        safe_tags = [t.lower().strip() for t in (skill_tags or []) if t.strip()]
        clean_title = title.strip()

        # Dedup: find users who already have this course assigned
        existing_keys: set = set()
        async for doc in db.course_assignments.find(
            {"user_id": {"$in": user_ids}, "title": clean_title}
        ):
            existing_keys.add(doc["user_id"])

        docs_to_insert = []
        skipped = 0
        for uid in user_ids:
            if uid in existing_keys:
                skipped += 1
                continue
            docs_to_insert.append({
                "user_id": uid,
                "assigned_by": assigned_by,
                "title": clean_title,
                "description": description.strip(),
                "category": category,
                "status": "pending",
                "progress": 0,
                "deadline": deadline,
                "skill_tags": safe_tags,
                "assignment_mode": assignment_mode,
                "assigned_at": now,
                "completed_at": None,
            })

        inserted = 0
        errors = 0
        if docs_to_insert:
            try:
                result = await db.course_assignments.insert_many(docs_to_insert, ordered=False)
                inserted = len(result.inserted_ids)
                logger.info("[LEARNING][ASSIGN][user=%s][ts=%s] course='%s' assigned=%d skipped=%d",
                            assigned_by, datetime.utcnow().isoformat(), clean_title, inserted, skipped)
            except Exception as e:
                logger.error("course_assignment insert_many error: %s", e)
                errors = len(docs_to_insert)

        # Fire notifications for each newly assigned user
        deadline_str = deadline.strftime("%b %d, %Y") if deadline else "No deadline"
        for doc in docs_to_insert[:inserted]:
            try:
                await NotificationOrchestrator.send(
                    user_id=doc["user_id"],
                    notification_type="course_assigned",
                    title=f"New Learning Assignment: {clean_title}",
                    message=f'You\'ve been assigned "{clean_title}". Deadline: {deadline_str}.',
                    category="learning",
                    priority="medium",
                    dedup_key=f"course_assign:{doc['user_id']}:{clean_title}",
                )
            except Exception:
                pass

        # Log to audit
        try:
            await db.audit_logs.insert_one({
                "action": "COURSE_ASSIGNED",
                "actor_id": assigned_by,
                "target_type": "COURSE",
                "details": {
                    "title": clean_title, "mode": assignment_mode,
                    "assigned": inserted, "skipped": skipped,
                },
                "timestamp": now,
            })
        except Exception:
            pass

        return {
            "assigned": inserted,
            "skipped": skipped,
            "errors": errors,
            "total_targets": len(user_ids),
            "message": f"Assigned to {inserted} user(s), {skipped} skipped (duplicate)",
        }

    # ================================================================
    # PHASE 2 — LEARNING TRACKING
    # ================================================================

    @staticmethod
    async def get_user_assignments(user_id: str) -> List[Dict]:
        """All course assignments for a user, auto-marking overdue."""
        db = get_db()
        now = datetime.utcnow()
        docs = await db.course_assignments.find(
            {"user_id": user_id}
        ).sort("assigned_at", -1).to_list(100)

        result = []
        overdue_ids = []
        for doc in docs:
            sid = str(doc["_id"])
            dl = doc.get("deadline")
            if (
                dl and isinstance(dl, datetime)
                and doc.get("status") in ("pending",)
                and dl < now
            ):
                doc["status"] = "overdue"
                overdue_ids.append(ObjectId(sid))
            # Serialize datetimes
            doc["_id"] = sid
            for field in ("assigned_at", "completed_at", "deadline"):
                v = doc.get(field)
                if isinstance(v, datetime):
                    doc[field] = v.isoformat()
            result.append(doc)

        if overdue_ids:
            await db.course_assignments.update_many(
                {"_id": {"$in": overdue_ids}},
                {"$set": {"status": "overdue"}},
            )
        return result

    @staticmethod
    async def update_progress(assignment_id: str, user_id: str, progress: int) -> Dict:
        """Update progress on a course assignment (0–100)."""
        db = get_db()
        try:
            oid = ObjectId(assignment_id)
        except Exception:
            return {"success": False, "message": "Invalid assignment ID"}

        progress = max(0, min(100, int(progress)))
        now = datetime.utcnow()
        new_status = "completed" if progress >= 100 else "in_progress"
        update_doc: Dict = {"progress": progress, "status": new_status}
        if new_status == "completed":
            update_doc["completed_at"] = now

        result = await db.course_assignments.update_one(
            {"_id": oid, "user_id": user_id},
            {"$set": update_doc}
        )
        if result.matched_count == 0:
            return {"success": False, "message": "Assignment not found"}

        if new_status == "completed":
            doc = await db.course_assignments.find_one({"_id": oid})
            if doc:
                try:
                    await NotificationOrchestrator.send(
                        user_id=user_id,
                        notification_type="course_completed",
                        title="Course Completed!",
                        message=f"You've completed \"{doc.get('title')}\". Great work — keep the momentum!",
                        category="learning",
                        priority="low",
                        dedup_key=f"course_complete:{assignment_id}",
                    )
                except Exception:
                    pass

        return {"success": True, "progress": progress, "status": new_status}

    @staticmethod
    async def get_learning_overview(user_id: str) -> Dict[str, Any]:
        """Summary of a user's learning engagement."""
        docs = await LearningService.get_user_assignments(user_id)
        total = len(docs)
        completed = sum(1 for d in docs if d.get("status") == "completed")
        in_progress = sum(1 for d in docs if d.get("status") == "in_progress")
        overdue = sum(1 for d in docs if d.get("status") == "overdue")
        avg_progress = round(sum(d.get("progress", 0) for d in docs) / total, 1) if total else 0
        return {
            "total_assigned": total,
            "completed": completed,
            "in_progress": in_progress,
            "overdue": overdue,
            "pending": max(0, total - completed - in_progress - overdue),
            "avg_progress": avg_progress,
            "completion_rate": round(completed / total * 100) if total else 0,
            "assignments": docs[:15],
        }

    # ================================================================
    # ORG METRICS — used by workforce health dashboard
    # ================================================================

    @staticmethod
    async def get_org_learning_metrics() -> Dict[str, Any]:
        """Org-wide learning assignment metrics (optimized batch queries)."""
        db = get_db()
        now = datetime.utcnow()
        last_7d = now - timedelta(days=7)

        total, completed, overdue, in_progress = await asyncio.gather(
            db.course_assignments.count_documents({}),
            db.course_assignments.count_documents({"status": "completed"}),
            db.course_assignments.count_documents({
                "status": {"$in": ["pending", "in_progress"]},
                "deadline": {"$lt": now},
            }),
            db.course_assignments.count_documents({"status": "in_progress"}),
        )

        active_learner_ids = await db.course_assignments.distinct("user_id", {
            "status": {"$in": ["in_progress", "completed"]},
            "assigned_at": {"$gte": last_7d},
        })
        overdue_user_ids = await db.course_assignments.distinct("user_id", {"status": "overdue"})

        # Category breakdown via aggregation
        pipeline = [
            {"$group": {
                "_id": "$category",
                "count": {"$sum": 1},
                "completed": {"$sum": {"$cond": [{"$eq": ["$status", "completed"]}, 1, 0]}},
            }},
        ]
        category_raw = await db.course_assignments.aggregate(pipeline).to_list(20)
        category_stats = [
            {
                "category": r["_id"] or "other",
                "total": r["count"],
                "completed": r["completed"],
                "completion_rate": round(r["completed"] / r["count"] * 100) if r["count"] else 0,
            }
            for r in category_raw
        ]

        return {
            "total_assignments": total,
            "completed": completed,
            "in_progress": in_progress,
            "overdue": overdue,
            "active_learners": len(active_learner_ids),
            "overdue_users": len(overdue_user_ids),
            "completion_rate": round(completed / total * 100) if total else 0,
            "category_stats": category_stats,
        }

    @staticmethod
    async def get_all_assignments_admin(
        user_id_filter: Optional[str] = None,
        status_filter: Optional[str] = None,
        limit: int = 100,
    ) -> List[Dict]:
        """Admin: list course assignments with optional filters."""
        db = get_db()
        q: Dict = {}
        if user_id_filter:
            q["user_id"] = user_id_filter
        if status_filter:
            q["status"] = status_filter
        docs = await db.course_assignments.find(q).sort("assigned_at", -1).to_list(limit)
        result = []
        for doc in docs:
            doc["_id"] = str(doc["_id"])
            for field in ("assigned_at", "completed_at", "deadline"):
                v = doc.get(field)
                if isinstance(v, datetime):
                    doc[field] = v.isoformat()
            result.append(doc)
        return result

    # ================================================================
    # PHASE 5 — AI LEARNING RECOMMENDATIONS
    # ================================================================

    @staticmethod
    async def get_recommendations(user_id: str) -> Dict[str, Any]:
        """
        Generate personalized learning recommendations from live MongoDB data.
        Sources: missing skills, failed exams, low readiness components, stagnation.
        """
        db = get_db()

        latest_analysis, readiness_hist, exam_asgns, existing_assignments = await asyncio.gather(
            db.analysis_results.find_one({"user_id": user_id}, sort=[("analyzed_at", -1)]),
            db.readiness_history.find_one({"user_id": user_id}),
            db.exam_assignments.find(
                {"user_id": user_id, "status": "completed"}
            ).sort("submitted_at", -1).to_list(10),
            db.course_assignments.find({"user_id": user_id}).to_list(100),
        )

        already_assigned = {d.get("title", "").lower() for d in existing_assignments}
        current_score = float(readiness_hist.get("current_score") or 0) if readiness_hist else 0
        components = readiness_hist.get("components", {}) if readiness_hist else {}

        missing_skills = []
        if latest_analysis:
            missing_skills = [s.lower().strip() for s in (latest_analysis.get("missing_skills") or [])]

        failing_exams = [e for e in exam_asgns if (e.get("score") or 100) < 50]

        recommendations: List[Dict] = []
        seen_titles: set = set()

        def add_rec(course: Dict, reason: str, priority: str) -> None:
            key = course["title"].lower()
            if key not in already_assigned and key not in seen_titles:
                seen_titles.add(key)
                recommendations.append({**course, "reason": reason, "priority": priority})

        # 1. Skill gap → match catalog to missing skills
        for course in _COURSE_CATALOG:
            tags = course.get("skill_tags", [])
            matched = [t for t in tags if any(t in ms or ms in t for ms in missing_skills)]
            if matched:
                add_rec(course, f"Addresses skill gaps: {', '.join(matched[:3])}", "high")

        # 2. Exam failure → remedial courses
        if len(failing_exams) >= 2:
            for course in _COURSE_CATALOG:
                if course["category"] in ("course", "upskilling"):
                    add_rec(course, f"Remedial course to recover exam performance ({len(failing_exams)} failed)", "high")
                    break

        # 3. Low readiness components → targeted recs
        for comp_key, comp in components.items():
            if (comp.get("score") or 100) < 50:
                if comp_key == "exam_performance":
                    add_rec(
                        {"title": "Data Structures & Algorithms", "category": "course", "skill_tags": ["programming"], "description": "DSA fundamentals for stronger exam performance."},
                        "Low exam performance — strengthen core programming skills", "high"
                    )
                elif comp_key == "interview_performance":
                    add_rec(
                        {"title": "System Design Interview Prep", "category": "upskilling", "skill_tags": ["system design"], "description": "Master system design for technical interviews."},
                        "Low interview performance — targeted preparation", "high"
                    )
                elif comp_key == "resume_quality":
                    add_rec(
                        {"title": "Communication & Presentation Skills", "category": "upskilling", "skill_tags": [], "description": "Professional communication and career skills."},
                        "Improve resume quality and professional presence", "medium"
                    )

        # 4. Stagnation — low score + no specific gaps
        if current_score < 40 and not recommendations:
            for course in _COURSE_CATALOG[:3]:
                add_rec(course, "General upskilling to build foundational readiness", "medium")

        return {
            "user_id": user_id,
            "readiness_score": current_score,
            "missing_skills": missing_skills[:8],
            "failing_exam_count": len(failing_exams),
            "recommendations": recommendations[:8],
            "generated_at": datetime.utcnow().isoformat(),
        }

    # ================================================================
    # PHASE 4 — BENCH / STAGNATION DETECTION (lightweight)
    # ================================================================

    @staticmethod
    async def get_stagnant_learners(threshold_days: int = 14) -> List[Dict]:
        """
        Employees with no learning activity in `threshold_days` days
        and at least one pending assignment.
        """
        db = get_db()
        now = datetime.utcnow()
        cutoff = now - timedelta(days=threshold_days)

        # Users who have pending assignments assigned before cutoff
        stagnant_user_ids = await db.course_assignments.distinct("user_id", {
            "status": "pending",
            "assigned_at": {"$lt": cutoff},
        })
        if not stagnant_user_ids:
            return []

        users = await db.users.find(
            {"_id": {"$in": [ObjectId(u) for u in stagnant_user_ids if len(u) == 24]}},
            {"_id": 1, "full_name": 1, "email": 1}
        ).to_list(100)

        result = []
        for u in users:
            uid = str(u["_id"])
            pending_count = await db.course_assignments.count_documents({
                "user_id": uid, "status": "pending", "assigned_at": {"$lt": cutoff}
            })
            result.append({
                "user_id": uid,
                "full_name": u.get("full_name", ""),
                "email": u.get("email", ""),
                "overdue_pending_count": pending_count,
            })
        return result

    @staticmethod
    async def send_overdue_reminders() -> int:
        """Send notifications to users with overdue learning assignments. Returns count sent."""
        db = get_db()
        now = datetime.utcnow()
        overdue_docs = await db.course_assignments.find({
            "status": {"$in": ["pending", "in_progress"]},
            "deadline": {"$lt": now},
        }).to_list(200)

        sent = 0
        for doc in overdue_docs:
            try:
                await NotificationOrchestrator.send(
                    user_id=doc["user_id"],
                    notification_type="learning_overdue",
                    title="Overdue Learning Assignment",
                    message=f'Your assignment "{doc.get("title")}" is overdue. Complete it to stay on track.',
                    category="learning",
                    priority="high",
                    dedup_key=f"overdue_learning:{str(doc['_id'])}",
                )
                sent += 1
            except Exception:
                pass
        return sent


# ================================================================
# ORGANIZATION LEARNING PATHS  (Phase 1)
# Collections: learning_paths, path_assignments
# ================================================================

class LearningPathService:
    """
    Organization-driven learning tracks.
    Admins/Managers create paths; users are batch-assigned.
    Smart completion mapping auto-credits prior course completions.
    """

    @staticmethod
    async def create_learning_path(
        *,
        created_by: str,
        title: str,
        description: str = "",
        category: str = "engineering",
        courses: Optional[List[Dict]] = None,
        milestones: Optional[List[str]] = None,
        skills: Optional[List[str]] = None,
        target_group: str = "all",
        department: Optional[str] = None,
        priority: str = "medium",
    ) -> Dict[str, Any]:
        db = get_db()
        now = datetime.utcnow()
        doc = {
            "title": title.strip(),
            "description": description.strip(),
            "category": category,
            "courses": courses or [],
            "milestones": milestones or [],
            "skills": [s.lower().strip() for s in (skills or []) if s.strip()],
            "target_group": target_group,
            "department": department,
            "priority": priority,
            "created_by": created_by,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
        result = await db.learning_paths.insert_one(doc)
        return {"path_id": str(result.inserted_id), "title": title.strip()}

    @staticmethod
    async def list_learning_paths(active_only: bool = True) -> List[Dict]:
        db = get_db()
        q: Dict = {"is_active": True} if active_only else {}
        docs = await db.learning_paths.find(q).sort("created_at", -1).to_list(100)
        result = []
        for doc in docs:
            pid = str(doc["_id"])
            doc["_id"] = pid
            for f in ("created_at", "updated_at"):
                v = doc.get(f)
                if isinstance(v, datetime):
                    doc[f] = v.isoformat()
            doc["assignment_count"] = await db.path_assignments.count_documents({"path_id": pid})
            result.append(doc)
        return result

    @staticmethod
    async def assign_learning_path(
        *,
        path_id: str,
        assigned_by: str,
        user_ids: List[str],
        deadline: Optional[datetime] = None,
    ) -> Dict[str, Any]:
        """
        Batch-assign a learning path with smart completion mapping:
        courses the user already completed are auto-credited.
        """
        db = get_db()
        try:
            path_oid = ObjectId(path_id)
        except Exception:
            return {"success": False, "message": "Invalid path ID"}

        path = await db.learning_paths.find_one({"_id": path_oid})
        if not path:
            return {"success": False, "message": "Learning path not found"}

        now = datetime.utcnow()
        path_title = path.get("title", "")
        courses = path.get("courses") or []
        course_titles_lower = [c.get("title", "").lower().strip() for c in courses if c.get("title")]

        existing_set = set(await db.path_assignments.distinct(
            "user_id", {"path_id": path_id, "user_id": {"$in": user_ids}}
        ))

        docs_to_insert = []
        skipped = 0
        for uid in user_ids:
            if uid in existing_set:
                skipped += 1
                continue

            # Smart completion mapping
            item_completion: Dict[str, bool] = {}
            if course_titles_lower:
                completed_raw = await db.course_assignments.distinct(
                    "title", {"user_id": uid, "status": "completed"}
                )
                completed_lower = {t.lower().strip() for t in completed_raw}
                for ct in course_titles_lower:
                    item_completion[ct] = ct in completed_lower

            pre_done = sum(1 for v in item_completion.values() if v)
            initial_progress = round(pre_done / len(course_titles_lower) * 100) if course_titles_lower else 0

            docs_to_insert.append({
                "path_id": path_id,
                "user_id": uid,
                "assigned_by": assigned_by,
                "status": "in_progress" if initial_progress > 0 else "pending",
                "progress": initial_progress,
                "item_completion": item_completion,
                "assigned_at": now,
                "deadline": deadline,
                "completed_at": None,
            })

        inserted = 0
        if docs_to_insert:
            try:
                res = await db.path_assignments.insert_many(docs_to_insert, ordered=False)
                inserted = len(res.inserted_ids)
            except Exception as e:
                logger.error("path_assignment insert_many error: %s", e)

        for doc in docs_to_insert[:inserted]:
            try:
                await NotificationOrchestrator.send(
                    user_id=doc["user_id"],
                    notification_type="path_assigned",
                    title=f"Learning Path Assigned: {path_title}",
                    message=f'You\'ve been assigned the "{path_title}" learning track. Start upskilling today!',
                    category="learning",
                    priority="medium",
                    dedup_key=f"path_assign:{doc['user_id']}:{path_id}",
                )
            except Exception:
                pass

        return {
            "assigned": inserted,
            "skipped": skipped,
            "path_title": path_title,
            "message": f"Path assigned to {inserted} user(s), {skipped} skipped",
        }

    @staticmethod
    async def get_user_path_assignments(user_id: str) -> List[Dict]:
        db = get_db()
        asgns = await db.path_assignments.find(
            {"user_id": user_id}
        ).sort("assigned_at", -1).to_list(50)

        result = []
        for asgn in asgns:
            asgn["_id"] = str(asgn["_id"])
            path_doc = None
            try:
                path_doc = await db.learning_paths.find_one({"_id": ObjectId(asgn.get("path_id", ""))})
            except Exception:
                pass
            asgn["path_title"]       = path_doc.get("title", "")       if path_doc else ""
            asgn["path_category"]    = path_doc.get("category", "")    if path_doc else ""
            asgn["path_description"] = path_doc.get("description", "") if path_doc else ""
            asgn["path_priority"]    = path_doc.get("priority", "medium") if path_doc else "medium"
            asgn["courses"]          = path_doc.get("courses", [])     if path_doc else []
            asgn["milestones"]       = path_doc.get("milestones", [])  if path_doc else []
            # Resolve assigned_by display name
            assigned_by_id = asgn.get("assigned_by", "")
            if assigned_by_id:
                try:
                    ab_user = await db.users.find_one(
                        {"_id": ObjectId(assigned_by_id)}, {"full_name": 1, "role": 1}
                    )
                    asgn["assigned_by_name"] = (ab_user or {}).get("full_name", "Manager")
                    asgn["assigned_by_role"] = (ab_user or {}).get("role", "manager")
                except Exception:
                    asgn["assigned_by_name"] = "Manager"
                    asgn["assigned_by_role"] = "manager"
            else:
                asgn["assigned_by_name"] = "Manager"
                asgn["assigned_by_role"] = "manager"
            for f in ("assigned_at", "deadline", "completed_at"):
                v = asgn.get(f)
                if isinstance(v, datetime):
                    asgn[f] = v.isoformat()
            result.append(asgn)
        return result

    @staticmethod
    async def complete_path_item(
        path_assignment_id: str, user_id: str, item_key: str
    ) -> Dict[str, Any]:
        db = get_db()
        try:
            oid = ObjectId(path_assignment_id)
        except Exception:
            return {"success": False, "message": "Invalid assignment ID"}

        asgn = await db.path_assignments.find_one({"_id": oid, "user_id": user_id})
        if not asgn:
            return {"success": False, "message": "Assignment not found"}

        item_completion = dict(asgn.get("item_completion") or {})
        item_completion[item_key] = True
        total = len(item_completion)
        done = sum(1 for v in item_completion.values() if v)
        new_progress = round(done / total * 100) if total else 0
        new_status = "completed" if new_progress >= 100 else "in_progress"
        update: Dict = {"item_completion": item_completion, "progress": new_progress, "status": new_status}
        if new_status == "completed":
            update["completed_at"] = datetime.utcnow()
        await db.path_assignments.update_one({"_id": oid}, {"$set": update})
        return {"success": True, "progress": new_progress, "status": new_status}

    @staticmethod
    async def get_org_path_metrics() -> Dict[str, Any]:
        db = get_db()
        total_paths = await db.learning_paths.count_documents({"is_active": True})
        total_asgns, completed_asgns = await asyncio.gather(
            db.path_assignments.count_documents({}),
            db.path_assignments.count_documents({"status": "completed"}),
        )
        active_users = await db.path_assignments.distinct("user_id", {
            "status": {"$in": ["in_progress", "pending"]}
        })
        agg = await db.path_assignments.aggregate([
            {"$group": {"_id": None, "avg": {"$avg": "$progress"}}}
        ]).to_list(1)
        avg_progress = round(agg[0]["avg"]) if agg else 0
        return {
            "total_paths": total_paths,
            "total_path_assignments": total_asgns,
            "completed_path_assignments": completed_asgns,
            "active_path_learners": len(active_users),
            "avg_path_progress": avg_progress,
            "completion_rate": round(completed_asgns / total_asgns * 100) if total_asgns else 0,
        }


# ================================================================
# PERSONAL ROADMAPS  (Phase 2)
# Collection: personal_roadmaps  (separate from readiness `roadmaps`)
# ================================================================

class RoadmapService:
    """User-defined career goal roadmaps. Optional; do not override readiness scoring."""

    @staticmethod
    async def create_roadmap(
        *,
        user_id: str,
        title: str,
        goal: str = "",
        milestones: Optional[List[str]] = None,
        learning_targets: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        db = get_db()
        now = datetime.utcnow()
        milestone_docs = [
            {"title": m.strip(), "completed": False, "completed_at": None}
            for m in (milestones or []) if m.strip()
        ]
        doc = {
            "user_id": user_id,
            "title": title.strip(),
            "goal": goal.strip(),
            "milestones": milestone_docs,
            "learning_targets": [t.strip() for t in (learning_targets or []) if t.strip()],
            "progress": 0,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
        result = await db.personal_roadmaps.insert_one(doc)
        return {"roadmap_id": str(result.inserted_id), "title": title.strip()}

    @staticmethod
    async def get_user_roadmaps(user_id: str) -> List[Dict]:
        db = get_db()
        docs = await db.personal_roadmaps.find(
            {"user_id": user_id, "is_active": True}
        ).sort("created_at", -1).to_list(20)
        result = []
        for doc in docs:
            doc["_id"] = str(doc["_id"])
            for f in ("created_at", "updated_at"):
                v = doc.get(f)
                if isinstance(v, datetime):
                    doc[f] = v.isoformat()
            result.append(doc)
        return result

    @staticmethod
    async def complete_milestone(
        roadmap_id: str, user_id: str, milestone_idx: int
    ) -> Dict[str, Any]:
        db = get_db()
        try:
            oid = ObjectId(roadmap_id)
        except Exception:
            return {"success": False, "message": "Invalid roadmap ID"}
        doc = await db.personal_roadmaps.find_one({"_id": oid, "user_id": user_id})
        if not doc:
            return {"success": False, "message": "Roadmap not found"}
        milestones = list(doc.get("milestones") or [])
        if milestone_idx < 0 or milestone_idx >= len(milestones):
            return {"success": False, "message": "Invalid milestone index"}
        milestones[milestone_idx]["completed"] = True
        milestones[milestone_idx]["completed_at"] = datetime.utcnow().isoformat()
        total = len(milestones)
        done = sum(1 for m in milestones if m.get("completed"))
        new_progress = round(done / total * 100) if total else 0
        await db.personal_roadmaps.update_one(
            {"_id": oid},
            {"$set": {"milestones": milestones, "progress": new_progress, "updated_at": datetime.utcnow()}},
        )
        return {"success": True, "progress": new_progress, "done": done, "total": total}

    @staticmethod
    async def delete_roadmap(roadmap_id: str, user_id: str) -> bool:
        db = get_db()
        try:
            oid = ObjectId(roadmap_id)
        except Exception:
            return False
        result = await db.personal_roadmaps.update_one(
            {"_id": oid, "user_id": user_id}, {"$set": {"is_active": False}}
        )
        return result.modified_count > 0


# ================================================================
# LEARNING CONSISTENCY ENGINE  (Phase 5)
# ================================================================

class ConsistencyEngine:
    """
    Streaks · inactivity · velocity · engagement score · momentum.
    Sources: course_assignments, exam_assignments
    """

    @staticmethod
    async def get_consistency_metrics(user_id: str) -> Dict[str, Any]:
        db = get_db()
        now = datetime.utcnow()
        last_30d = now - timedelta(days=30)

        course_asgns, exam_asgns = await asyncio.gather(
            db.course_assignments.find({"user_id": user_id}).sort("assigned_at", -1).to_list(100),
            db.exam_assignments.find({"user_id": user_id}).sort("submitted_at", -1).to_list(50),
        )

        activity_dates: List[datetime] = []
        for a in course_asgns:
            if a.get("status") in ("in_progress", "completed"):
                ts = a.get("completed_at") or a.get("assigned_at")
                if isinstance(ts, datetime):
                    activity_dates.append(ts)
        for e in exam_asgns:
            ts = e.get("submitted_at")
            if isinstance(ts, datetime):
                activity_dates.append(ts)

        activity_dates.sort(reverse=True)
        last_activity_at = activity_dates[0] if activity_dates else None
        inactive_days = (now - last_activity_at).days if last_activity_at else 999

        # Streak: consecutive days with any activity ending at most-recent date
        streak_days = 0
        if activity_dates:
            seen_dates = {d.date() for d in activity_dates}
            check = last_activity_at.date() if last_activity_at else None
            while check and check in seen_dates:
                streak_days += 1
                check = check - timedelta(days=1)

        velocity_30d = sum(
            1 for a in course_asgns
            if a.get("status") == "completed"
            and isinstance(a.get("completed_at"), datetime)
            and a["completed_at"] >= last_30d
        )

        completed_exams = [e for e in exam_asgns if e.get("status") == "completed" and e.get("score") is not None]
        passed_exams = [e for e in completed_exams if (e.get("score") or 0) >= 60]
        exam_pass_rate = round(len(passed_exams) / len(completed_exams) * 100) if completed_exams else 0

        # Engagement score (0-100)
        active_bonus = 30 if inactive_days <= 7 else (15 if inactive_days <= 14 else 0)
        streak_bonus = min(30, streak_days * 2)
        velocity_bonus = min(20, velocity_30d * 7)
        exam_bonus = round(exam_pass_rate * 0.20)
        engagement_score = active_bonus + streak_bonus + velocity_bonus + exam_bonus

        if inactive_days > 14:
            momentum = "inactive"
        elif streak_days >= 5:
            momentum = "improving"
        elif velocity_30d >= 2:
            momentum = "stable"
        else:
            momentum = "declining"

        return {
            "user_id": user_id,
            "streak_days": streak_days,
            "inactive_days": inactive_days,
            "velocity_30d": velocity_30d,
            "exam_pass_rate": exam_pass_rate,
            "engagement_score": engagement_score,
            "momentum": momentum,
            "last_activity_at": last_activity_at.isoformat() if last_activity_at else None,
            "total_courses": len(course_asgns),
            "completed_courses": sum(1 for a in course_asgns if a.get("status") == "completed"),
            "total_exams": len(exam_asgns),
        }
