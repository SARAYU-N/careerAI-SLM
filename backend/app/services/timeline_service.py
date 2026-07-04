from typing import Dict, Any, List
from datetime import datetime
from bson import ObjectId
from app.core.database import get_db
import logging

logger = logging.getLogger(__name__)


def _ts(v) -> str:
    """Coerce datetime or str to ISO string."""
    if isinstance(v, datetime):
        return v.isoformat()
    return v or ""


class TimelineService:
    """Build chronological career intelligence timelines from MongoDB."""

    @staticmethod
    async def get_user_timeline(user_id: str, limit: int = 10) -> List[Dict[str, Any]]:
        """
        Aggregates career events from:
          resumes, analysis_results, interview_sessions,
          exam_assignments, roadmaps, notifications, readiness_history
        Returns events sorted newest-first.
        """
        db = get_db()
        events: List[Dict[str, Any]] = []

        # ── Resume uploads ───────────────────────────────────────
        try:
            resumes = await db.resumes.find({"user_id": user_id}).to_list(20)
            for r in resumes:
                events.append({
                    "id": f"resume_{r['_id']}",
                    "category": "resume",
                    "type": "resume_uploaded",
                    "title": "Resume Uploaded",
                    "subtitle": r.get("original_filename") or r.get("filename") or "Resume",
                    "timestamp": _ts(r.get("uploaded_at")),
                    "severity": "info",
                    "icon": "FileText",
                    "metadata": {"filename": r.get("original_filename")},
                })
        except Exception as e:
            logger.warning(f"Timeline[{user_id}] resumes: {e}")

        # ── Resume analyses ──────────────────────────────────────
        try:
            analyses = await db.analysis_results.find({"user_id": user_id}).to_list(20)
            for a in analyses:
                score = a.get("final_readiness_score")
                sev = (
                    "success" if (score or 0) >= 70
                    else "warning" if (score or 0) >= 50
                    else "danger"
                )
                events.append({
                    "id": f"analysis_{a['_id']}",
                    "category": "resume",
                    "type": "ats_analyzed",
                    "title": "ATS Analysis Completed",
                    "subtitle": (
                        f"Readiness score: {round(score)}%" if score
                        else "Score pending"
                    ),
                    "timestamp": _ts(a.get("analyzed_at")),
                    "severity": sev,
                    "icon": "Target",
                    "score": score,
                    "metadata": {
                        "score": score,
                        "matched": len(a.get("matched_skills") or []),
                        "missing": len(a.get("missing_skills") or []),
                    },
                })
        except Exception as e:
            logger.warning(f"Timeline[{user_id}] analyses: {e}")

        # ── Interview sessions ───────────────────────────────────
        try:
            interviews = await db.interview_sessions.find(
                {"user_id": user_id, "status": "completed"}
            ).to_list(20)
            for iv in interviews:
                fr = iv.get("final_report") or {}
                score = (
                    iv.get("overall_score")
                    or fr.get("average_score")
                    or fr.get("overall_score")
                )
                sev = (
                    "success" if (score or 0) >= 70
                    else "warning" if (score or 0) >= 50
                    else "danger"
                )
                events.append({
                    "id": f"interview_{iv['_id']}",
                    "category": "interview",
                    "type": "interview_completed",
                    "title": "AI Interview Completed",
                    "subtitle": (
                        f"Role: {iv.get('role', 'General')} · Score: {round(score)}%"
                        if score
                        else f"Role: {iv.get('role', 'General')}"
                    ),
                    "timestamp": _ts(iv.get("completed_at") or iv.get("created_at")),
                    "severity": sev,
                    "icon": "Mic",
                    "score": score,
                    "metadata": {"role": iv.get("role"), "score": score},
                })
        except Exception as e:
            logger.warning(f"Timeline[{user_id}] interviews: {e}")

        # ── Exam assignments ─────────────────────────────────────
        try:
            exams = await db.exam_assignments.find({"user_id": user_id}).to_list(50)
            for ex in exams:
                status = ex.get("status", "pending")
                score = ex.get("score")
                if status == "completed":
                    sev = (
                        "success" if (score or 0) >= 70
                        else "warning" if (score or 0) >= 50
                        else "danger"
                    )
                    events.append({
                        "id": f"exam_{ex['_id']}",
                        "category": "exam",
                        "type": "exam_completed",
                        "title": "Exam Completed",
                        "subtitle": (
                            f"{ex.get('exam_title', 'Exam')} · Score: {round(score)}%"
                            if score
                            else ex.get("exam_title", "Exam")
                        ),
                        "timestamp": _ts(ex.get("submitted_at") or ex.get("assigned_at")),
                        "severity": sev,
                        "icon": "ClipboardList",
                        "score": score,
                        "metadata": {"exam_title": ex.get("exam_title"), "score": score},
                    })
                else:
                    events.append({
                        "id": f"exam_assign_{ex['_id']}",
                        "category": "exam",
                        "type": "exam_assigned",
                        "title": "Exam Assigned" if status != "overdue" else "Exam Overdue",
                        "subtitle": ex.get("exam_title", "Exam"),
                        "timestamp": _ts(ex.get("assigned_at")),
                        "severity": "overdue" if status == "overdue" else "info",
                        "icon": "ClipboardList",
                        "metadata": {
                            "exam_title": ex.get("exam_title"),
                            "status": status,
                        },
                    })
        except Exception as e:
            logger.warning(f"Timeline[{user_id}] exams: {e}")

        # ── Roadmap milestones ───────────────────────────────────
        try:
            roadmap = await db.roadmaps.find_one({"user_id": user_id})
            if roadmap:
                for step in (roadmap.get("steps") or []):
                    if step.get("completed") and step.get("completed_at"):
                        events.append({
                            "id": f"roadmap_{step.get('title', '').replace(' ', '_')}",
                            "category": "learning",
                            "type": "roadmap_milestone",
                            "title": "Roadmap Step Completed",
                            "subtitle": step.get("title", "Learning step"),
                            "timestamp": (
                                step["completed_at"]
                                if isinstance(step["completed_at"], str)
                                else _ts(step["completed_at"])
                            ),
                            "severity": "success",
                            "icon": "BookOpen",
                            "metadata": {"step_title": step.get("title")},
                        })
        except Exception as e:
            logger.warning(f"Timeline[{user_id}] roadmap: {e}")

        # ── Roadmap-complete notifications ───────────────────────
        try:
            notifs = await db.notifications.find(
                {"user_id": user_id, "type": "roadmap_completed"}
            ).to_list(5)
            for n in notifs:
                events.append({
                    "id": f"notif_{n['_id']}",
                    "category": "achievement",
                    "type": "roadmap_completed",
                    "title": "Roadmap Completed!",
                    "subtitle": "Full learning roadmap achieved",
                    "timestamp": _ts(n.get("created_at")),
                    "severity": "success",
                    "icon": "Award",
                    "metadata": n.get("metadata", {}),
                })
        except Exception as e:
            logger.warning(f"Timeline[{user_id}] notifications: {e}")

        # ── Readiness score changes ──────────────────────────────
        try:
            rh = await db.readiness_history.find_one({"user_id": user_id})
            if rh:
                history = rh.get("history") or []
                for i in range(1, len(history)):
                    prev_sc = float(history[i - 1].get("score") or 0)
                    curr_sc = float(history[i].get("score") or 0)
                    delta = curr_sc - prev_sc
                    if abs(delta) >= 5:
                        ts = history[i].get("timestamp")
                        events.append({
                            "id": f"readiness_{i}",
                            "category": "readiness",
                            "type": "readiness_change",
                            "title": (
                                "Readiness Increased" if delta > 0
                                else "Readiness Decreased"
                            ),
                            "subtitle": (
                                f"{history[i].get('level', '')} · "
                                f"Score: {round(curr_sc)}% "
                                f"({'+' if delta > 0 else ''}{round(delta)}%)"
                            ),
                            "timestamp": (
                                ts.isoformat() if isinstance(ts, datetime) else (ts or "")
                            ),
                            "severity": "success" if delta > 0 else "warning",
                            "icon": "TrendingUp",
                            "score": curr_sc,
                            "metadata": {"delta": delta, "level": history[i].get("level")},
                        })
        except Exception as e:
            logger.warning(f"Timeline[{user_id}] readiness history: {e}")

        events.sort(key=lambda x: x.get("timestamp") or "", reverse=True)
        return events[:limit]
