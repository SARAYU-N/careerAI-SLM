from typing import Any, Dict, Optional
from app.agents.tools.base import ToolDefinition
from app.services.audit_service import AuditService


async def create_audit_log(
    actor_id: str,
    actor_email: str,
    action: str,
    entity: str,
    entity_id: str = "",
    severity: str = "low",
    old_values: Optional[Dict] = None,
    new_values: Optional[Dict] = None,
) -> Dict[str, Any]:
    await AuditService.log(
        actor_id=actor_id,
        actor_email=actor_email,
        action=action,
        entity=entity,
        entity_id=entity_id or None,
        severity=severity,
        metadata={
            "source": "agent",
            "old_values": old_values or {},
            "new_values": new_values or {},
        },
        success=True,
    )
    return {
        "success": True,
        "message": f"Audit log created: {action} on {entity} ({entity_id})",
    }


async def get_audit_logs(
    actor_id: str = "",
    action: str = "",
    entity: str = "",
    limit: int = 20,
) -> Dict[str, Any]:
    result = await AuditService.get_logs(
        admin_id=actor_id or None,
        action=action or None,
        entity=entity or None,
        limit=min(limit, 100),
    )
    logs = result.get("logs", [])
    return {"success": True, "count": len(logs), "total": result.get("total", 0), "logs": logs}


# ── Tool definitions ───────────────────────────────────────────────────────────

CREATE_AUDIT_LOG_TOOL = ToolDefinition(
    name="create_audit_log",
    description=(
        "Record an audit trail entry for a completed action. "
        "Call this after every successful data modification."
    ),
    parameters={
        "type": "object",
        "properties": {
            "actor_id": {"type": "string", "description": "User ID performing the action"},
            "actor_email": {"type": "string", "description": "Email of the actor"},
            "action": {"type": "string", "description": "Action name, e.g. 'update_employee'"},
            "entity": {"type": "string", "description": "Entity type, e.g. 'employee'"},
            "entity_id": {"type": "string", "description": "ID of the modified entity"},
            "severity": {"type": "string", "enum": ["low", "medium", "high", "critical"], "default": "low"},
            "old_values": {"type": "object", "description": "Previous field values"},
            "new_values": {"type": "object", "description": "Updated field values"},
        },
        "required": ["actor_id", "actor_email", "action", "entity"],
    },
    handler=lambda **kw: create_audit_log(**kw),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)

GET_AUDIT_LOGS_TOOL = ToolDefinition(
    name="get_audit_logs",
    description="Retrieve recent audit log entries with optional filters. Admin only.",
    parameters={
        "type": "object",
        "properties": {
            "actor_id": {"type": "string", "description": "Filter by actor user ID"},
            "action": {"type": "string", "description": "Filter by action name"},
            "entity": {"type": "string", "description": "Filter by entity type"},
            "limit": {"type": "integer", "description": "Max entries to return", "default": 20},
        },
        "required": [],
    },
    handler=lambda **kw: get_audit_logs(**kw),
    allowed_roles={"admin"},
    requires_confirmation=False,
    risk_level="low",
)
