"""
Manager Agent configuration.
Managers can access only their direct reports.
Read-only access to departments; can update employee profiles.
"""
from typing import List
from app.agents.tools.base import ToolDefinition
from app.agents.orchestrator import ALL_TOOLS

MANAGER_TOOL_NAMES: List[str] = [
    "get_employee",
    "search_employees",
    "update_employee",
    "get_interview_results",
    "get_skill_gaps",
    "get_team_interview_summary",
    "get_all_departments",
    "get_department_metrics",
    "get_analytics",
    "generate_team_report",
    "create_audit_log",
]


def get_manager_tools() -> List[ToolDefinition]:
    return [ALL_TOOLS[name] for name in MANAGER_TOOL_NAMES if name in ALL_TOOLS]


MANAGER_SYSTEM_ADDENDUM = """
As a Manager you can:
- View and update your direct reports' profiles (name, department, skills)
- Review interview results and skill gaps for your team
- Generate team performance reports
- View department metrics

Restrictions:
- You CANNOT access employees outside your team
- You CANNOT change user roles or create new accounts
- You CANNOT delete employees

All update actions require confirmation.
"""
