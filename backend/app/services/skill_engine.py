from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from collections import Counter
from bson import ObjectId
from app.core.database import get_db
import logging

logger = logging.getLogger(__name__)


class SkillEngine:
    """Skill evolution tracking and org-level skill intelligence."""

    # ==================== USER SKILL EVOLUTION ====================

    @staticmethod
    async def get_user_skill_evolution(user_id: str) -> Dict[str, Any]:
        """Full skill evolution analysis for a single employee."""
        db = get_db()

        analyses = await db.analysis_results.find(
            {"user_id": user_id}
        ).sort("analyzed_at", 1).to_list(20)

        if not analyses:
            return {
                "user_id": user_id,
                "snapshots": [],
                "skill_growth": {},
                "stagnant_skills": [],
                "emerging_skills": [],
                "mastery_trend": [],
                "learning_velocity": None,
                "discipline_score": None,
                "engagement_score": 0,
                "adaptability_score": 0,
                "growth_momentum": None,
                "recommendations": [],
            }

        # Build snapshots (oldest → newest)
        snapshots: List[Dict] = []
        all_skill_sets: List[set] = []
        for a in analyses:
            matched = set(
                s.lower().strip()
                for s in (a.get("matched_skills") or a.get("top_skills") or [])
                if s
            )
            missing = set(
                s.lower().strip()
                for s in (a.get("missing_skills") or [])
                if s
            )
            score = a.get("final_readiness_score")
            ts = a.get("analyzed_at")
            snapshots.append({
                "date": ts.isoformat() if isinstance(ts, datetime) else (ts or ""),
                "score": score,
                "matched_skills": sorted(matched),
                "missing_skills": sorted(missing),
                "skill_count": len(matched),
            })
            all_skill_sets.append(matched)

        # Skill growth (first vs latest snapshot)
        skill_growth: Dict = {}
        if len(all_skill_sets) >= 2:
            first_set = all_skill_sets[0]
            last_set = all_skill_sets[-1]
            skill_growth = {
                "gained": sorted(last_set - first_set)[:10],
                "maintained": sorted(first_set & last_set)[:10],
                "lost": sorted(first_set - last_set)[:5],
                "net_gain": len(last_set) - len(first_set),
            }

        # Stagnant skills: consistently missing across ≥ 2 analyses
        miss_counter: Counter = Counter()
        for a in analyses:
            for sk in (a.get("missing_skills") or []):
                if isinstance(sk, str):
                    miss_counter[sk.lower().strip()] += 1
        stagnant = [
            s for s, cnt in miss_counter.most_common(10) if cnt >= 2
        ][:8]

        # Emerging skills: in latest analysis but not in any earlier one
        emerging: List[str] = []
        if len(all_skill_sets) >= 2:
            old_union: set = set()
            for s in all_skill_sets[:-1]:
                old_union |= s
            emerging = sorted(all_skill_sets[-1] - old_union)[:6]

        # Mastery trend: score over time
        mastery_trend = [
            {"date": s["date"][:10] if s["date"] else "", "score": s["score"]}
            for s in snapshots
            if s.get("score") is not None
        ]

        # Learning velocity: avg score-change per analysis interval
        learning_velocity: Optional[float] = None
        if len(mastery_trend) >= 2:
            total_chg = mastery_trend[-1]["score"] - mastery_trend[0]["score"]
            intervals = len(mastery_trend) - 1
            learning_velocity = round(total_chg / intervals, 1)

        # Discipline score: exam completion + roadmap engagement
        discipline_score: Optional[int] = None
        discipline_parts: List[int] = []
        all_exams = await db.exam_assignments.find({"user_id": user_id}).to_list(100)
        if all_exams:
            done = sum(1 for e in all_exams if e.get("status") == "completed")
            discipline_parts.append(round(done / len(all_exams) * 100))
        roadmap = await db.roadmaps.find_one({"user_id": user_id})
        if roadmap:
            steps = roadmap.get("steps") or []
            if steps:
                done_steps = sum(1 for s in steps if s.get("completed"))
                discipline_parts.append(round(done_steps / len(steps) * 100))
        if discipline_parts:
            discipline_score = round(sum(discipline_parts) / len(discipline_parts))

        # Engagement score: platform activity in last 30 days
        last_30d = datetime.utcnow() - timedelta(days=30)
        act = 0
        act += await db.interview_sessions.count_documents(
            {"user_id": user_id, "created_at": {"$gte": last_30d}}
        )
        act += await db.resumes.count_documents(
            {"user_id": user_id, "uploaded_at": {"$gte": last_30d}}
        )
        act += await db.exam_assignments.count_documents(
            {"user_id": user_id, "status": "completed", "submitted_at": {"$gte": last_30d}}
        )
        engagement_score = min(100, act * 25)

        # Adaptability: breadth of unique skills ever acquired
        all_ever: set = set()
        for s in all_skill_sets:
            all_ever |= s
        adaptability_score = min(100, len(all_ever) * 5)

        # Growth momentum: recent change vs historical average
        growth_momentum: Optional[int] = None
        if len(mastery_trend) >= 3:
            recent_chg = mastery_trend[-1]["score"] - mastery_trend[-2]["score"]
            hist_avg = (mastery_trend[-1]["score"] - mastery_trend[0]["score"]) / (
                len(mastery_trend) - 1
            )
            if hist_avg != 0:
                growth_momentum = round(recent_chg / abs(hist_avg) * 100)

        recommendations = SkillEngine._generate_recommendations(
            stagnant_skills=stagnant,
            emerging_skills=emerging,
            learning_velocity=learning_velocity,
            discipline_score=discipline_score,
            engagement_score=engagement_score,
        )

        return {
            "user_id": user_id,
            "snapshots": snapshots,
            "skill_growth": skill_growth,
            "stagnant_skills": stagnant,
            "emerging_skills": emerging,
            "mastery_trend": mastery_trend,
            "learning_velocity": learning_velocity,
            "discipline_score": discipline_score,
            "engagement_score": engagement_score,
            "adaptability_score": adaptability_score,
            "growth_momentum": growth_momentum,
            "recommendations": recommendations,
        }

    @staticmethod
    def _generate_recommendations(
        stagnant_skills: List[str],
        emerging_skills: List[str],
        learning_velocity: Optional[float],
        discipline_score: Optional[int],
        engagement_score: int,
    ) -> List[Dict[str, Any]]:
        recs: List[Dict] = []

        if stagnant_skills:
            recs.append({
                "priority": "high",
                "type": "skill_gap",
                "title": "Address Persistent Skill Gaps",
                "message": f"Missing across multiple analyses: {', '.join(stagnant_skills[:3])}",
                "action": "Focus next roadmap on these foundational skills",
            })

        if learning_velocity is not None and learning_velocity < 0:
            recs.append({
                "priority": "high",
                "type": "velocity_decline",
                "title": "Score Declining",
                "message": "Resume readiness score has been decreasing over time",
                "action": "Update resume with recent projects and certifications",
            })
        elif learning_velocity is not None and learning_velocity > 5:
            recs.append({
                "priority": "low",
                "type": "momentum",
                "title": "Strong Learning Momentum",
                "message": "Scores are improving consistently — keep it up",
                "action": "Consider advanced certifications to accelerate growth",
            })

        if discipline_score is not None and discipline_score < 50:
            recs.append({
                "priority": "medium",
                "type": "discipline",
                "title": "Improve Completion Rate",
                "message": "Exam and roadmap completion is below 50%",
                "action": "Set weekly learning goals and complete pending assignments",
            })

        if engagement_score < 25:
            recs.append({
                "priority": "medium",
                "type": "engagement",
                "title": "Increase Platform Activity",
                "message": "Low activity detected in the last 30 days",
                "action": "Take at least one interview or exam this week",
            })

        if emerging_skills:
            recs.append({
                "priority": "low",
                "type": "emerging",
                "title": "Leverage New Skills",
                "message": f"Recently acquired: {', '.join(emerging_skills[:3])}",
                "action": "Practice with interview questions or certification exams",
            })

        return recs

    # ==================== ORG SKILL INTELLIGENCE ==================

    @staticmethod
    async def get_org_skill_intelligence() -> Dict[str, Any]:
        """Organization-wide skill intelligence from latest analyses."""
        db = get_db()

        employees = await db.users.find(
            {"role": "candidate"}, {"_id": 1, "skills": 1, "extracted_skills": 1}
        ).to_list(200)

        all_skills_flat: List[str] = []
        all_missing_flat: List[str] = []

        for emp in employees:
            uid = str(emp["_id"])
            analysis = await db.analysis_results.find_one(
                {"user_id": uid}, sort=[("analyzed_at", -1)]
            )
            if analysis:
                skills = [
                    s.lower().strip()
                    for s in (analysis.get("matched_skills") or [])
                    if s
                ]
                missing = [
                    s.lower().strip()
                    for s in (analysis.get("missing_skills") or [])
                    if s
                ]
            else:
                skills = [
                    s.lower().strip()
                    for s in (
                        (emp.get("skills") or []) + (emp.get("extracted_skills") or [])
                    )
                    if s
                ]
                missing = []
            all_skills_flat.extend(skills)
            all_missing_flat.extend(missing)

        skill_freq = Counter(all_skills_flat)
        top_skills = [
            {"skill": s, "employee_count": c}
            for s, c in skill_freq.most_common(15)
        ]
        rare_skills = [s for s, c in skill_freq.items() if c == 1][:10]

        coverage_gaps = [
            {"skill": s, "missing_count": c}
            for s, c in Counter(all_missing_flat).most_common(10)
        ]

        return {
            "top_org_skills": top_skills,
            "coverage_gaps": coverage_gaps,
            "rare_skills": rare_skills,
            "total_unique_skills": len(set(all_skills_flat)),
        }
