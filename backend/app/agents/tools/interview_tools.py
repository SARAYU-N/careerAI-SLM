from typing import Any, Dict, List
from app.agents.tools.base import ToolDefinition
from app.repositories.interview_repository import InterviewRepository
from app.core.database import get_db


async def _get_repo() -> InterviewRepository:
    return InterviewRepository(get_db())


async def get_interview_results(user_id: str, limit: int = 5) -> Dict[str, Any]:
    repo = await _get_repo()
    sessions = await repo.get_by_user(user_id, limit=min(limit, 20))
    stats = await repo.session_stats(user_id)
    return {
        "success": True,
        "stats": stats,
        "sessions": [
            {
                "session_id": s.get("session_id"),
                "status": s.get("status"),
                "created_at": str(s.get("created_at", "")),
                "role": s.get("interview_role", s.get("role", "")),
                "overall_score": s.get("report", {}).get("overall_score"),
                "feedback": s.get("report", {}).get("summary", ""),
            }
            for s in sessions
        ],
    }


async def get_skill_gaps(user_id: str) -> Dict[str, Any]:
    repo = await _get_repo()
    gaps = await repo.compute_skill_gaps(user_id)
    return {"success": True, **gaps}


async def get_team_interview_summary(user_ids: List[str]) -> Dict[str, Any]:
    if not user_ids:
        return {"success": False, "error": "No team members provided"}
    repo = await _get_repo()
    sessions = await repo.get_team_interviews(user_ids, limit=100)

    score_by_user: Dict[str, List[float]] = {}
    for s in sessions:
        uid = s.get("user_id", "")
        score = s.get("report", {}).get("overall_score")
        if score is not None:
            score_by_user.setdefault(uid, []).append(float(score))

    member_summaries = [
        {
            "user_id": uid,
            "interviews_completed": len(scores),
            "avg_score": round(sum(scores) / len(scores), 1),
        }
        for uid, scores in score_by_user.items()
    ]

    all_scores = [s for scores in score_by_user.values() for s in scores]
    team_avg = round(sum(all_scores) / len(all_scores), 1) if all_scores else 0

    return {
        "success": True,
        "team_size": len(user_ids),
        "team_avg_score": team_avg,
        "member_summaries": member_summaries,
    }


# ── Tool definitions ───────────────────────────────────────────────────────────

GET_INTERVIEW_RESULTS_TOOL = ToolDefinition(
    name="get_interview_results",
    description=(
        "Get interview history and results for a specific employee or the current user. "
        "Returns session list with scores and feedback summaries."
    ),
    parameters={
        "type": "object",
        "properties": {
            "user_id": {"type": "string", "description": "Employee ObjectId to look up"},
            "limit": {"type": "integer", "description": "Number of recent sessions to return", "default": 5},
        },
        "required": ["user_id"],
    },
    handler=lambda **kw: get_interview_results(**kw),
    allowed_roles={"admin", "manager", "candidate"},
    requires_confirmation=False,
    risk_level="low",
)

GET_SKILL_GAPS_TOOL = ToolDefinition(
    name="get_skill_gaps",
    description=(
        "Analyze an employee's interview history to identify skill gaps and strengths. "
        "Returns skills with below-60% scores as gaps, above-80% as strengths."
    ),
    parameters={
        "type": "object",
        "properties": {
            "user_id": {"type": "string", "description": "Employee ObjectId"},
        },
        "required": ["user_id"],
    },
    handler=lambda **kw: get_skill_gaps(**kw),
    allowed_roles={"admin", "manager", "candidate"},
    requires_confirmation=False,
    risk_level="low",
)

GET_TEAM_INTERVIEW_SUMMARY_TOOL = ToolDefinition(
    name="get_team_interview_summary",
    description="Get aggregated interview performance summary for a list of team members.",
    parameters={
        "type": "object",
        "properties": {
            "user_ids": {
                "type": "array",
                "items": {"type": "string"},
                "description": "List of employee ObjectIds",
            },
        },
        "required": ["user_ids"],
    },
    handler=lambda **kw: get_team_interview_summary(**kw),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)
