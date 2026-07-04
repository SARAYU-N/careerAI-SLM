from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from collections import Counter, defaultdict
from bson import ObjectId
from app.core.database import get_db
import asyncio
import logging

# Imported lazily inside methods to avoid circular imports
# from app.services.learning_service import LearningService

logger = logging.getLogger(__name__)

_AI_KEYWORDS = {
    "python", "machine learning", "deep learning", "nlp", "tensorflow",
    "pytorch", "llm", "ai", "ml", "data science", "neural network",
    "transformers", "openai", "langchain", "generative ai",
}


class AnalyticsService:
    """Organization intelligence and enterprise alerting."""

    # ====================== ORG INTELLIGENCE =======================

    @staticmethod
    async def get_org_intelligence() -> Dict[str, Any]:
        """Full organization readiness & learning intelligence report."""
        db = get_db()

        employees = await db.users.find({"role": "candidate"}).to_list(200)
        total = len(employees)
        if total == 0:
            return {"total_employees": 0}

        # ── Readiness from persisted readiness_history ───────────
        readiness_docs = await db.readiness_history.find({}).to_list(500)
        readiness_map = {r["user_id"]: r for r in readiness_docs}

        all_scores: List[float] = []
        project_ready_count = 0
        level_counts: Dict[str, int] = {}

        for emp in employees:
            uid = str(emp["_id"])
            rec = readiness_map.get(uid)
            if rec and rec.get("current_score") is not None:
                sc = float(rec["current_score"])
                all_scores.append(sc)
                lvl = rec.get("current_level", "Not Ready")
                level_counts[lvl] = level_counts.get(lvl, 0) + 1
                if sc >= 61:
                    project_ready_count += 1

        avg_readiness = round(sum(all_scores) / len(all_scores), 1) if all_scores else None

        # ── Roadmap velocity & stagnation ────────────────────────
        roadmaps = await db.roadmaps.find({}).to_list(500)
        roadmap_map = {r["user_id"]: r for r in roadmaps}

        velocity_scores: List[float] = []
        stagnant_employees: List[Dict] = []
        high_growth_employees: List[Dict] = []

        for emp in employees:
            uid = str(emp["_id"])
            rm = roadmap_map.get(uid)
            if rm:
                steps = rm.get("steps") or []
                if steps:
                    done = sum(1 for s in steps if s.get("completed"))
                    pct = round(done / len(steps) * 100)
                    velocity_scores.append(float(pct))
                    if pct < 20:
                        stagnant_employees.append({
                            "user_id": uid,
                            "full_name": emp.get("full_name", ""),
                            "roadmap_pct": pct,
                        })
                    elif pct >= 80:
                        high_growth_employees.append({
                            "user_id": uid,
                            "full_name": emp.get("full_name", ""),
                            "roadmap_pct": pct,
                        })

        avg_learning_velocity = (
            round(sum(velocity_scores) / len(velocity_scores), 1)
            if velocity_scores else None
        )

        # ── Top / weakest skills from latest analyses ────────────
        # Batch fetch all analyses (sorted desc) then keep first per user
        user_ids = [str(emp["_id"]) for emp in employees]
        all_analyses_raw = await db.analysis_results.find(
            {"user_id": {"$in": user_ids}}
        ).sort("analyzed_at", -1).to_list(1000)
        analysis_map: Dict[str, Any] = {}
        for a in all_analyses_raw:
            uid = a["user_id"]
            if uid not in analysis_map:
                analysis_map[uid] = a

        skill_counter: Counter = Counter()
        missing_counter: Counter = Counter()

        for emp in employees:
            uid = str(emp["_id"])
            analysis = analysis_map.get(uid)
            if analysis:
                for sk in (analysis.get("matched_skills") or []):
                    if isinstance(sk, str):
                        skill_counter[sk.lower().strip()] += 1
                for sk in (analysis.get("missing_skills") or []):
                    if isinstance(sk, str):
                        missing_counter[sk.lower().strip()] += 1

        top_emerging = [{"skill": s, "count": c} for s, c in skill_counter.most_common(10)]
        weakest_org = [{"skill": s, "count": c} for s, c in missing_counter.most_common(8)]

        # ── Interview score (last 30 days) ───────────────────────
        last_30d = datetime.utcnow() - timedelta(days=30)
        recent_ivs = await db.interview_sessions.find(
            {"created_at": {"$gte": last_30d}, "status": "completed"}
        ).to_list(100)
        iv_score_vals: List[float] = []
        for iv in recent_ivs:
            fr = iv.get("final_report") or {}
            s = iv.get("overall_score") or fr.get("average_score") or fr.get("overall_score")
            if s is not None:
                iv_score_vals.append(float(s))
        avg_interview_score = (
            round(sum(iv_score_vals) / len(iv_score_vals), 1) if iv_score_vals else None
        )

        # ── AI readiness ─────────────────────────────────────────
        ai_ready_count = 0
        for emp in employees:
            emp_skills = set(
                s.lower() for s in (emp.get("skills") or []) + (emp.get("extracted_skills") or [])
            )
            if emp_skills & _AI_KEYWORDS:
                ai_ready_count += 1
        ai_readiness_pct = round(ai_ready_count / total * 100) if total else 0

        # ── Bench metrics ────────────────────────────────────────
        bench_employees = await db.users.find(
            {"role": "candidate", "status": "Bench"}
        ).to_list(100)
        bench_count = len(bench_employees)
        bench_scores: List[float] = []
        for be in bench_employees:
            uid = str(be["_id"])
            rec = readiness_map.get(uid)
            if rec and rec.get("current_score") is not None:
                bench_scores.append(float(rec["current_score"]))
        bench_avg_readiness = (
            round(sum(bench_scores) / len(bench_scores), 1) if bench_scores else None
        )

        # ── At-risk: inactive > 30d with no roadmap ──────────────
        cutoff_30 = datetime.utcnow() - timedelta(days=30)
        at_risk: List[Dict] = []
        for emp in employees:
            uid = str(emp["_id"])
            ll = emp.get("last_login")
            inactive = ll is None or (isinstance(ll, datetime) and ll < cutoff_30)
            has_roadmap = uid in roadmap_map
            if inactive and not has_roadmap:
                at_risk.append({
                    "user_id": uid,
                    "full_name": emp.get("full_name", ""),
                    "email": emp.get("email", ""),
                    "last_login": ll.isoformat() if isinstance(ll, datetime) else None,
                })

        # ── Exam metrics ─────────────────────────────────────────
        total_assigned = await db.exam_assignments.count_documents({})
        total_completed = await db.exam_assignments.count_documents({"status": "completed"})
        exam_completion_rate = (
            round(total_completed / total_assigned * 100) if total_assigned else 0
        )

        # ── Roadmap completion trend (last 14 days) ───────────────
        completion_trend: List[Dict] = []
        for i in range(13, -1, -1):
            day = (
                datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
                - timedelta(days=i)
            )
            day_end = day + timedelta(days=1)
            count = await db.roadmaps.count_documents({
                "steps": {"$elemMatch": {
                    "completed": True,
                    "completed_at": {
                        "$gte": day.isoformat(),
                        "$lt": day_end.isoformat(),
                    },
                }}
            })
            completion_trend.append({"date": day.strftime("%m/%d"), "completions": count})

        return {
            "total_employees": total,
            "avg_readiness": avg_readiness,
            "project_ready_count": project_ready_count,
            "project_ready_pct": (
                round(project_ready_count / total * 100) if total else 0
            ),
            "avg_learning_velocity": avg_learning_velocity,
            "avg_interview_score": avg_interview_score,
            "ai_readiness_pct": ai_readiness_pct,
            "bench_count": bench_count,
            "bench_avg_readiness": bench_avg_readiness,
            "exam_completion_rate": exam_completion_rate,
            "level_distribution": level_counts,
            "top_emerging_skills": top_emerging,
            "weakest_org_skills": weakest_org,
            "stagnant_employees": stagnant_employees[:5],
            "high_growth_employees": high_growth_employees[:5],
            "at_risk_users": at_risk[:10],
            "completion_trend": completion_trend,
        }

    # ====================== ENTERPRISE ALERTS ======================

    @staticmethod
    async def get_enterprise_alerts() -> List[Dict[str, Any]]:
        """Generate enterprise workforce alerts from live MongoDB data."""
        db = get_db()
        alerts: List[Dict[str, Any]] = []
        now = datetime.utcnow()

        employees = await db.users.find(
            {"role": "candidate", "is_active": True}
        ).to_list(200)

        emp_ids = [str(emp["_id"]) for emp in employees]

        # ── Batch pre-fetch all per-user data (3 parallel queries) ──
        roadmaps_raw, exam_asgns_raw, readiness_docs = await asyncio.gather(
            db.roadmaps.find({"user_id": {"$in": emp_ids}}).to_list(500),
            db.exam_assignments.find(
                {"user_id": {"$in": emp_ids}}
            ).sort("submitted_at", -1).to_list(2000),
            db.readiness_history.find({"user_id": {"$in": emp_ids}}).to_list(500),
        )
        roadmap_map: Dict[str, Any] = {r["user_id"]: r for r in roadmaps_raw}
        readiness_map: Dict[str, Any] = {r["user_id"]: r for r in readiness_docs}
        exam_map: Dict[str, List] = defaultdict(list)
        for ea in exam_asgns_raw:
            exam_map[ea["user_id"]].append(ea)

        for emp in employees:
            uid = str(emp["_id"])
            name = emp.get("full_name") or emp.get("email") or "Unknown"

            # ── Inactivity risk ──────────────────────────────────
            ll = emp.get("last_login")
            if ll and isinstance(ll, datetime):
                days_inactive = (now - ll).days
                if days_inactive > 21:
                    alerts.append({
                        "type": "inactivity_risk",
                        "severity": "high" if days_inactive > 30 else "medium",
                        "user_id": uid,
                        "user_name": name,
                        "title": "Inactivity Risk",
                        "message": f"{name} has not logged in for {days_inactive} days",
                        "recommended_action": "Send engagement notification",
                        "resolved": False,
                        "timestamp": now.isoformat(),
                        "metadata": {"days_inactive": days_inactive},
                    })
            elif not ll:
                alerts.append({
                    "type": "inactivity_risk",
                    "severity": "high",
                    "user_id": uid,
                    "user_name": name,
                    "title": "Never Logged In",
                    "message": f"{name} has never logged in to the platform",
                    "recommended_action": "Send onboarding reminder",
                    "resolved": False,
                    "timestamp": now.isoformat(),
                    "metadata": {"days_inactive": None},
                })

            # ── Roadmap stagnation (in-memory lookup) ────────────
            roadmap = roadmap_map.get(uid)
            if roadmap:
                steps = roadmap.get("steps") or []
                if steps:
                    done = sum(1 for s in steps if s.get("completed"))
                    pct = round(done / len(steps) * 100)
                    updated_at = roadmap.get("updated_at")
                    if (
                        pct < 20
                        and updated_at
                        and isinstance(updated_at, datetime)
                        and (now - updated_at).days > 14
                    ):
                        alerts.append({
                            "type": "roadmap_stagnation",
                            "severity": "medium",
                            "user_id": uid,
                            "user_name": name,
                            "title": "Roadmap Stagnation",
                            "message": (
                                f"{name}'s roadmap is {pct}% complete "
                                f"with no progress in {(now - updated_at).days} days"
                            ),
                            "recommended_action": "Schedule learning check-in",
                            "resolved": False,
                            "timestamp": now.isoformat(),
                            "metadata": {"roadmap_pct": pct},
                        })

            # ── Repeated exam failure (in-memory, last 3 completed) ─
            user_exams = exam_map.get(uid, [])
            recent_exams = [
                e for e in user_exams
                if e.get("status") == "completed" and e.get("score") is not None
            ][:3]
            if len(recent_exams) >= 2:
                failing = [e for e in recent_exams if (e.get("score") or 0) < 50]
                if len(failing) >= 2:
                    alerts.append({
                        "type": "repeated_exam_failure",
                        "severity": "high",
                        "user_id": uid,
                        "user_name": name,
                        "title": "Repeated Exam Failure",
                        "message": (
                            f"{name} has scored below 50% in "
                            f"{len(failing)} recent exams"
                        ),
                        "recommended_action": "Assign remedial learning resources",
                        "resolved": False,
                        "timestamp": now.isoformat(),
                        "metadata": {"failing_count": len(failing)},
                    })

            # ── Overdue exam assignments (in-memory) ─────────────
            pending_exams = [
                e for e in user_exams
                if e.get("status") == "pending" and e.get("deadline") is not None
            ]
            overdue_count = sum(
                1 for ex in pending_exams
                if isinstance(ex.get("deadline"), datetime) and ex["deadline"] < now
            )
            if overdue_count > 0:
                alerts.append({
                    "type": "overdue_exam",
                    "severity": "medium",
                    "user_id": uid,
                    "user_name": name,
                    "title": "Overdue Exam Assignment",
                    "message": f"{name} has {overdue_count} overdue exam(s)",
                    "recommended_action": "Send deadline reminder",
                    "resolved": False,
                    "timestamp": now.isoformat(),
                    "metadata": {"overdue_count": overdue_count},
                })

            # ── Readiness drop (in-memory lookup) ────────────────
            rh = readiness_map.get(uid)
            if rh:
                history = rh.get("history") or []
                if len(history) >= 2:
                    prev = history[-2].get("score", 0) or 0
                    curr = history[-1].get("score", 0) or 0
                    if (prev - curr) >= 10:
                        alerts.append({
                            "type": "readiness_drop",
                            "severity": "high",
                            "user_id": uid,
                            "user_name": name,
                            "title": "Readiness Score Drop",
                            "message": (
                                f"{name}'s readiness dropped from "
                                f"{round(prev)}% to {round(curr)}%"
                            ),
                            "recommended_action": "Review recent performance and re-engage",
                            "resolved": False,
                            "timestamp": now.isoformat(),
                            "metadata": {"prev_score": prev, "curr_score": curr},
                        })

        # ── Org-level: high bench utilization ────────────────────
        bench_count = await db.users.count_documents(
            {"role": "candidate", "status": "Bench"}
        )
        total_cands = await db.users.count_documents({"role": "candidate"})
        if total_cands > 0 and bench_count / total_cands > 0.4:
            alerts.append({
                "type": "staffing_shortage",
                "severity": "high",
                "user_id": None,
                "user_name": "Organization",
                "title": "High Bench Utilization",
                "message": (
                    f"{bench_count} of {total_cands} employees are on bench "
                    f"({round(bench_count / total_cands * 100)}%)"
                ),
                "recommended_action": "Review project allocation and upskilling plans",
                "resolved": False,
                "timestamp": now.isoformat(),
                "metadata": {"bench_count": bench_count, "total": total_cands},
            })

        severity_order = {"high": 0, "medium": 1, "low": 2}
        alerts.sort(key=lambda a: severity_order.get(a["severity"], 2))
        return alerts[:50]

    # ====================== BENCH INTELLIGENCE =====================

    @staticmethod
    async def get_bench_intelligence() -> Dict[str, Any]:
        """Rich bench workforce intelligence: duration, readiness, deployment recs."""
        db = get_db()
        now = datetime.utcnow()

        bench_employees = await db.users.find(
            {"role": "candidate", "status": "Bench"}
        ).to_list(100)

        if not bench_employees:
            return {
                "total_bench": 0,
                "deployable_count": 0,
                "high_risk_count": 0,
                "avg_bench_readiness": None,
                "employees": [],
            }

        bench_ids = [str(emp["_id"]) for emp in bench_employees]

        # ── Batch pre-fetch all bench data (4 parallel queries) ─────
        readiness_docs, roadmaps, bench_exams_raw, bench_ivs_raw = await asyncio.gather(
            db.readiness_history.find({"user_id": {"$in": bench_ids}}).to_list(200),
            db.roadmaps.find({"user_id": {"$in": bench_ids}}).to_list(200),
            db.exam_assignments.find(
                {"user_id": {"$in": bench_ids}, "status": "completed"}
            ).to_list(1000),
            db.interview_sessions.find(
                {"user_id": {"$in": bench_ids}, "status": "completed"}
            ).to_list(1000),
        )
        readiness_map = {r["user_id"]: r for r in readiness_docs}
        roadmap_map = {r["user_id"]: r for r in roadmaps}
        bench_exam_map: Dict[str, List] = defaultdict(list)
        for ea in bench_exams_raw:
            bench_exam_map[ea["user_id"]].append(ea)
        bench_iv_map: Dict[str, List] = defaultdict(list)
        for iv in bench_ivs_raw:
            bench_iv_map[iv["user_id"]].append(iv)

        employees_out: List[Dict] = []
        all_scores: List[float] = []
        deployable_count = 0
        high_risk_count = 0

        for emp in bench_employees:
            uid = str(emp["_id"])

            # Readiness
            rec = readiness_map.get(uid)
            readiness_score = rec.get("current_score") if rec else None
            readiness_level = rec.get("current_level", "Not Ready") if rec else "Not Ready"

            # Bench duration
            bench_since = emp.get("bench_since") or emp.get("updated_at") or emp.get("created_at")
            bench_days = None
            if bench_since and isinstance(bench_since, datetime):
                bench_days = (now - bench_since).days

            # Learning activity (in-memory counts)
            activity_cutoff = bench_since if bench_since and isinstance(bench_since, datetime) else (now - timedelta(days=90))
            exams_done = sum(
                1 for e in bench_exam_map.get(uid, [])
                if e.get("submitted_at") and isinstance(e["submitted_at"], datetime)
                and e["submitted_at"] >= activity_cutoff
            )
            interviews_done = sum(
                1 for iv in bench_iv_map.get(uid, [])
                if iv.get("created_at") and isinstance(iv["created_at"], datetime)
                and iv["created_at"] >= activity_cutoff
            )
            roadmap_progress = 0
            rm = roadmap_map.get(uid)
            if rm:
                steps = rm.get("steps") or []
                if steps:
                    done = sum(1 for s in steps if s.get("completed"))
                    roadmap_progress = round(done / len(steps) * 100)

            # Deployment readiness
            is_deployable = (readiness_score or 0) >= 61
            is_high_risk = (bench_days or 0) > 60 and (readiness_score or 0) < 50

            if is_deployable:
                deployable_count += 1
            if is_high_risk:
                high_risk_count += 1

            # Recommended action
            if is_deployable:
                rec_action = "Ready for project deployment"
            elif (readiness_score or 0) >= 45:
                rec_action = "Near deployment-ready — schedule final prep interview"
            elif is_high_risk:
                rec_action = "Urgent upskilling required — assign learning roadmap"
            else:
                rec_action = "Continue upskilling — assign exam and roadmap"

            if readiness_score is not None:
                all_scores.append(float(readiness_score))

            employees_out.append({
                "user_id": uid,
                "full_name": emp.get("full_name", ""),
                "email": emp.get("email", ""),
                "skills": emp.get("skills") or [],
                "extracted_skills": emp.get("extracted_skills") or [],
                "readiness_score": readiness_score,
                "readiness_level": readiness_level,
                "bench_days": bench_days,
                "is_deployable": is_deployable,
                "is_high_risk": is_high_risk,
                "exams_done_on_bench": exams_done,
                "interviews_done_on_bench": interviews_done,
                "roadmap_progress": roadmap_progress,
                "recommended_action": rec_action,
                "last_login": emp.get("last_login").isoformat() if isinstance(emp.get("last_login"), datetime) else None,
            })

        # Sort: deployable first, then by readiness desc
        employees_out.sort(key=lambda e: (-int(e["is_deployable"]), -(e["readiness_score"] or 0)))

        return {
            "total_bench": len(bench_employees),
            "deployable_count": deployable_count,
            "high_risk_count": high_risk_count,
            "avg_bench_readiness": (
                round(sum(all_scores) / len(all_scores), 1) if all_scores else None
            ),
            "employees": employees_out,
        }

    # =================== PREDICTIVE ANALYTICS =====================

    @staticmethod
    async def get_predictive_analytics() -> Dict[str, Any]:
        """
        Deterministic enterprise heuristics — no ML frameworks.
        Uses readiness_history, exam history, engagement velocity,
        roadmap progression to generate forward-looking risk signals.
        """
        db = get_db()
        now = datetime.utcnow()

        employees = await db.users.find(
            {"role": "candidate", "is_active": True}
        ).to_list(200)
        if not employees:
            return {"total_analyzed": 0}

        user_ids = [str(emp["_id"]) for emp in employees]

        readiness_docs, exam_asgns_raw, roadmaps_raw = await asyncio.gather(
            db.readiness_history.find({"user_id": {"$in": user_ids}}).to_list(500),
            db.exam_assignments.find({"user_id": {"$in": user_ids}}).sort("submitted_at", -1).to_list(2000),
            db.roadmaps.find({"user_id": {"$in": user_ids}}).to_list(500),
        )
        readiness_map = {r["user_id"]: r for r in readiness_docs}
        roadmap_map = {r["user_id"]: r for r in roadmaps_raw}
        exam_map: Dict[str, List] = defaultdict(list)
        for ea in exam_asgns_raw:
            exam_map[ea["user_id"]].append(ea)

        predictions: List[Dict] = []
        staffing_shortage_risk = 0
        total_analyzed = 0

        for emp in employees:
            uid = str(emp["_id"])
            name = emp.get("full_name") or emp.get("email") or "Unknown"
            total_analyzed += 1

            rh = readiness_map.get(uid)
            history = (rh.get("history") or []) if rh else []
            current_score = float(rh.get("current_score") or 0) if rh else 0

            risks: List[Dict] = []

            # ── Readiness decline risk ──────────────────────────────
            if len(history) >= 3:
                recent_scores = [h.get("score", 0) for h in history[-3:]]
                trend = recent_scores[-1] - recent_scores[0]
                if trend < -5:
                    confidence = min(95, round(abs(trend) * 4))
                    risks.append({
                        "type": "readiness_decline",
                        "severity": "high" if trend < -15 else "medium",
                        "confidence": confidence,
                        "message": f"Readiness declining ({round(recent_scores[0])}% → {round(recent_scores[-1])}%)",
                        "recommendation": "Immediate coaching intervention required",
                    })

            # ── Roadmap abandonment risk ────────────────────────────
            rm = roadmap_map.get(uid)
            if rm:
                steps = rm.get("steps") or []
                updated_at = rm.get("updated_at")
                if steps:
                    done = sum(1 for s in steps if s.get("completed"))
                    pct = done / len(steps) * 100
                    stale_days = (now - updated_at).days if isinstance(updated_at, datetime) else 0
                    if pct < 30 and stale_days > 10:
                        confidence = min(90, round(stale_days * 3))
                        risks.append({
                            "type": "roadmap_abandonment",
                            "severity": "medium" if stale_days < 21 else "high",
                            "confidence": confidence,
                            "message": f"Roadmap {round(pct)}% complete, no update for {stale_days}d",
                            "recommendation": "Send automated roadmap reminder",
                        })

            # ── Interview failure probability ───────────────────────
            user_exams = exam_map.get(uid, [])
            completed_exams = [e for e in user_exams if e.get("status") == "completed" and e.get("score") is not None]
            if completed_exams:
                recent_3 = completed_exams[:3]
                failing = [e for e in recent_3 if (e.get("score") or 100) < 50]
                if len(failing) >= 2:
                    confidence = round(len(failing) / len(recent_3) * 100)
                    risks.append({
                        "type": "exam_failure_pattern",
                        "severity": "high",
                        "confidence": confidence,
                        "message": f"{len(failing)}/{len(recent_3)} recent exams scored below 50%",
                        "recommendation": "Assign remedial materials before next exam",
                    })

            # ── Inactivity / resignation risk ──────────────────────
            ll = emp.get("last_login")
            days_inactive = (now - ll).days if isinstance(ll, datetime) else None
            if days_inactive and days_inactive > 30:
                confidence = min(85, round(days_inactive * 1.5))
                risks.append({
                    "type": "disengagement_risk",
                    "severity": "high" if days_inactive > 45 else "medium",
                    "confidence": confidence,
                    "message": f"No platform activity for {days_inactive} days",
                    "recommendation": "Escalate to manager for direct outreach",
                })

            # ── Skill stagnation risk ───────────────────────────────
            if current_score < 40 and not rm:
                risks.append({
                    "type": "skill_stagnation",
                    "severity": "medium",
                    "confidence": 70,
                    "message": "Low readiness score with no active roadmap",
                    "recommendation": "Assign learning roadmap from AI recommendations",
                })

            if risks:
                if current_score < 61:
                    staffing_shortage_risk += 1
                predictions.append({
                    "user_id": uid,
                    "full_name": name,
                    "email": emp.get("email"),
                    "current_readiness": current_score,
                    "risk_count": len(risks),
                    "highest_severity": "high" if any(r["severity"] == "high" for r in risks) else "medium",
                    "risks": risks,
                })

        # Sort by highest risk first
        severity_rank = {"high": 0, "medium": 1, "low": 2}
        predictions.sort(key=lambda p: (severity_rank.get(p["highest_severity"], 2), -p["risk_count"]))

        high_risk_count = sum(1 for p in predictions if p["highest_severity"] == "high")
        org_risk_level = (
            "critical" if high_risk_count >= len(employees) * 0.3
            else "elevated" if high_risk_count > 2
            else "normal"
        )

        return {
            "total_analyzed": total_analyzed,
            "employees_at_risk": len(predictions),
            "high_risk_count": high_risk_count,
            "staffing_shortage_risk_count": staffing_shortage_risk,
            "org_risk_level": org_risk_level,
            "predictions": predictions[:20],
            "generated_at": now.isoformat(),
        }

    # =================== STAFFING ANALYTICS =======================

    @staticmethod
    async def get_staffing_analytics() -> Dict[str, Any]:
        """Staffing efficiency, deployment rates, onboarding risk."""
        db = get_db()
        now = datetime.utcnow()

        projects, readiness_docs, employees = await asyncio.gather(
            db.projects.find({}).to_list(200),
            db.readiness_history.find({}).to_list(500),
            db.users.find({"role": "candidate", "is_active": True}, {"_id": 1, "full_name": 1}).to_list(200),
        )

        total_projects  = len(projects)
        active_projects = sum(1 for p in projects if p.get("status") == "active")
        completed_projects = sum(1 for p in projects if p.get("status") == "completed")
        total_assignments  = sum(len(p.get("assigned_employees") or []) for p in projects)
        fully_staffed  = sum(1 for p in projects if len(p.get("assigned_employees") or []) >= (p.get("team_size") or 1))
        fulfillment_rate = round(fully_staffed / total_projects * 100) if total_projects else 0

        # Readiness-to-deployment conversion
        total_employees = len(employees)
        project_ready_ids: set = set()
        for rh in readiness_docs:
            if (rh.get("current_score") or 0) >= 61:
                project_ready_ids.add(rh["user_id"])
        deployed_ids: set = set()
        for p in projects:
            for uid in (p.get("assigned_employees") or []):
                deployed_ids.add(uid)
        conversion_rate = round(len(deployed_ids) / len(project_ready_ids) * 100) if project_ready_ids else 0

        # Avg onboarding risk across all project assignments
        readiness_map = {r["user_id"]: float(r.get("current_score") or 0) for r in readiness_docs}
        onboarding_risks: List[float] = []
        for p in projects:
            required = set(s.lower() for s in (p.get("required_skills") or []) if s)
            for uid in (p.get("assigned_employees") or []):
                rs = readiness_map.get(uid, 0)
                onboarding_risk = max(0, 100 - rs) if not required else max(0, 100 - rs * 0.6)
                onboarding_risks.append(onboarding_risk)
        avg_onboarding_risk = round(sum(onboarding_risks) / len(onboarding_risks), 1) if onboarding_risks else None

        # Bench utilization
        bench_ids = project_ready_ids - deployed_ids
        bench_utilization_pct = round(len(deployed_ids) / len(project_ready_ids) * 100) if project_ready_ids else 0

        return {
            "total_projects": total_projects,
            "active_projects": active_projects,
            "completed_projects": completed_projects,
            "total_assignments": total_assignments,
            "fulfillment_rate": fulfillment_rate,
            "fully_staffed_count": fully_staffed,
            "conversion_rate": conversion_rate,
            "avg_onboarding_risk": avg_onboarding_risk,
            "bench_utilization_pct": bench_utilization_pct,
            "total_employees": total_employees,
            "project_ready_count": len(project_ready_ids),
            "deployed_count": len(deployed_ids),
            "bench_count": len(bench_ids),
            "generated_at": now.isoformat(),
        }

    @staticmethod
    async def get_workforce_forecast() -> Dict[str, Any]:
        """Forward-looking workforce capacity and demand forecast."""
        db = get_db()
        now = datetime.utcnow()

        employees, readiness_docs, projects, exam_asgns = await asyncio.gather(
            db.users.find({"role": "candidate", "is_active": True}).to_list(200),
            db.readiness_history.find({}).to_list(500),
            db.projects.find({"status": {"$in": ["open", "active"]}}).to_list(100),
            db.exam_assignments.find({"status": "pending"}).to_list(500),
        )

        total_employees   = len(employees)
        readiness_map     = {r["user_id"]: r for r in readiness_docs}

        scores = [float(readiness_map[str(e["_id"])].get("current_score") or 0)
                  for e in employees if str(e["_id"]) in readiness_map]
        avg_readiness = round(sum(scores) / len(scores), 1) if scores else None

        deploying_soon = sum(1 for s in scores if 50 <= s < 61)
        already_ready  = sum(1 for s in scores if s >= 61)
        at_risk_count  = sum(1 for s in scores if s < 40)

        open_demand = sum(p.get("team_size") or 1 for p in projects)
        already_filled = sum(len(p.get("assigned_employees") or []) for p in projects)
        unfilled_demand = max(0, open_demand - already_filled)

        skill_demand: Counter = Counter()
        for p in projects:
            for sk in (p.get("required_skills") or []):
                skill_demand[sk.lower().strip()] += 1
        top_demanded_skills = [{"skill": s, "demand": c} for s, c in skill_demand.most_common(8)]

        overdue_exams = len(exam_asgns)

        # Velocity: avg readiness trend across employees with history
        velocity_values: List[float] = []
        for rh in readiness_docs:
            hist = rh.get("history") or []
            if len(hist) >= 2:
                delta = (hist[-1].get("score") or 0) - (hist[0].get("score") or 0)
                velocity_values.append(delta)
        avg_velocity = round(sum(velocity_values) / len(velocity_values), 1) if velocity_values else None

        # Projected bench risk
        if avg_velocity is not None and avg_velocity < -3:
            bench_risk = "elevated"
        elif at_risk_count > total_employees * 0.25:
            bench_risk = "high"
        else:
            bench_risk = "normal"

        return {
            "total_employees": total_employees,
            "avg_readiness": avg_readiness,
            "already_ready": already_ready,
            "deploying_soon": deploying_soon,
            "at_risk_count": at_risk_count,
            "open_demand": open_demand,
            "unfilled_demand": unfilled_demand,
            "top_demanded_skills": top_demanded_skills,
            "overdue_exams": overdue_exams,
            "avg_learning_velocity": avg_velocity,
            "projected_bench_risk": bench_risk,
            "generated_at": now.isoformat(),
        }

    # =================== WORKFORCE HEALTH (Phase 6/10) =============

    @staticmethod
    async def get_workforce_health() -> Dict[str, Any]:
        """
        Comprehensive workforce health snapshot for admin/manager dashboards.
        Combines readiness, learning, bench, and resume signals in one call.
        """
        from app.services.learning_service import LearningService
        db = get_db()
        now = datetime.utcnow()
        last_30d = now - timedelta(days=30)

        # Parallel batch fetch
        employees, readiness_docs, learning_metrics = await asyncio.gather(
            db.users.find({"role": "candidate", "is_active": True}).to_list(200),
            db.readiness_history.find({}).to_list(500),
            LearningService.get_org_learning_metrics(),
        )

        total = len(employees)
        if total == 0:
            return {"total_employees": 0}

        readiness_map = {r["user_id"]: r for r in readiness_docs}
        user_id_set = {str(e["_id"]) for e in employees}

        deployment_ready = 0
        low_readiness = 0
        no_activity_30d = 0
        all_scores: List[float] = []

        for emp in employees:
            uid = str(emp["_id"])
            rh = readiness_map.get(uid)
            score = float(rh.get("current_score") or 0) if rh else 0
            all_scores.append(score)
            if score >= 61:
                deployment_ready += 1
            if score < 40:
                low_readiness += 1
            ll = emp.get("last_login")
            if not ll or (isinstance(ll, datetime) and ll < last_30d):
                no_activity_30d += 1

        avg_readiness = round(sum(all_scores) / len(all_scores), 1) if all_scores else None

        # Missing resumes (batch distinct)
        users_with_resumes = set(await db.resumes.distinct("user_id"))
        missing_resumes = sum(1 for uid in user_id_set if uid not in users_with_resumes)

        # Overdue exams (aggregate)
        overdue_exams = await db.exam_assignments.count_documents({
            "status": "pending", "deadline": {"$lt": now}
        })

        # Bench count
        bench_count = await db.users.count_documents({"role": "candidate", "status": "Bench"})

        # Readiness distribution from persisted docs
        level_counts: Dict[str, int] = {}
        for rh in readiness_docs:
            if rh.get("user_id") in user_id_set:
                lvl = rh.get("current_level", "Not Ready")
                level_counts[lvl] = level_counts.get(lvl, 0) + 1

        return {
            "total_employees": total,
            "deployment_ready": deployment_ready,
            "deployment_ready_pct": round(deployment_ready / total * 100) if total else 0,
            "low_readiness": low_readiness,
            "low_readiness_pct": round(low_readiness / total * 100) if total else 0,
            "avg_readiness": avg_readiness,
            "missing_resumes": missing_resumes,
            "missing_resume_pct": round(missing_resumes / total * 100) if total else 0,
            "no_activity_30d": no_activity_30d,
            "overdue_exams": overdue_exams,
            "bench_count": bench_count,
            "bench_pct": round(bench_count / total * 100) if total else 0,
            "active_learners": learning_metrics.get("active_learners", 0),
            "overdue_learning": learning_metrics.get("overdue", 0),
            "learning_completion_rate": learning_metrics.get("completion_rate", 0),
            "total_course_assignments": learning_metrics.get("total_assignments", 0),
            "level_distribution": level_counts,
            "generated_at": now.isoformat(),
        }

    # =================== SKILL HEATMAP (Phase 9) ===================

    @staticmethod
    async def get_skill_heatmap() -> Dict[str, Any]:
        """
        Per-skill healthy/weak/critical coverage across the org.
        Sources: users.skills (proficiency) + analysis_results.missing_skills (gaps).
        """
        db = get_db()
        employees = await db.users.find(
            {"role": "candidate", "is_active": True}, {"_id": 1, "skills": 1}
        ).to_list(200)
        total = len(employees)
        if total == 0:
            return {"total_employees": 0, "skills": []}

        declared_counts: Counter = Counter()
        for emp in employees:
            for s in (emp.get("skills") or []):
                if s and s.strip():
                    declared_counts[s.lower().strip()] += 1

        analyses = await db.analysis_results.find({}).sort("analyzed_at", -1).to_list(500)
        latest_map: Dict[str, Any] = {}
        for a in analyses:
            uid = a.get("user_id", "")
            if uid not in latest_map:
                latest_map[uid] = a

        missing_counts: Counter = Counter()
        for a in latest_map.values():
            for skill in (a.get("missing_skills") or []):
                if skill and skill.strip():
                    missing_counts[skill.lower().strip()] += 1

        all_skills = set(declared_counts.keys()) | set(missing_counts.keys())
        freq: Counter = Counter({s: declared_counts.get(s, 0) + missing_counts.get(s, 0) for s in all_skills})
        top_skills = [s for s, _ in freq.most_common(20) if s]

        heatmap = []
        for skill in top_skills:
            has = declared_counts.get(skill, 0)
            missing = missing_counts.get(skill, 0)
            has_pct = round(has / total * 100)
            missing_pct = round(missing / total * 100)
            status = "healthy" if has_pct >= 60 else ("weak" if has_pct >= 30 else "critical")
            heatmap.append({
                "skill": skill, "has_count": has, "missing_count": missing,
                "has_pct": has_pct, "missing_pct": missing_pct, "status": status,
            })

        _rank = {"critical": 0, "weak": 1, "healthy": 2}
        heatmap.sort(key=lambda x: (_rank.get(x["status"], 2), -x["missing_count"]))

        return {
            "total_employees": total,
            "total_skills_tracked": len(heatmap),
            "critical_skills": sum(1 for h in heatmap if h["status"] == "critical"),
            "weak_skills": sum(1 for h in heatmap if h["status"] == "weak"),
            "skills": heatmap,
            "generated_at": datetime.utcnow().isoformat(),
        }

    # =================== READINESS TRENDS (Phase 10) ===============

    @staticmethod
    async def get_readiness_trends() -> Dict[str, Any]:
        """
        Improving / declining / stable / high-potential employees.
        Based on readiness_history current_score vs history snapshots.
        """
        db = get_db()
        now = datetime.utcnow()
        employees = await db.users.find(
            {"role": "candidate", "is_active": True},
            {"_id": 1, "full_name": 1, "email": 1}
        ).to_list(200)
        if not employees:
            return {"total": 0, "improving": [], "declining": [], "stable": [], "high_potential": []}

        user_ids = [str(e["_id"]) for e in employees]
        emp_map = {str(e["_id"]): e for e in employees}
        readiness_docs = await db.readiness_history.find(
            {"user_id": {"$in": user_ids}}
        ).to_list(500)
        readiness_map = {r["user_id"]: r for r in readiness_docs}

        improving, declining, stable, high_potential = [], [], [], []
        for uid in user_ids:
            rd = readiness_map.get(uid)
            if not rd:
                continue
            current = float(rd.get("current_score") or 0)
            history = rd.get("history") or []
            trend_pct = 0.0
            if len(history) >= 2:
                recent = [
                    h for h in history
                    if isinstance(h.get("computed_at"), datetime)
                    and (now - h["computed_at"]).days <= 30
                ]
                if recent:
                    oldest_score = float(recent[-1].get("score") or current)
                    trend_pct = round(current - oldest_score, 1)
            emp = emp_map[uid]
            entry = {
                "user_id": uid,
                "full_name": emp.get("full_name", ""),
                "email": emp.get("email", ""),
                "current_score": round(current, 1),
                "trend_pct": trend_pct,
                "level": rd.get("current_level", "Not Ready"),
            }
            if trend_pct >= 5:
                improving.append(entry)
            elif trend_pct <= -5:
                declining.append(entry)
            else:
                stable.append(entry)
            if current >= 60 and trend_pct >= 3:
                high_potential.append(entry)

        improving.sort(key=lambda x: -x["trend_pct"])
        declining.sort(key=lambda x: x["trend_pct"])

        return {
            "total": len(employees),
            "improving_count": len(improving),
            "declining_count": len(declining),
            "stable_count": len(stable),
            "improving": improving[:10],
            "declining": declining[:10],
            "stable": stable[:10],
            "high_potential": high_potential[:5],
            "generated_at": now.isoformat(),
        }

    # =================== LEARNING CONSISTENCY (Phase 13) ===========

    @staticmethod
    async def get_learning_consistency_analytics() -> Dict[str, Any]:
        """Org-wide learning consistency: active rates, velocity, stagnation."""
        db = get_db()
        now = datetime.utcnow()
        last_7d = now - timedelta(days=7)
        last_30d = now - timedelta(days=30)

        employees = await db.users.find(
            {"role": "candidate", "is_active": True}, {"_id": 1}
        ).to_list(200)
        if not employees:
            return {"total_employees": 0}

        user_ids = [str(e["_id"]) for e in employees]
        total = len(user_ids)

        active_7d, active_30d = await asyncio.gather(
            db.course_assignments.distinct("user_id", {
                "user_id": {"$in": user_ids},
                "status": {"$in": ["in_progress", "completed"]},
                "assigned_at": {"$gte": last_7d},
            }),
            db.course_assignments.distinct("user_id", {
                "user_id": {"$in": user_ids},
                "status": {"$in": ["in_progress", "completed"]},
                "assigned_at": {"$gte": last_30d},
            }),
        )

        completions_raw = await db.course_assignments.aggregate([
            {"$match": {
                "user_id": {"$in": user_ids},
                "status": "completed",
                "completed_at": {"$gte": last_30d},
            }},
            {"$group": {"_id": "$user_id", "count": {"$sum": 1}}},
        ]).to_list(200)
        completions_map = {r["_id"]: r["count"] for r in completions_raw}

        avg_velocity = round(sum(completions_map.values()) / total, 1) if total else 0
        high_velocity = sum(1 for v in completions_map.values() if v >= 2)
        inactive_30d = total - len(set(active_30d))

        return {
            "total_employees": total,
            "active_last_7d": len(set(active_7d)),
            "active_last_30d": len(set(active_30d)),
            "inactive_30d": inactive_30d,
            "inactive_pct": round(inactive_30d / total * 100) if total else 0,
            "avg_velocity_30d": avg_velocity,
            "high_velocity_learners": high_velocity,
            "generated_at": now.isoformat(),
        }
