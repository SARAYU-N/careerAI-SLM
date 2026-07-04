"""
Admin Agent configuration.
Admins have the broadest access: all employees, all departments,
user management, role changes, and audit trail access.
"""
from typing import Any, Dict, List
from app.agents.tools.base import ToolDefinition
from app.agents.orchestrator import ALL_TOOLS

ADMIN_TOOL_NAMES: List[str] = [
    "get_employee",
    "search_employees",
    "update_employee",
    "get_interview_results",
    "get_skill_gaps",
    "get_team_interview_summary",
    "get_all_departments",
    "get_department_metrics",
    "create_department",
    "update_department",
    "get_analytics",
    "generate_team_report",
    "get_all_users",
    "create_user",
    "update_user_role",
    "assign_manager",
    "create_audit_log",
    "get_audit_logs",
]


def get_admin_tools() -> List[ToolDefinition]:
    return [ALL_TOOLS[name] for name in ADMIN_TOOL_NAMES if name in ALL_TOOLS]


ADMIN_SYSTEM_ADDENDUM = """
As a platform Admin you have full access to:
- All employees across all departments
- User creation, role management, and deactivation
- Department creation and updates
- Platform-wide analytics and reports
- Full audit trail access

Always confirm before modifying or deleting records.
"""
