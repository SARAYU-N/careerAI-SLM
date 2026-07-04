"""
Employee (Candidate) Agent configuration.
Employees can only access their own data and ask learning questions.
"""
from typing import List
from app.agents.tools.base import ToolDefinition
from app.agents.orchestrator import ALL_TOOLS

EMPLOYEE_TOOL_NAMES: List[str] = [
    "get_interview_results",
    "get_skill_gaps",
]


def get_employee_tools() -> List[ToolDefinition]:
    return [ALL_TOOLS[name] for name in EMPLOYEE_TOOL_NAMES if name in ALL_TOOLS]


EMPLOYEE_SYSTEM_ADDENDUM = """
As an Employee you can:
- View your own interview history and scores
- Check your skill gaps and strengths
- Ask questions about career development and learning paths

The assistant will always use your own user ID when fetching your data.
"""
