from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta
from bson import ObjectId
from app.core.database import get_db

class CandidateService:
    """Service for candidate-centric ecosystem logic (Readiness, XP, Recommendations)."""

    @staticmethod
    async def get_dashboard_data(user_id: str) -> Dict[str, Any]:
        """Aggregate all data for the Candidate Dashboard."""
        db = get_db()
        
        # 1. Fetch User Profile (XP, Streaks)
        user = await db.users.find_one({"_id": ObjectId(user_id)})
        
        # 2. Get Recent Resume Analysis (Readiness Score)
        latest_analysis = await db.analysis_results.find_one(
            {"user_id": user_id},
            sort=[("analyzed_at", -1)]
        )
        
        # 3. Get Interview Performance Trends
        raw_interviews = await db.interview_sessions.find(
            {"user_id": user_id, "status": "completed"},
            sort=[("completed_at", -1)],
            limit=5
        ).to_list(5)
        # Serialize ObjectId and datetime fields so the response is JSON-safe
        interviews = []
        for iv in raw_interviews:
            interviews.append({
                "session_id":    iv.get("session_id"),
                "interview_type": iv.get("interview_type"),
                "role":          iv.get("role"),
                "status":        iv.get("status"),
                "is_finished":   iv.get("is_finished", False),
                "questions_asked": iv.get("questions_asked", 0),
                "final_report":  iv.get("final_report"),
                "completed_at":  iv["completed_at"].isoformat() if isinstance(iv.get("completed_at"), datetime) else None,
                "created_at":    iv["created_at"].isoformat() if isinstance(iv.get("created_at"), datetime) else None,
            })
        
        # 4. Extract Skill Gaps (from latest analysis)
        skill_gaps = []
        if latest_analysis:
            critical = latest_analysis.get("critical_missing", [])
            moderate = latest_analysis.get("moderate_missing", [])
            skill_gaps = [{"skill": s, "priority": "High"} for s in critical] + \
                         [{"skill": s, "priority": "Medium"} for s in moderate]

        # 5. Calculate Readiness Score
        readiness_score = latest_analysis.get("final_readiness_score", 0) if latest_analysis else 0

        # 6. Score evolution from real analysis history (last 5 records)
        history_cursor = db.analysis_results.find(
            {"user_id": user_id},
            sort=[("analyzed_at", 1)],
            limit=5
        )
        history_docs = await history_cursor.to_list(5)
        evolution = [int(d.get("final_readiness_score", 0)) for d in history_docs]
        if not evolution:
            evolution = [readiness_score]

        # 7. Build data-driven recommendations from real skill gaps + interview history
        recommendations = []
        if skill_gaps:
            top_gap = skill_gaps[0]["skill"]
            recommendations.append({
                "type": "learning",
                "title": f"Build {top_gap} proficiency",
                "reason": "Identified as a critical missing skill in your resume analysis",
                "priority": "High"
            })
        if interviews:
            last_score = interviews[0].get("final_report", {}).get("average_score", 0) if interviews else 0
            if last_score and last_score < 7:
                recommendations.append({
                    "type": "interview",
                    "title": "Practice structured interview answers",
                    "reason": f"Your last interview scored {last_score}/10 — more practice will boost confidence",
                    "priority": "High"
                })
        if len(skill_gaps) > 1:
            recommendations.append({
                "type": "learning",
                "title": f"Strengthen {skill_gaps[1]['skill']}",
                "reason": "Moderate skill gap detected in resume analysis",
                "priority": "Medium"
            })
        if not recommendations:
            recommendations.append({
                "type": "general",
                "title": "Upload your resume for personalised insights",
                "reason": "No resume analysis found yet — get started to see tailored recommendations",
                "priority": "Medium"
            })

        # 8. Learning progress from roadmap step completion
        roadmap_doc = await db.roadmaps.find_one({"user_id": user_id})
        learning_progress = 0
        if roadmap_doc:
            steps = roadmap_doc.get("steps", [])
            if steps:
                done = sum(1 for s in steps if s.get("completed"))
                learning_progress = round(done / len(steps) * 100)

        return {
            "profile": {
                "full_name": user.get("full_name") if user else "User",
                "xp": user.get("xp", 0) if user else 0,
                "level": user.get("level", 1) if user else 1,
                "streak": user.get("streak", 0) if user else 0,
                "badges": user.get("badges", []) if user else [],
            },
            "readiness": {
                "score": readiness_score,
                "target_role": latest_analysis.get("jd_title", "Not Set") if latest_analysis else "Not Set",
                "evolution": evolution,
            },
            "skill_gaps": skill_gaps[:6],
            "recent_interviews": interviews,
            "recommendations": recommendations,
            "learning_progress": learning_progress,
        }

    @staticmethod
    async def add_xp(user_id: str, amount: int, activity: str) -> Dict[str, Any]:
        """Reward user with XP for an activity."""
        db = get_db()
        
        # Update user XP and log the activity
        await db.users.update_one(
            {"_id": ObjectId(user_id)},
            {"$inc": {"xp": amount}}
        )
        
        # Check for level up (simple logic: 1000 XP per level)
        user = await db.users.find_one({"_id": ObjectId(user_id)})
        new_level = (user.get("xp", 0) // 1000) + 1
        
        if new_level > user.get("level", 1):
            await db.users.update_one(
                {"_id": ObjectId(user_id)},
                {"$set": {"level": new_level}}
            )
            return {"xp_added": amount, "leveled_up": True, "new_level": new_level}
            
        return {"xp_added": amount, "leveled_up": False}
