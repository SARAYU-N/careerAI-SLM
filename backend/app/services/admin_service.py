from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta
from bson import ObjectId
from app.core.database import get_db
import logging
import re

logger = logging.getLogger(__name__)


class AdminService:
    """Service for enterprise admin dashboard analytics and management."""

    @staticmethod
    def _deep_serialize(obj: Any) -> Any:
        """Recursively convert ObjectId → str and datetime → ISO string."""
        if isinstance(obj, dict):
            return {
                ("id" if k == "_id" else k): AdminService._deep_serialize(v)
                for k, v in obj.items()
            }
        if isinstance(obj, list):
            return [AdminService._deep_serialize(i) for i in obj]
        if isinstance(obj, ObjectId):
            return str(obj)
        if isinstance(obj, datetime):
            return obj.isoformat()
        return obj

    # ==================== ANALYTICS & STATS ====================

    @staticmethod
    async def get_overview_stats() -> Dict[str, Any]:
        """Get high-level statistics for the dashboard widgets."""
        db = get_db()

        # Candidate users only (exclude admins from employee counts)
        total_employees = await db.users.count_documents({"role": "candidate"})
        total_users = await db.users.count_documents({})
        total_resumes = await db.resumes.count_documents({})
        total_assessments = await db.company_exams.count_documents({"active": True})
        total_managers = await db.users.count_documents({"role": "manager", "is_active": True})
        total_departments = await db.departments.count_documents({"is_active": True})

        # Active users (last 24 hours)
        last_24h = datetime.utcnow() - timedelta(hours=24)
        active_users = await db.users.count_documents({"last_login": {"$gt": last_24h}})

        # Employees with no resume uploaded
        employees_cursor = db.users.find({"role": "candidate"}, {"_id": 1})
        all_emp_ids = [str(u["_id"]) async for u in employees_cursor]
        employees_with_resume = await db.resumes.distinct("user_id")
        missing_resume_count = len([eid for eid in all_emp_ids if eid not in employees_with_resume])

        # Flagged / disabled users
        flagged_users = await db.users.count_documents({"is_active": False})

        # Growth metrics (new users this week vs last week)
        last_7d = datetime.utcnow() - timedelta(days=7)
        last_14d = datetime.utcnow() - timedelta(days=14)
        new_this_week = await db.users.count_documents({"created_at": {"$gt": last_7d}})
        new_last_week = await db.users.count_documents({"created_at": {"$gt": last_14d, "$lt": last_7d}})
        growth = 0
        if new_last_week > 0:
            growth = round(((new_this_week - new_last_week) / new_last_week) * 100, 1)
        elif new_this_week > 0:
            growth = 100.0

        # Resume scores aggregated across employees
        scores_pipeline = [
            {"$match": {"resume_scores": {"$exists": True, "$ne": []}}},
            {"$project": {"latest_score": {"$arrayElemAt": ["$resume_scores", -1]}}},
            {"$group": {"_id": None, "avg": {"$avg": "$latest_score.score"}, "count": {"$sum": 1}}}
        ]
        scores_agg = await db.users.aggregate(scores_pipeline).to_list(1)
        avg_resume_score = round(scores_agg[0]["avg"], 1) if scores_agg else 0
        employees_with_score = scores_agg[0]["count"] if scores_agg else 0

        # Interview scores — aggregate from final_report.average_score (0-100 normalised)
        interview_pipeline = [
            {"$match": {"status": "completed", "final_report.average_score": {"$exists": True}}},
            {"$group": {"_id": None, "avg": {"$avg": "$final_report.average_score"}, "count": {"$sum": 1}}}
        ]
        int_agg = await db.interview_sessions.aggregate(interview_pipeline).to_list(1)
        avg_interview_score = round(int_agg[0]["avg"], 1) if int_agg else 0
        # Fall back to a simple count when no completed session has a report yet
        if not int_agg:
            total_interviews_taken = await db.interview_sessions.count_documents({"status": "completed"})
        else:
            total_interviews_taken = int_agg[0]["count"]

        # Assessment completions (uses exam_assignments, not exam_submissions)
        total_exam_submissions = await db.exam_assignments.count_documents({"status": "completed"})

        # Skill distribution — merge skills + extracted_skills so the chart populates
        # even when skills field is empty but extracted_skills has resume data
        skill_pipeline = [
            {"$project": {"merged_skills": {"$setUnion": [
                {"$ifNull": ["$skills", []]},
                {"$ifNull": ["$extracted_skills", []]}
            ]}}},
            {"$unwind": "$merged_skills"},
            {"$group": {"_id": "$merged_skills", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 10}
        ]
        top_skills_cursor = db.users.aggregate(skill_pipeline)
        top_skills = [{"skill": d["_id"], "count": d["count"]} async for d in top_skills_cursor]

        # Weak skill areas (missing skills most commonly)
        weak_pipeline = [
            {"$unwind": "$missing_skills"},
            {"$group": {"_id": "$missing_skills", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 8}
        ]
        weak_cursor = db.users.aggregate(weak_pipeline)
        weak_skills = [{"skill": d["_id"], "count": d["count"]} async for d in weak_cursor]

        return {
            "total_users": total_users,
            "total_employees": total_employees,
            "total_managers": total_managers,
            "total_departments": total_departments,
            "active_users": active_users,
            "total_resumes": total_resumes,
            "total_interviews": total_interviews_taken,
            "total_assessments": total_assessments,
            "total_exam_submissions": total_exam_submissions,
            "flagged_users": flagged_users,
            "missing_resume_count": missing_resume_count,
            "user_growth": growth,
            "avg_resume_score": avg_resume_score,
            "avg_interview_score": avg_interview_score,
            "employees_with_score": employees_with_score,
            "top_skills": top_skills,
            "weak_skills": weak_skills,
        }

    @staticmethod
    async def get_employee_details() -> List[Dict[str, Any]]:
        """Get all employee data with resume scores, interview scores, assessment stats."""
        db = get_db()
        employees_cursor = db.users.find({"role": "candidate"})
        employees = await employees_cursor.to_list(200)

        result = []
        for emp in employees:
            emp_id = str(emp["_id"])

            # Latest resume score (from score history)
            resume_scores = emp.get("resume_scores", [])
            latest_resume_score = resume_scores[-1]["score"] if resume_scores else None
            resume_score_history = [s["score"] for s in resume_scores]

            # Latest interview score
            latest_interview = await db.interview_sessions.find_one(
                {"user_id": emp_id, "status": "completed"},
                sort=[("created_at", -1)]
            )
            interview_score = None
            if latest_interview:
                fr = latest_interview.get("final_report") or {}
                interview_score = (
                    latest_interview.get("overall_score")
                    or fr.get("average_score")
                    or fr.get("overall_score")
                )

            # Assessment submissions (completed exam_assignments)
            submissions_cursor = db.exam_assignments.find({"user_id": emp_id, "status": "completed"})
            submissions = await submissions_cursor.to_list(100)
            assessments_count = len(submissions)
            avg_assessment_score = None
            if submissions:
                scores = [s.get("score", 0) for s in submissions if s.get("score") is not None]
                avg_assessment_score = round(sum(scores) / len(scores), 1) if scores else None

            # Has resume?
            has_resume = await db.resumes.find_one({"user_id": emp_id}) is not None

            # Current roadmap progress
            roadmap_doc = await db.roadmaps.find_one({"user_id": emp_id})
            roadmap_progress = 0
            if roadmap_doc:
                steps = roadmap_doc.get("steps", [])
                if steps:
                    completed = sum(1 for s in steps if s.get("completed"))
                    roadmap_progress = round(completed / len(steps) * 100)

            # Readiness = weighted average of scores
            scores_for_readiness = [s for s in [latest_resume_score, interview_score, avg_assessment_score] if s is not None]
            readiness = round(sum(scores_for_readiness) / len(scores_for_readiness)) if scores_for_readiness else 0

            result.append({
                "_id": emp_id,
                "full_name": emp.get("full_name", ""),
                "email": emp.get("email", ""),
                "role": emp.get("role", "candidate"),
                "is_active": emp.get("is_active", True),
                "skills": emp.get("skills", []),
                "extracted_skills": emp.get("extracted_skills", []),
                "missing_skills": emp.get("missing_skills", []),
                "has_resume": has_resume,
                "resume_score": latest_resume_score,
                "resume_score_history": resume_score_history,
                "interview_score": interview_score,
                "assessments_count": assessments_count,
                "avg_assessment_score": avg_assessment_score,
                "roadmap_progress": roadmap_progress,
                "readiness": readiness,
                "last_login": emp.get("last_login"),
                "created_at": emp.get("created_at"),
            })

        return result

    @staticmethod
    async def get_recent_activity(limit: int = 20) -> List[Dict[str, Any]]:
        """Get recent activity feed across users."""
        db = get_db()
        activities = []

        # Recent resume analyses
        recent_resumes = await db.resumes.find().sort("uploaded_at", -1).limit(5).to_list(5)
        for r in recent_resumes:
            user = None
            if r.get("user_id"):
                try:
                    user = await db.users.find_one({"_id": ObjectId(r["user_id"])})
                except Exception:
                    pass
            activities.append({
                "type": "resume_upload",
                "user": user.get("full_name", "Unknown") if user else "Unknown",
                "detail": f"Uploaded resume: {r.get('original_filename', 'file')}",
                "timestamp": r.get("uploaded_at"),
            })

        # Recent interviews
        recent_interviews = await db.interview_sessions.find(
            {"status": "completed"}
        ).sort("created_at", -1).limit(5).to_list(5)
        for iv in recent_interviews:
            user = None
            if iv.get("user_id"):
                try:
                    user = await db.users.find_one({"_id": ObjectId(iv["user_id"])})
                except Exception:
                    pass
            fr_iv = iv.get("final_report") or {}
            score = iv.get("overall_score") or fr_iv.get("average_score") or fr_iv.get("overall_score") or 0
            activities.append({
                "type": "interview",
                "user": user.get("full_name", "Unknown") if user else "Unknown",
                "detail": f"Completed AI interview — score: {score}%",
                "timestamp": iv.get("created_at"),
            })

        # Recent exam submissions (from exam_assignments collection)
        recent_exams = await db.exam_assignments.find({"status": "completed"}).sort("submitted_at", -1).limit(5).to_list(5)
        for ex in recent_exams:
            user_id_val = ex.get("user_id")
            user = None
            if user_id_val:
                try:
                    user = await db.users.find_one({"_id": ObjectId(user_id_val)})
                except Exception:
                    pass
            score = ex.get("score")
            activities.append({
                "type": "assessment",
                "user": (user or {}).get("full_name", ex.get("user_name", "Unknown")),
                "detail": f"Completed exam: \"{ex.get('exam_title', 'Assessment')}\"" + (f" — score: {score:.0f}%" if score is not None else ""),
                "timestamp": ex.get("submitted_at"),
            })

        # Sort by timestamp descending
        activities.sort(key=lambda x: x.get("timestamp") or datetime.min, reverse=True)
        return activities[:limit]

    @staticmethod
    async def get_resume_score_trends(days: int = 30) -> List[Dict[str, Any]]:
        """Get resume score trends over time."""
        db = get_db()
        start = datetime.utcnow() - timedelta(days=days)
        pipeline = [
            {"$match": {"uploaded_at": {"$gt": start}}},
            # resumes.user_id is stored as a string; users._id is ObjectId.
            # Convert _id to string first so the lookup join succeeds.
            {"$lookup": {
                "from": "users",
                "let": {"uid": "$user_id"},
                "pipeline": [
                    {"$addFields": {"_id_str": {"$toString": "$_id"}}},
                    {"$match": {"$expr": {"$eq": ["$_id_str", "$$uid"]}}},
                    {"$project": {"resume_scores": 1}},
                ],
                "as": "_user",
            }},
            {"$project": {
                "date": {"$dateToString": {"format": "%Y-%m-%d", "date": "$uploaded_at"}},
                "score": {"$arrayElemAt": [{"$map": {"input": "$_user", "as": "u", "in": {
                    "$arrayElemAt": [{"$map": {"input": {"$ifNull": ["$$u.resume_scores", []]}, "as": "s", "in": "$$s.score"}}, -1]
                }}}, 0]}
            }},
            {"$group": {"_id": "$date", "avg_score": {"$avg": "$score"}, "uploads": {"$sum": 1}}},
            {"$sort": {"_id": 1}}
        ]
        try:
            result = await db.resumes.aggregate(pipeline).to_list(None)
            return [{"date": r["_id"], "avg_score": round(r["avg_score"] or 0, 1), "uploads": r["uploads"]} for r in result]
        except Exception as e:
            logger.error(f"Resume score trends error: {e}")
            return []

    @staticmethod
    async def get_llm_usage_stats(days: int = 7) -> List[Dict[str, Any]]:
        """Get LLM usage analytics for charts."""
        db = get_db()
        start_date = datetime.utcnow() - timedelta(days=days)
        pipeline = [
            {"$match": {"timestamp": {"$gt": start_date}}},
            {"$group": {
                "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$timestamp"}},
                "total_calls": {"$sum": 1},
                "total_tokens": {"$sum": "$tokens"},
                "avg_latency": {"$avg": "$latency_ms"}
            }},
            {"$sort": {"_id": 1}}
        ]
        try:
            cursor = db.llm_usage.aggregate(pipeline)
            return await cursor.to_list(None)
        except Exception:
            return []

    @staticmethod
    async def get_activity_timeline(days: int = 7) -> List[Dict[str, Any]]:
        """Get system activity timeline (interviews, uploads, etc.)"""
        db = get_db()
        result = []
        for i in range(days - 1, -1, -1):
            day_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=i)
            day_end = day_start + timedelta(days=1)
            interviews = await db.interview_sessions.count_documents({
                "created_at": {"$gte": day_start, "$lt": day_end}
            })
            resumes = await db.resumes.count_documents({
                "uploaded_at": {"$gte": day_start, "$lt": day_end}
            })
            result.append({
                "date": day_start.strftime("%Y-%m-%d"),
                "interviews": interviews,
                "resumes": resumes,
            })
        return result

    # ==================== USER MANAGEMENT ====================

    @staticmethod
    async def list_users(
        page: int = 1,
        limit: int = 10,
        role: Optional[str] = None,
        search: Optional[str] = None,
        department_id: Optional[str] = None,
        manager_id: Optional[str] = None,
        is_active: Optional[bool] = None,
        batch: Optional[str] = None,
    ) -> Dict[str, Any]:
        """List users with pagination, filters, and dept/manager enrichment."""
        db = get_db()
        query: Dict[str, Any] = {}
        if role:
            query["role"] = role
        if search:
            query["$or"] = [
                {"email": {"$regex": search, "$options": "i"}},
                {"full_name": {"$regex": search, "$options": "i"}},
                {"employee_id": {"$regex": search, "$options": "i"}},
            ]
        if department_id:
            query["department_id"] = department_id
        if manager_id:
            query["manager_id"] = manager_id
        if is_active is not None:
            query["is_active"] = is_active
        if batch:
            query["batch"] = {"$regex": batch, "$options": "i"}

        total = await db.users.count_documents(query)
        users = await db.users.find(query).sort("full_name", 1).skip((page - 1) * limit).limit(limit).to_list(limit)

        # Build lookup maps for dept and manager names (avoid N+1 queries)
        dept_ids = {u.get("department_id") for u in users if u.get("department_id")}
        mgr_ids = {u.get("manager_id") for u in users if u.get("manager_id")}

        dept_map: Dict[str, str] = {}
        if dept_ids:
            from bson import ObjectId as ObjId
            for did in dept_ids:
                try:
                    dept = await db.departments.find_one({"_id": ObjId(did)}, {"name": 1})
                    if dept:
                        dept_map[did] = dept.get("name", "")
                except Exception:
                    pass

        mgr_map: Dict[str, str] = {}
        if mgr_ids:
            for mid in mgr_ids:
                try:
                    mgr = await db.users.find_one({"_id": ObjectId(mid)}, {"full_name": 1})
                    if mgr:
                        mgr_map[mid] = mgr.get("full_name", "")
                except Exception:
                    pass

        for user in users:
            user["_id"] = str(user["_id"])
            user.pop("password", None)
            dept_id_val = user.get("department_id")
            mgr_id_val = user.get("manager_id")
            user["department_name"] = dept_map.get(dept_id_val, "") if dept_id_val else ""
            user["manager_name"] = mgr_map.get(mgr_id_val, "") if mgr_id_val else ""

        return {"users": users, "total": total, "page": page, "pages": (total + limit - 1) // limit}

    @staticmethod
    async def get_user_full_profile(user_id: str) -> Optional[Dict[str, Any]]:
        """Get complete enterprise intelligence profile — all sections deep-serialized."""
        db = get_db()
        ds = AdminService._deep_serialize

        try:
            user = await db.users.find_one({"_id": ObjectId(user_id)})
        except Exception:
            return None
        if not user:
            return None
        user = ds(user)
        user.pop("password", None)

        # ── Resume history ──────────────────────────────────────────
        resumes: List[Dict] = []
        raw_resumes: List[Dict] = []
        try:
            raw_resumes = await db.resumes.find({"user_id": user_id}).sort("uploaded_at", -1).to_list(5)
            resumes = [ds(r) for r in raw_resumes]
        except Exception as e:
            logger.warning(f"Profile: resumes failed for {user_id}: {e}")

        # ── All resume analyses ──────────────────────────────────────
        all_analyses: List[Dict] = []
        latest_analysis: Optional[Dict] = None
        try:
            raw_analyses = await db.analysis_results.find(
                {"user_id": user_id}
            ).sort("analyzed_at", -1).to_list(20)
            all_analyses = [ds(a) for a in raw_analyses]
            if all_analyses:
                latest_analysis = all_analyses[0]
        except Exception as e:
            logger.warning(f"Profile: analyses failed for {user_id}: {e}")

        # ── Interview history ────────────────────────────────────────
        interviews: List[Dict] = []
        raw_ivs: List[Dict] = []
        try:
            raw_ivs = await db.interview_sessions.find(
                {"user_id": user_id, "status": "completed"}
            ).sort("created_at", -1).to_list(20)
            for iv in raw_ivs:
                serialized = ds(iv)
                serialized.pop("transcript", None)
                serialized.pop("interview_state", None)
                fr = serialized.get("final_report") or {}
                serialized["score"] = (
                    serialized.get("overall_score")
                    or fr.get("average_score")
                    or fr.get("overall_score")
                )
                interviews.append(serialized)
        except Exception as e:
            logger.warning(f"Profile: interviews failed for {user_id}: {e}")

        # ── Company exam assignments ─────────────────────────────────
        exam_assignments: List[Dict] = []
        raw_ea: List[Dict] = []
        now_utc = datetime.utcnow()
        try:
            raw_ea = await db.exam_assignments.find(
                {"user_id": user_id}
            ).sort("assigned_at", -1).to_list(50)
            for ea in raw_ea:
                serialized = ds(ea)
                if not serialized.get("exam_title"):
                    try:
                        exam_doc = await db.company_exams.find_one(
                            {"_id": ObjectId(ea.get("exam_id", ""))}, {"title": 1, "topic": 1}
                        )
                        if exam_doc:
                            serialized["exam_title"] = exam_doc.get("title", "")
                            serialized["exam_topic"] = exam_doc.get("topic", "")
                    except Exception:
                        pass
                # Compute overdue at read time
                raw_dl = ea.get("deadline")
                if isinstance(raw_dl, datetime) and serialized.get("status") == "pending" and raw_dl < now_utc:
                    serialized["status"] = "overdue"
                exam_assignments.append(serialized)
        except Exception as e:
            logger.warning(f"Profile: exam_assignments failed for {user_id}: {e}")

        # ── Self-assessment history (SQLite-backed; sourced from exam_assignments completed) ──
        submissions: List[Dict] = []

        # ── Learning roadmap ─────────────────────────────────────────
        roadmap: Optional[Dict] = None
        try:
            raw_roadmap = await db.roadmaps.find_one({"user_id": user_id})
            if raw_roadmap:
                roadmap = ds(raw_roadmap)
        except Exception as e:
            logger.warning(f"Profile: roadmap failed for {user_id}: {e}")

        # ── Admin assignments ────────────────────────────────────────
        assignments: List[Dict] = []
        try:
            raw_assign = await db.admin_assignments.find(
                {"user_id": user_id}
            ).sort("assigned_at", -1).to_list(50)
            assignments = [ds(a) for a in raw_assign]
        except Exception as e:
            logger.warning(f"Profile: admin_assignments failed for {user_id}: {e}")

        # ── Notifications ────────────────────────────────────────────
        notifications: List[Dict] = []
        try:
            raw_notifs = await db.notifications.find(
                {"user_id": user_id}
            ).sort("created_at", -1).to_list(20)
            notifications = [ds(n) for n in raw_notifs]
        except Exception as e:
            logger.warning(f"Profile: notifications failed for {user_id}: {e}")

        # ── Resume score history ─────────────────────────────────────
        resume_scores = user.get("resume_scores") or []
        if not resume_scores and all_analyses:
            resume_scores = [
                {"score": a.get("final_readiness_score", 0), "analyzed_at": a.get("analyzed_at", "")}
                for a in all_analyses
                if a.get("final_readiness_score") is not None
            ]

        # ── Skills from latest analysis ──────────────────────────────
        extracted_skills: List[str] = user.get("extracted_skills") or []
        matching_skills: List[str] = []
        missing_skills: List[str] = []
        if latest_analysis:
            extracted_skills = extracted_skills or latest_analysis.get("top_skills") or []
            matching_skills = latest_analysis.get("matched_skills") or latest_analysis.get("matching_skills") or []
            missing_skills = latest_analysis.get("missing_skills") or []

        # ── Skill evolution (oldest → newest) ───────────────────────
        skill_evolution = [
            {
                "date": a.get("analyzed_at", ""),
                "score": a.get("final_readiness_score"),
                "skills": (a.get("matched_skills") or a.get("top_skills") or [])[:10],
                "missing": (a.get("missing_skills") or [])[:5],
            }
            for a in reversed(all_analyses)
        ]

        # ── Stagnant skills (in gap reports across 2+ analyses) ──────
        stagnant_skills: List[str] = []
        if len(all_analyses) >= 2:
            miss_counter: Dict[str, int] = {}
            for a in all_analyses:
                for sk in (a.get("missing_skills") or []):
                    if isinstance(sk, str):
                        miss_counter[sk] = miss_counter.get(sk, 0) + 1
            stagnant_skills = [
                sk for sk, cnt in sorted(miss_counter.items(), key=lambda x: -x[1]) if cnt >= 2
            ][:8]

        # ── Recommended next skills (from latest gap analysis) ───────
        recommended_skills: List[str] = []
        if latest_analysis:
            raw_rec = (
                latest_analysis.get("critical_missing")
                or latest_analysis.get("moderate_missing")
                or []
            )
            if not raw_rec:
                lp = latest_analysis.get("learning_plan") or []
                raw_rec = [item.get("skill", "") for item in lp if isinstance(item, dict)]
            recommended_skills = [s for s in raw_rec if isinstance(s, str) and s][:8]

        # ── Roadmap metrics ──────────────────────────────────────────
        roadmap_steps = (roadmap or {}).get("steps", [])
        roadmap_pct: Optional[int] = None
        learning_velocity: Optional[float] = None
        if roadmap_steps:
            completed_step_count = sum(1 for s in roadmap_steps if s.get("completed"))
            roadmap_pct = round(completed_step_count / len(roadmap_steps) * 100)
            if completed_step_count > 0:
                learning_velocity = round(completed_step_count / 4.3, 1)

        # ── Project readiness composite (resume 35% / interview 30% / exam 20% / roadmap 15%) ──
        resume_score = resume_scores[-1].get("score") if resume_scores else None
        interview_score = interviews[0].get("score") if interviews else None
        exam_score_list = [
            ea.get("score") for ea in exam_assignments
            if ea.get("status") == "completed" and ea.get("score") is not None
        ]
        avg_exam_score = round(sum(exam_score_list) / len(exam_score_list), 1) if exam_score_list else None

        readiness_components: List[Dict] = []
        readiness_score: Optional[float] = None
        weighted = 0.0
        weight_total = 0.0
        if resume_score is not None:
            weighted += resume_score * 0.35; weight_total += 0.35
            readiness_components.append({"label": "Resume",    "score": resume_score,    "weight": 35})
        if interview_score is not None:
            weighted += interview_score * 0.30; weight_total += 0.30
            readiness_components.append({"label": "Interview", "score": interview_score, "weight": 30})
        if avg_exam_score is not None:
            weighted += avg_exam_score * 0.20; weight_total += 0.20
            readiness_components.append({"label": "Exams",     "score": avg_exam_score, "weight": 20})
        if roadmap_pct is not None:
            weighted += roadmap_pct * 0.15; weight_total += 0.15
            readiness_components.append({"label": "Roadmap",   "score": roadmap_pct,    "weight": 15})
        if weight_total > 0:
            readiness_score = round(weighted / weight_total, 1)

        # ── Consistency score (resume score trend) ───────────────────
        consistency_score: Optional[int] = None
        if len(resume_scores) >= 2:
            score_vals = [s.get("score", 0) for s in resume_scores if s.get("score") is not None]
            if len(score_vals) >= 2:
                diffs = [score_vals[i + 1] - score_vals[i] for i in range(len(score_vals) - 1)]
                avg_change = sum(diffs) / len(diffs)
                consistency_score = min(100, max(0, round(50 + avg_change * 2)))

        # ── Discipline score (exam completion + roadmap engagement) ──
        discipline_score: Optional[int] = None
        discipline_parts: List[int] = []
        if exam_assignments:
            done_count = sum(1 for ea in exam_assignments if ea.get("status") == "completed")
            discipline_parts.append(round(done_count / len(exam_assignments) * 100))
        if roadmap_pct is not None:
            discipline_parts.append(roadmap_pct)
        if discipline_parts:
            discipline_score = round(sum(discipline_parts) / len(discipline_parts))

        # ── Per-user activity timeline ───────────────────────────────
        activity_timeline: List[Dict] = []
        for iv in raw_ivs:
            iv_s = ds(iv)
            fr = iv_s.get("final_report") or {}
            sc = iv_s.get("overall_score") or fr.get("average_score") or fr.get("overall_score")
            activity_timeline.append({
                "type": "interview",
                "timestamp": iv_s.get("completed_at") or iv_s.get("created_at"),
                "title": "AI Interview Completed",
                "subtitle": f"Role: {iv_s.get('role') or 'General'}" + (f" · Score: {round(sc)}%" if sc is not None else ""),
                "score": sc,
            })
        for r in raw_resumes:
            r_s = ds(r)
            activity_timeline.append({
                "type": "resume",
                "timestamp": r_s.get("uploaded_at"),
                "title": "Resume Uploaded",
                "subtitle": r_s.get("original_filename") or r_s.get("filename") or "",
            })
        for ea in raw_ea:
            ea_s = ds(ea)
            status = ea_s.get("status", "pending")
            if status == "completed":
                activity_timeline.append({
                    "type": "exam",
                    "timestamp": ea_s.get("submitted_at") or ea_s.get("assigned_at"),
                    "title": "Exam Completed",
                    "subtitle": ea_s.get("exam_title") or "",
                    "score": ea_s.get("score"),
                })
            elif status == "overdue":
                activity_timeline.append({
                    "type": "exam_overdue",
                    "timestamp": ea_s.get("assigned_at"),
                    "title": "Exam Overdue",
                    "subtitle": ea_s.get("exam_title") or "",
                })
            else:
                activity_timeline.append({
                    "type": "exam_assigned",
                    "timestamp": ea_s.get("assigned_at"),
                    "title": "Exam Assigned",
                    "subtitle": ea_s.get("exam_title") or "",
                })
        activity_timeline.sort(key=lambda x: x.get("timestamp") or "", reverse=True)
        activity_timeline = activity_timeline[:10]

        return {
            **user,
            "resumes": resumes,
            "latest_analysis": latest_analysis,
            "all_analyses": all_analyses,
            "skill_evolution": skill_evolution,
            "stagnant_skills": stagnant_skills,
            "recommended_skills": recommended_skills,
            "interviews": interviews,
            "exam_submissions": submissions,
            "roadmap": roadmap,
            "assignments": assignments,
            "exam_assignments": exam_assignments,
            "notifications": notifications,
            "resume_scores": resume_scores,
            "extracted_skills": extracted_skills,
            "matching_skills": matching_skills,
            "missing_skills": missing_skills,
            "learning_velocity": learning_velocity,
            "consistency_score": consistency_score,
            "discipline_score": discipline_score,
            "activity_timeline": activity_timeline,
            "project_readiness": {
                "score": readiness_score,
                "components": readiness_components,
                "label": (
                    "Project Ready" if (readiness_score or 0) >= 75
                    else "Partially Ready" if (readiness_score or 0) >= 50
                    else "Needs Training"
                ),
            },
        }

    @staticmethod
    async def search_users_by_skills(
        skills: List[str],
        page: int = 1,
        limit: int = 20,
        mode: str = "all",
    ) -> Dict[str, Any]:
        """Search users who have specified skills.

        mode='all' → user must have every searched skill ($and).
        mode='any' → user must have at least one searched skill ($or), sorted by match count desc.
        """
        db = get_db()
        if not skills:
            return {"users": [], "total": 0}

        # Exact case-insensitive match per array element; re.escape handles C++, .NET, etc.
        def _skill_condition(s: str) -> dict:
            pattern = f"^{re.escape(s)}$"
            return {"$or": [
                {"skills": {"$regex": pattern, "$options": "i"}},
                {"extracted_skills": {"$regex": pattern, "$options": "i"}},
            ]}

        skill_conditions = [_skill_condition(s) for s in skills]
        operator = "$and" if mode == "all" else "$or"
        query = {"role": "candidate", operator: skill_conditions}
        total = await db.users.count_documents(query)
        users = await db.users.find(query).sort("full_name", 1).skip((page - 1) * limit).limit(limit).to_list(limit)

        result = []
        for u in users:
            uid = str(u["_id"])
            user_skills_lower = [x.lower() for x in (u.get("skills", []) + u.get("extracted_skills", []))]
            matched = [s for s in skills if s.lower() in user_skills_lower]
            resume_scores = u.get("resume_scores", [])
            latest_score = resume_scores[-1]["score"] if resume_scores else None
            result.append({
                "_id": uid,
                "full_name": u.get("full_name", ""),
                "email": u.get("email", ""),
                "skills": u.get("skills", []),
                "extracted_skills": u.get("extracted_skills", []),
                "matched_skills": matched,
                "match_count": len(matched),
                "resume_score": latest_score,
                "last_login": u.get("last_login"),
            })

        # In 'any' mode, surface the most-relevant employees first
        if mode == "any":
            result.sort(key=lambda x: x["match_count"], reverse=True)

        return {"users": result, "total": total, "page": page, "pages": (total + limit - 1) // limit}

    @staticmethod
    async def get_monitoring_stats() -> Dict[str, Any]:
        """Manager monitoring: pending exams, inactive users, completion rates."""
        db = get_db()

        # Pending / completed exam assignments
        # total_assignments must include all statuses (pending, overdue, completed)
        # so the completion rate is not inflated by excluding overdue documents.
        pending_count   = await db.exam_assignments.count_documents({"status": "pending"})
        completed_count = await db.exam_assignments.count_documents({"status": "completed"})
        overdue_count   = await db.exam_assignments.count_documents({"status": "overdue"})
        total_assignments = pending_count + completed_count + overdue_count
        exam_completion_rate = round(completed_count / total_assignments * 100) if total_assignments > 0 else 0

        # Pending assignments enriched with user + exam names
        pending_cursor = db.exam_assignments.find({"status": "pending"}).sort("assigned_at", -1).limit(20)
        pending_docs   = await pending_cursor.to_list(20)
        pending_list   = []
        for pa in pending_docs:
            user_id = pa.get("user_id", "")
            exam_id = pa.get("exam_id", "")
            user = exam = None
            try:
                user = await db.users.find_one({"_id": ObjectId(user_id)}, {"full_name": 1, "email": 1})
            except Exception:
                pass
            try:
                exam = await db.company_exams.find_one({"_id": ObjectId(exam_id)}, {"title": 1, "topic": 1})
            except Exception:
                pass
            assigned_at = pa.get("assigned_at")
            if isinstance(assigned_at, datetime):
                assigned_at = assigned_at.isoformat()
            pending_list.append({
                "user_id":    user_id,
                "user_name":  (user or {}).get("full_name", ""),
                "user_email": (user or {}).get("email", ""),
                "exam_title": (exam or {}).get("title") or pa.get("exam_title", "Unknown Exam"),
                "exam_topic": (exam or {}).get("topic", ""),
                "assigned_at": assigned_at,
            })

        # Inactive users — no login in 14+ days, or never logged in
        cutoff = datetime.utcnow() - timedelta(days=14)
        inactive_query = {
            "role": "candidate",
            "is_active": True,
            "$or": [
                {"last_login": None},
                {"last_login": {"$exists": False}},
                {"last_login": {"$lt": cutoff}},
            ]
        }
        inactive_count  = await db.users.count_documents(inactive_query)
        inactive_cursor = db.users.find(inactive_query, {"full_name": 1, "email": 1, "last_login": 1}).sort("last_login", 1).limit(20)
        inactive_docs   = await inactive_cursor.to_list(20)
        inactive_list   = []
        for u in inactive_docs:
            ll = u.get("last_login")
            if isinstance(ll, datetime):
                ll = ll.isoformat()
            inactive_list.append({
                "_id":       str(u["_id"]),
                "full_name": u.get("full_name", ""),
                "email":     u.get("email", ""),
                "last_login": ll,
            })

        # Exam completion rate per active exam
        exams_cursor     = db.company_exams.find({"active": True}, {"title": 1}).limit(10)
        exams_for_chart  = await exams_cursor.to_list(10)
        completion_by_exam = []
        for exam in exams_for_chart:
            eid   = str(exam["_id"])
            total = await db.exam_assignments.count_documents({"exam_id": eid})
            comp  = await db.exam_assignments.count_documents({"exam_id": eid, "status": "completed"})
            if total > 0:
                completion_by_exam.append({
                    "exam":            (exam.get("title") or "")[:28],
                    "assigned":        total,
                    "completed":       comp,
                    "completion_rate": round(comp / total * 100),
                })

        return {
            "pending_exam_count":    pending_count,
            "completed_exam_count":  completed_count,
            "total_assignments":     total_assignments,
            "exam_completion_rate":  exam_completion_rate,
            "pending_assignments":   pending_list,
            "inactive_count":        inactive_count,
            "inactive_users":        inactive_list,
            "completion_by_exam":    completion_by_exam,
        }

    @staticmethod
    async def get_employees_missing_resume() -> List[Dict[str, Any]]:
        """Return list of employees who have not uploaded a resume."""
        db = get_db()
        employees_cursor = db.users.find({"role": "candidate", "is_active": True})
        employees = await employees_cursor.to_list(200)
        employees_with_resume = set(await db.resumes.distinct("user_id"))
        missing = []
        for emp in employees:
            emp_id = str(emp["_id"])
            if emp_id not in employees_with_resume:
                missing.append({
                    "_id": emp_id,
                    "full_name": emp.get("full_name", ""),
                    "email": emp.get("email", ""),
                    "last_login": emp.get("last_login"),
                })
        return missing

    @staticmethod
    async def update_user_status(user_id: str, is_active: bool) -> bool:
        db = get_db()
        result = await db.users.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"is_active": is_active, "updated_at": datetime.utcnow()}}
        )
        return result.modified_count > 0

    # ==================== AUDIT LOGS ====================

    @staticmethod
    async def log_action(admin_id: str, action: str, target_id: str, target_type: str, details: Dict[str, Any]):
        db = get_db()
        await db.audit_logs.insert_one({
            "admin_id": admin_id, "action": action,
            "target_id": target_id, "target_type": target_type,
            "details": details, "timestamp": datetime.utcnow()
        })

    @staticmethod
    async def get_audit_logs(limit: int = 50) -> List[Dict[str, Any]]:
        db = get_db()
        logs = await db.audit_logs.find().sort("timestamp", -1).limit(limit).to_list(limit)
        for log in logs:
            log["_id"] = str(log["_id"])
        return logs

    # ==================== EXAM ANALYTICS ====================

    @staticmethod
    async def get_org_exam_analytics() -> Dict[str, Any]:
        """Organization-level exam analytics for admin dashboard."""
        db = get_db()

        total_exams    = await db.company_exams.count_documents({"active": True})
        total_assigned = await db.exam_assignments.count_documents({})
        total_done     = await db.exam_assignments.count_documents({"status": "completed"})
        total_pending  = await db.exam_assignments.count_documents({"status": {"$in": ["pending", "overdue"]}})
        total_overdue  = await db.exam_assignments.count_documents({"status": "overdue"})

        # Avg score across all completed assignments
        score_pipeline = [
            {"$match": {"status": "completed", "score": {"$ne": None}}},
            {"$group": {"_id": None, "avg": {"$avg": "$score"}, "count": {"$sum": 1}}}
        ]
        score_agg = await db.exam_assignments.aggregate(score_pipeline).to_list(1)
        avg_score = round(score_agg[0]["avg"], 1) if score_agg else None

        # Per-exam breakdown (top 10 by assignment count)
        exams = await db.company_exams.find({"active": True}).sort("created_at", -1).to_list(50)
        per_exam = []
        for exam in exams:
            eid = str(exam["_id"])
            asgn = await db.exam_assignments.count_documents({"exam_id": eid})
            done = await db.exam_assignments.count_documents({"exam_id": eid, "status": "completed"})
            scores_cursor = db.exam_assignments.find(
                {"exam_id": eid, "status": "completed", "score": {"$ne": None}},
                {"score": 1}
            )
            score_docs = await scores_cursor.to_list(500)
            s_list = [d["score"] for d in score_docs if d.get("score") is not None]
            per_exam.append({
                "exam_id":         eid,
                "title":           (exam.get("title") or "")[:40],
                "topic":           exam.get("topic", ""),
                "difficulty":      exam.get("difficulty", "intermediate"),
                "assigned":        asgn,
                "completed":       done,
                "completion_rate": round(done / asgn * 100) if asgn else 0,
                "avg_score":       round(sum(s_list) / len(s_list), 1) if s_list else None,
                "question_count":  len(exam.get("questions", [])),
            })
        # Sort by assignment count descending
        per_exam.sort(key=lambda x: -x["assigned"])

        # Top performers by exam score
        top_scorers_cursor = db.exam_assignments.aggregate([
            {"$match": {"status": "completed", "score": {"$ne": None}}},
            {"$group": {"_id": "$user_id", "avg_score": {"$avg": "$score"}, "count": {"$sum": 1}, "user_name": {"$first": "$user_name"}}},
            {"$match": {"count": {"$gte": 1}}},
            {"$sort": {"avg_score": -1}},
            {"$limit": 5},
        ])
        top_scorers = [
            {"user_id": d["_id"], "user_name": d.get("user_name", ""), "avg_score": round(d["avg_score"], 1), "exams_done": d["count"]}
            async for d in top_scorers_cursor
        ]

        # Completion trend (last 14 days)
        trend = []
        for i in range(13, -1, -1):
            day = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=i)
            done_day = await db.exam_assignments.count_documents({
                "status": "completed",
                "submitted_at": {"$gte": day, "$lt": day + timedelta(days=1)},
            })
            trend.append({"date": day.strftime("%m/%d"), "completed": done_day})

        return {
            "total_exams":    total_exams,
            "total_assigned": total_assigned,
            "total_completed": total_done,
            "total_pending":  total_pending,
            "total_overdue":  total_overdue,
            "avg_score":      avg_score,
            "completion_rate": round(total_done / total_assigned * 100) if total_assigned else 0,
            "per_exam":       per_exam[:10],
            "top_scorers":    top_scorers,
            "completion_trend": trend,
        }

    # ==================== JD EMPLOYEE MATCHING ====================

    @staticmethod
    async def get_jd_employee_matches(benchmark_id: str) -> Dict[str, Any]:
        """Compare all employees against a JD benchmark and return ranked matches."""
        db = get_db()
        try:
            oid = ObjectId(benchmark_id)
        except Exception:
            return {"error": "Invalid benchmark ID"}

        benchmark = await db.job_benchmarks.find_one({"_id": oid})
        if not benchmark:
            return {"error": "Benchmark not found"}

        required: List[str] = [s.lower().strip() for s in (benchmark.get("required_skills") or [])]

        employees = await db.users.find({"role": "candidate"}).to_list(200)
        matches = []
        for emp in employees:
            emp_id = str(emp["_id"])
            # Prefer latest analysis skills
            analysis = await db.analysis_results.find_one({"user_id": emp_id}, sort=[("analyzed_at", -1)])
            raw_skills = []
            if analysis:
                raw_skills = (
                    analysis.get("matched_skills")
                    or analysis.get("top_skills")
                    or []
                )
            if not raw_skills:
                raw_skills = emp.get("skills") or []
            candidate_skills = [s.lower().strip() for s in raw_skills if s]

            matched_req = [s for s in required if s in candidate_skills]

            match_pct = round(len(matched_req) / len(required) * 100, 1) if required else 0.0
            readiness_label = (
                "Strong Match"   if match_pct >= 75 else
                "Partial Match"  if match_pct >= 45 else
                "Significant Gaps"
            )

            # Latest resume readiness score
            resume_score = None
            if analysis:
                resume_score = analysis.get("final_readiness_score")

            matches.append({
                "user_id":       emp_id,
                "full_name":     emp.get("full_name", ""),
                "email":         emp.get("email", ""),
                "match_pct":     match_pct,
                "readiness_label": readiness_label,
                "resume_score":  resume_score,
                "matched_required": [s for s in benchmark.get("required_skills", []) if s.lower().strip() in candidate_skills],
                "missing_required": [s for s in benchmark.get("required_skills", []) if s.lower().strip() not in candidate_skills],
                "matched_nice":  [s for s in benchmark.get("nice_to_have_skills", []) if s.lower().strip() in candidate_skills],
                "skills":        raw_skills[:10],
            })

        matches.sort(key=lambda x: -x["match_pct"])
        strong  = [m for m in matches if m["match_pct"] >= 75]
        partial = [m for m in matches if 45 <= m["match_pct"] < 75]
        weak    = [m for m in matches if m["match_pct"] < 45]

        return {
            "benchmark": {
                "id":                str(benchmark["_id"]),
                "role":              benchmark.get("role", ""),
                "required_skills":   benchmark.get("required_skills", []),
                "nice_to_have_skills": benchmark.get("nice_to_have_skills", []),
                "experience_years":  benchmark.get("experience_years", 0),
            },
            "total_employees": len(matches),
            "strong_matches":  len(strong),
            "partial_matches": len(partial),
            "weak_matches":    len(weak),
            "matches":         matches,
        }
