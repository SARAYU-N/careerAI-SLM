from typing import Any, Dict, Set

# Tools that require explicit user confirmation before execution
DESTRUCTIVE_TOOLS: Set[str] = {
    "update_employee",
    "delete_employee",
    "create_user",
    "update_user_role",
    "create_department",
    "update_department",
    "assign_manager",
}

# Risk level per tool (used to shape confirmation message)
TOOL_RISK: Dict[str, str] = {
    "delete_employee": "high",
    "update_user_role": "high",
    "update_employee": "medium",
    "create_user": "medium",
    "assign_manager": "medium",
    "create_department": "low",
    "update_department": "low",
}

# Per-role allowed tool names. "*" means all non-denied tools are allowed.
_ROLE_PERMISSIONS: Dict[str, Dict] = {
    "admin": {
        "allowed": "*",
        "denied": set(),
    },
    "manager": {
        "allowed": {
            "get_employee",
            "search_employees",
            "update_employee",
            "get_interview_results",
            "get_skill_gaps",
            "get_team_interview_summary",
            "get_department_metrics",
            "get_all_departments",
            "generate_team_report",
            "get_analytics",
            "rag_search",
            "create_audit_log",
        },
        "denied": {
            "delete_employee",
            "create_user",
            "update_user_role",
            "create_department",
            "update_department",
            "assign_manager",
            "get_all_users",
        },
    },
    "candidate": {
        "allowed": {
            "get_own_profile",
            "get_own_interviews",
            "get_own_skill_gaps",
            "rag_search",
        },
        "denied": "*",  # everything else denied
    },
}

# Fields a manager is allowed to update on an employee
MANAGER_UPDATABLE_FIELDS: Set[str] = {"full_name", "department_id", "skills"}

# All fields admin can update
ADMIN_UPDATABLE_FIELDS: Set[str] = {
    "full_name", "email", "role", "department_id",
    "manager_id", "skills", "is_active", "employee_id",
}


class PermissionDeniedError(Exception):
    def __init__(self, tool: str, role: str, reason: str = ""):
        self.tool = tool
        self.role = role
        super().__init__(
            f"Role '{role}' is not permitted to execute '{tool}'. {reason}".strip()
        )


class OwnershipError(Exception):
    pass


class RoleGuard:
    def __init__(self, user: Dict[str, Any]):
        self.user = user
        self.role: str = user.get("role", "candidate")
        self.user_id: str = str(user.get("_id", ""))
        self._perms = _ROLE_PERMISSIONS.get(self.role, _ROLE_PERMISSIONS["candidate"])

    # ── permission checks ─────────────────────────────────────────────

    def can_execute(self, tool_name: str) -> bool:
        allowed = self._perms["allowed"]
        denied = self._perms["denied"]

        if denied == "*":
            return tool_name in allowed
        if allowed == "*":
            return tool_name not in denied
        return tool_name in allowed and tool_name not in denied

    def assert_can_execute(self, tool_name: str) -> None:
        if not self.can_execute(tool_name):
            raise PermissionDeniedError(tool_name, self.role)

    def is_destructive(self, tool_name: str) -> bool:
        return tool_name in DESTRUCTIVE_TOOLS

    def risk_level(self, tool_name: str) -> str:
        return TOOL_RISK.get(tool_name, "low")

    # ── ownership checks ──────────────────────────────────────────────

    def can_access_employee(self, employee: Dict[str, Any]) -> bool:
        if self.role == "admin":
            return True
        emp_id = str(employee.get("_id", ""))
        if self.role == "manager":
            # Manager can see their own profile OR their direct reports
            return emp_id == self.user_id or str(employee.get("manager_id", "")) == self.user_id
        # candidates can only access themselves
        return emp_id == self.user_id

    def assert_can_access_employee(self, employee: Dict[str, Any]) -> None:
        if not self.can_access_employee(employee):
            raise OwnershipError(
                f"You do not have permission to access employee "
                f"'{employee.get('full_name', 'Unknown')}'. "
                "Managers can only access their direct reports."
            )

    # ── field-level guards ────────────────────────────────────────────

    def allowed_update_fields(self) -> Set[str]:
        if self.role == "admin":
            return ADMIN_UPDATABLE_FIELDS
        if self.role == "manager":
            return MANAGER_UPDATABLE_FIELDS
        return set()

    def sanitize_update(self, update_data: Dict[str, Any]) -> Dict[str, Any]:
        """Strip any fields the caller's role is not allowed to modify."""
        allowed = self.allowed_update_fields()
        return {k: v for k, v in update_data.items() if k in allowed}

    def filter_employee_fields(self, employee: Dict[str, Any]) -> Dict[str, Any]:
        """Return only the fields the caller is allowed to see."""
        if self.role == "admin":
            return {k: v for k, v in employee.items() if k != "password_hash"}

        visible: Set[str] = {
            "_id", "full_name", "email", "department_id",
            "manager_id", "employee_id", "skills", "is_active", "role",
        }
        if self.role == "candidate":
            visible = {"_id", "full_name", "email", "skills", "department_id"}

        return {k: v for k, v in employee.items() if k in visible}
