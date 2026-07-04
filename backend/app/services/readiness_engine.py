from typing import Dict, Any, Optional, List
from datetime import datetime, timedelta
from bson import ObjectId
from app.core.database import get_db
import asyncio
import logging

logger = logging.getLogger(__name__)

READINESS_LEVELS = [
    (90, "Critical Resource"),
    (76, "High Performer"),
    (61, "Project Ready"),
    (41, "Developing"),
    (21, "Beginner"),
    (0,  "Not Ready"),
]


def get_readiness_level(score: float) -> str:
    for threshold, label in READINESS_LEVELS:
        if score >= threshold:
            return label
    return "Not Ready"


class ReadinessEngine:
    """10-component composite project readiness index."""

    @staticmethod
    async def compute_user_readiness(user_id: str) -> Dict[str, Any]:
        """
        Components & weights:
          resume_quality        15%
          ats_benchmark         10%
          exam_performance      15%
          interview_performance 20%
          roadmap_completion    10%
          skill_match           10%
          learning_consistency   8%
          recent_activity        5%
          improvement_velocity   4%
          discipline             3%
        """
        if not user_id or len(user_id) != 24:
            return {"user_id": user_id, "composite_score": 0, "readiness_level": "Not Ready", "components": {}, "history": []}
        db = get_db()
        components: Dict[str, Any] = {}
        last_30d = datetime.utcnow() - timedelta(days=30)

        # ── Batch 1: primary data (5 parallel queries) ───────────
        (
            analyses,
            user_doc,
            exam_asgns,
            interviews,
            roadmap,
        ) = await asyncio.gather(
            db.analysis_results.find(
                {"user_id": user_id}
            ).sort("analyzed_at", -1).to_list(5),
            db.users.find_one({"_id": ObjectId(user_id)}, {"resume_scores": 1}),
            db.exam_assignments.find(
                {"user_id": user_id, "status": "completed", "score": {"$ne": None}}
            ).to_list(50),
            db.interview_sessions.find(
                {"user_id": user_id, "status": "completed"}
            ).sort("created_at", -1).to_list(10),
            db.roadmaps.find_one({"user_id": user_id}),
        )

        # ── Batch 2: activity counts + discipline data (4 parallel)
        act_iv, act_res, act_exam, all_exams = await asyncio.gather(
            db.interview_sessions.count_documents(
                {"user_id": user_id, "created_at": {"$gte": last_30d}}
            ),
            db.resumes.count_documents(
                {"user_id": user_id, "uploaded_at": {"$gte": last_30d}}
            ),
            db.exam_assignments.count_documents(
                {"user_id": user_id, "status": "completed", "submitted_at": {"$gte": last_30d}}
            ),
            db.exam_assignments.find({"user_id": user_id}).to_list(100),
        )
        act = act_iv + act_res + act_exam
        resume_scores: List[Dict] = (user_doc or {}).get("resume_scores") or []

        # ── 1. Resume Quality (15%) ──────────────────────────────
        resume_quality: Optional[float] = None
        if analyses:
            latest = analyses[0]
            resume_quality = latest.get("final_readiness_score")
            if resume_quality is None:
                matched = len(latest.get("matched_skills") or [])
                total = matched + len(latest.get("missing_skills") or [])
                if total > 0:
                    resume_quality = round(matched / total * 100, 1)
        if resume_quality is not None:
            components["resume_quality"] = {
                "score": min(100.0, resume_quality),
                "weight": 15,
                "label": "Resume Quality",
            }

        # ── 2. ATS Benchmark (10%) ───────────────────────────────
        ats_score: Optional[float] = None
        if resume_scores:
            ats_score = resume_scores[-1].get("score")
        elif analyses:
            ats_score = (analyses[0] or {}).get("final_readiness_score")
        if ats_score is not None:
            components["ats_benchmark"] = {
                "score": min(100.0, ats_score),
                "weight": 10,
                "label": "ATS Benchmark",
            }

        # ── 3. Exam Performance (15%) ────────────────────────────
        exam_score: Optional[float] = None
        if exam_asgns:
            scores = [e["score"] for e in exam_asgns if e.get("score") is not None]
            if scores:
                exam_score = round(sum(scores) / len(scores), 1)
        if exam_score is not None:
            components["exam_performance"] = {
                "score": min(100.0, exam_score),
                "weight": 15,
                "label": "Exam Performance",
                "count": len(exam_asgns),
            }

        # ── 4. Interview Performance (20%) ───────────────────────
        interview_score: Optional[float] = None
        if interviews:
            iv_scores = []
            for iv in interviews:
                fr = iv.get("final_report") or {}
                s = (
                    iv.get("overall_score")
                    or fr.get("average_score")
                    or fr.get("overall_score")
                )
                if s is not None:
                    iv_scores.append(float(s))
            if iv_scores:
                interview_score = round(sum(iv_scores) / len(iv_scores), 1)
        if interview_score is not None:
            components["interview_performance"] = {
                "score": min(100.0, interview_score),
                "weight": 20,
                "label": "Interview Performance",
                "count": len(interviews),
            }

        # ── 5. Roadmap Completion (10%) ──────────────────────────
        roadmap_score: Optional[float] = None
        if roadmap:
            steps = roadmap.get("steps") or []
            if steps:
                done = sum(1 for s in steps if s.get("completed"))
                roadmap_score = round(done / len(steps) * 100)
        if roadmap_score is not None:
            components["roadmap_completion"] = {
                "score": float(roadmap_score),
                "weight": 10,
                "label": "Roadmap Completion",
            }

        # ── 6. Skill Match (10%) ─────────────────────────────────
        skill_match_score: Optional[float] = None
        if analyses:
            la = analyses[0]
            matched = len(la.get("matched_skills") or [])
            missing = len(la.get("missing_skills") or [])
            total_s = matched + missing
            if total_s > 0:
                skill_match_score = round(matched / total_s * 100)
        if skill_match_score is not None:
            components["skill_match"] = {
                "score": float(skill_match_score),
                "weight": 10,
                "label": "Skill Match",
            }

        # ── 7. Learning Consistency (8%) ─────────────────────────
        consistency_score: Optional[float] = None
        if len(analyses) >= 2:
            sc_list = [
                a.get("final_readiness_score")
                for a in reversed(analyses)
                if a.get("final_readiness_score") is not None
            ]
            if len(sc_list) >= 2:
                diffs = [sc_list[i + 1] - sc_list[i] for i in range(len(sc_list) - 1)]
                avg_change = sum(diffs) / len(diffs)
                consistency_score = min(100.0, max(0.0, round(50 + avg_change * 2, 1)))
        if consistency_score is not None:
            components["learning_consistency"] = {
                "score": consistency_score,
                "weight": 8,
                "label": "Learning Consistency",
            }

        # ── 8. Recent Activity (5%) ──────────────────────────────
        activity_score = min(100.0, float(act * 25))
        if act > 0:
            components["recent_activity"] = {
                "score": activity_score,
                "weight": 5,
                "label": "Recent Activity",
                "count": act,
            }

        # ── 9. Improvement Velocity (4%) ─────────────────────────
        velocity_score: Optional[float] = None
        if len(resume_scores) >= 2:
            oldest = resume_scores[0].get("score", 0) or 0
            latest_v = resume_scores[-1].get("score", 0) or 0
            delta = latest_v - oldest
            velocity_score = min(100.0, max(0.0, round(50 + delta * 2.5, 1)))
        if velocity_score is not None:
            components["improvement_velocity"] = {
                "score": velocity_score,
                "weight": 4,
                "label": "Improvement Velocity",
            }

        # ── 10. Discipline (3%) ──────────────────────────────────
        discipline_score: Optional[float] = None
        if all_exams:
            done_e = sum(1 for e in all_exams if e.get("status") == "completed")
            exam_disc = round(done_e / len(all_exams) * 100)
            road_part = float(roadmap_score) if roadmap_score is not None else 0.0
            discipline_score = round((exam_disc + road_part) / 2, 1)
        if discipline_score is not None:
            components["discipline"] = {
                "score": discipline_score,
                "weight": 3,
                "label": "Discipline",
            }

        # ── Composite ────────────────────────────────────────────
        weighted_sum = 0.0
        weight_total = 0.0
        for comp in components.values():
            w = comp["weight"] / 100.0
            weighted_sum += comp["score"] * w
            weight_total += w

        composite: Optional[float] = (
            round(weighted_sum / weight_total, 1) if weight_total > 0 else None
        )
        level = get_readiness_level(composite or 0.0)

        now = datetime.utcnow()
        if composite is not None:
            await db.readiness_history.update_one(
                {"user_id": user_id},
                {
                    "$set": {
                        "user_id": user_id,
                        "current_score": composite,
                        "current_level": level,
                        "components": components,
                        "computed_at": now,
                    },
                    "$push": {
                        "history": {
                            "$each": [{"score": composite, "level": level, "timestamp": now}],
                            "$slice": -30,
                        }
                    },
                },
                upsert=True,
            )

        return {
            "user_id": user_id,
            "composite_score": composite,
            "readiness_level": level,
            "components": components,
            "computed_at": now.isoformat(),
        }

    @staticmethod
    async def get_user_readiness(user_id: str) -> Dict[str, Any]:
        """Return cached readiness (< 1 h old) or recompute."""
        db = get_db()
        cached = await db.readiness_history.find_one({"user_id": user_id})
        if cached:
            computed_at = cached.get("computed_at")
            if computed_at and isinstance(computed_at, datetime):
                age_seconds = (datetime.utcnow() - computed_at).total_seconds()
                if age_seconds < 3600:
                    raw_history = cached.get("history") or []
                    history = []
                    for h in raw_history[-10:]:
                        ts = h.get("timestamp")
                        history.append({
                            "score": h.get("score"),
                            "level": h.get("level"),
                            "timestamp": ts.isoformat() if isinstance(ts, datetime) else (ts or ""),
                        })
                    return {
                        "user_id": user_id,
                        "composite_score": cached.get("current_score"),
                        "readiness_level": cached.get("current_level"),
                        "components": cached.get("components", {}),
                        "history": history,
                        "computed_at": computed_at.isoformat(),
                        "cached": True,
                    }
        return await ReadinessEngine.compute_user_readiness(user_id)

    @staticmethod
    async def get_org_readiness_summary() -> Dict[str, Any]:
        """Aggregate readiness across all employees from persisted data."""
        db = get_db()
        employees = await db.users.find({"role": "candidate"}, {"_id": 1}).to_list(200)
        total = len(employees)

        scores: List[float] = []
        level_counts: Dict[str, int] = {
            "Not Ready": 0, "Beginner": 0, "Developing": 0,
            "Project Ready": 0, "High Performer": 0, "Critical Resource": 0,
        }

        # Batch fetch all readiness docs in one query instead of N find_one calls
        readiness_docs = await db.readiness_history.find({}).to_list(500)
        readiness_map = {r["user_id"]: r for r in readiness_docs}

        for emp in employees:
            uid = str(emp["_id"])
            cached = readiness_map.get(uid)
            if cached and cached.get("current_score") is not None:
                sc = float(cached["current_score"])
                lvl = cached.get("current_level") or get_readiness_level(sc)
                scores.append(sc)
                level_counts[lvl] = level_counts.get(lvl, 0) + 1

        project_ready = sum(
            v for k, v in level_counts.items()
            if k in ("Project Ready", "High Performer", "Critical Resource")
        )

        return {
            "total_employees": total,
            "evaluated_employees": len(scores),
            "avg_readiness": round(sum(scores) / len(scores), 1) if scores else None,
            "project_ready_count": project_ready,
            "project_ready_pct": round(project_ready / total * 100) if total else 0,
            "level_distribution": level_counts,
        }

    @staticmethod
    async def compute_all_employees() -> Dict[str, Any]:
        """Batch-compute readiness for every candidate. Returns summary."""
        db = get_db()
        employees = await db.users.find({"role": "candidate"}, {"_id": 1}).to_list(200)
        computed = 0
        errors = 0
        for emp in employees:
            uid = str(emp["_id"])
            try:
                await ReadinessEngine.compute_user_readiness(uid)
                computed += 1
            except Exception as e:
                logger.error(f"Readiness compute failed for {uid}: {e}")
                errors += 1
        return {"computed": computed, "errors": errors, "total": len(employees)}

    # ── Phase 3: Deployment Readiness Gates ──────────────────────

    @staticmethod
    async def evaluate_deployment_readiness(
        user_id: str,
        readiness_threshold: float = 61.0,
    ) -> Dict[str, Any]:
        """
        Evaluate whether an employee meets all deployment readiness gates.
        This does NOT assign to projects — only determines if PREPARED for deployment.

        Hard gates (block deployment):
          1. Readiness score >= threshold
          2. Resume uploaded
          3. Recent activity (exam/interview within 60 days)

        Soft gates (warnings only):
          4. At least one exam passed with score >= 60
          5. Roadmap progress >= 30%
        """
        if not user_id or len(user_id) != 24:
            return {"deployment_ready": False, "blocked_reasons": ["Invalid user ID"], "gates": {}}

        db = get_db()

        (readiness_hist, resume_doc, recent_exams, roadmap, learning_completions) = await asyncio.gather(
            db.readiness_history.find_one({"user_id": user_id}),
            db.resumes.find_one({"user_id": user_id}, sort=[("uploaded_at", -1)]),
            db.exam_assignments.find(
                {"user_id": user_id, "status": "completed"}
            ).sort("submitted_at", -1).to_list(5),
            db.roadmaps.find_one({"user_id": user_id}),
            db.course_assignments.count_documents({"user_id": user_id, "status": "completed"}),
        )

        current_score = float(readiness_hist.get("current_score") or 0) if readiness_hist else 0
        readiness_level = readiness_hist.get("current_level", "Not Ready") if readiness_hist else "Not Ready"

        blocked_reasons: List[str] = []
        soft_warnings: List[str] = []
        gates: Dict[str, Any] = {}

        # Gate 1: Readiness threshold (hard)
        g1 = current_score >= readiness_threshold
        gates["readiness_threshold"] = {
            "passed": g1, "value": round(current_score, 1),
            "threshold": readiness_threshold, "label": "Readiness Score",
        }
        if not g1:
            blocked_reasons.append(
                f"Readiness score {round(current_score)}% below deployment threshold ({round(readiness_threshold)}%)"
            )

        # Gate 2: Resume uploaded (hard)
        g2 = resume_doc is not None
        gates["resume_uploaded"] = {"passed": g2, "label": "Resume Uploaded"}
        if not g2:
            blocked_reasons.append("Resume not uploaded")

        # Gate 3: Recent activity within 60 days (hard)
        last_60d = datetime.utcnow() - timedelta(days=60)
        recent_exam_ct = await db.exam_assignments.count_documents(
            {"user_id": user_id, "submitted_at": {"$gte": last_60d}}
        )
        recent_iv_ct = 0
        if recent_exam_ct == 0:
            recent_iv_ct = await db.interview_sessions.count_documents(
                {"user_id": user_id, "created_at": {"$gte": last_60d}}
            )
        recent_activity = recent_exam_ct + recent_iv_ct
        g3 = recent_activity > 0
        gates["recent_activity"] = {
            "passed": g3, "label": "Recent Activity (60 days)", "count": recent_activity,
        }
        if not g3:
            blocked_reasons.append("No exam or interview activity in the last 60 days")

        # Gate 4: Passed at least one exam >= 60% (soft)
        exam_pass_count = sum(1 for e in recent_exams if (e.get("score") or 0) >= 60)
        g4 = exam_pass_count > 0
        gates["exam_passed"] = {
            "passed": g4, "label": "Exam Passed (≥60%)", "passed_count": exam_pass_count,
        }
        if not g4:
            soft_warnings.append("No exam passed with score ≥60% — recommend exam completion")

        # Gate 5: Roadmap progress >= 30% (soft, only if roadmap exists)
        roadmap_pct = 0
        if roadmap:
            steps = roadmap.get("steps") or []
            if steps:
                done = sum(1 for s in steps if s.get("completed"))
                roadmap_pct = round(done / len(steps) * 100)
        g5 = (roadmap is None) or (roadmap_pct >= 30)
        gates["roadmap_progress"] = {
            "passed": g5, "value": roadmap_pct, "label": "Roadmap Progress (≥30%)",
        }
        if roadmap and not g5:
            soft_warnings.append(f"Roadmap progress {roadmap_pct}% below recommended 30%")

        # Gate 6: Learning completions (informational)
        gates["learning_completions"] = {
            "passed": True, "label": "Completed Courses", "count": learning_completions,
        }

        deployment_ready = g1 and g2 and g3  # Only hard gates block
        if deployment_ready and not soft_warnings:
            summary = f"Deployment ready — {readiness_level} ({round(current_score)}%)"
        elif deployment_ready and soft_warnings:
            summary = f"Conditionally ready — address {len(soft_warnings)} warning(s) before deployment"
        else:
            summary = f"Not deployment ready — {len(blocked_reasons)} critical gate(s) blocked"

        return {
            "user_id": user_id,
            "deployment_ready": deployment_ready,
            "readiness_score": current_score,
            "readiness_level": readiness_level,
            "blocked_reasons": blocked_reasons,
            "soft_warnings": soft_warnings,
            "readiness_summary": summary,
            "gates": gates,
            "evaluated_at": datetime.utcnow().isoformat(),
        }
