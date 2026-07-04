"""
Agent Orchestrator — the main ReAct loop.

Flow per turn:
  1. Load / create conversation session
  2. Build system prompt (role-aware + RAG context)
  3. Inject user message into history
  4. Call Ollama with tools
  5. If tool_calls returned:
       a. Check each call against RoleGuard
       b. If destructive and unconfirmed → store as pending_action, return to user
       c. Otherwise → execute tool, append result, loop
  6. When LLM returns plain text → return to user
  7. Cap at MAX_ITERATIONS to prevent runaway loops
"""
import json
import logging
import re
import uuid
from datetime import datetime
from typing import Any, AsyncGenerator, Dict, List, Optional

from app.agents.permissions.role_guard import RoleGuard, PermissionDeniedError, OwnershipError
from app.agents.rag.retrieval_service import RetrievalService
from app.agents.guardrails import validate_response, validate_user_query
from app.agents.tools.base import ToolDefinition
from app.models.agent_schemas import PendingAction
from app.services import ollama_service as llm
from app.core.database import get_db

logger = logging.getLogger(__name__)

MAX_ITERATIONS = 8
SESSION_COLLECTION = "agent_sessions"


# ── Tool registry (populated by role agents) ──────────────────────────────────

from app.agents.tools.employee_tools import GET_EMPLOYEE_TOOL, SEARCH_EMPLOYEES_TOOL, UPDATE_EMPLOYEE_TOOL
from app.agents.tools.interview_tools import GET_INTERVIEW_RESULTS_TOOL, GET_SKILL_GAPS_TOOL, GET_TEAM_INTERVIEW_SUMMARY_TOOL
from app.agents.tools.department_tools import GET_ALL_DEPARTMENTS_TOOL, GET_DEPARTMENT_METRICS_TOOL, CREATE_DEPARTMENT_TOOL, UPDATE_DEPARTMENT_TOOL
from app.agents.tools.analytics_tools import GET_ANALYTICS_TOOL, GENERATE_TEAM_REPORT_TOOL
from app.agents.tools.user_tools import GET_ALL_USERS_TOOL, CREATE_USER_TOOL, UPDATE_USER_ROLE_TOOL, ASSIGN_MANAGER_TOOL
from app.agents.tools.audit_tools import CREATE_AUDIT_LOG_TOOL, GET_AUDIT_LOGS_TOOL

ALL_TOOLS: Dict[str, ToolDefinition] = {
    t.name: t for t in [
        GET_EMPLOYEE_TOOL, SEARCH_EMPLOYEES_TOOL, UPDATE_EMPLOYEE_TOOL,
        GET_INTERVIEW_RESULTS_TOOL, GET_SKILL_GAPS_TOOL, GET_TEAM_INTERVIEW_SUMMARY_TOOL,
        GET_ALL_DEPARTMENTS_TOOL, GET_DEPARTMENT_METRICS_TOOL, CREATE_DEPARTMENT_TOOL, UPDATE_DEPARTMENT_TOOL,
        GET_ANALYTICS_TOOL, GENERATE_TEAM_REPORT_TOOL,
        GET_ALL_USERS_TOOL, CREATE_USER_TOOL, UPDATE_USER_ROLE_TOOL, ASSIGN_MANAGER_TOOL,
        CREATE_AUDIT_LOG_TOOL, GET_AUDIT_LOGS_TOOL,
    ]
}


# ── System prompts ─────────────────────────────────────────────────────────────

_SYSTEM_BASE = """You are Orbit AI, an assistant for the Talent Orbit HR platform.
You ONLY answer using data from tool calls. You NEVER make up data.

USER: {name} (ID: {user_id}, Role: {role})
"{name}" is the logged-in user — NEVER look them up as an employee.

RULES:
1. ONLY use tools to get data. NEVER invent names, scores, or percentages.
2. If a tool returns empty/zero/error → say "not recorded yet" or "no data found".
3. NEVER say "based on my knowledge" or guess. You have NO knowledge beyond tools.
4. Use bullet points. Be concise. Present data clearly.
5. If asked about topics outside HR data → say "I can help with employee data, scores, skills, and reports."
6. The role "candidate" means "Trainee" — always display it as Trainee to the user.

{rag_context}"""

_ROLE_ADDENDA = {
    "admin": "\nYou are an Admin assistant. You can: view all employees, manage departments, change roles, generate reports, view audit logs.",
    "manager": "\nYou are a Manager assistant. You can ONLY see the manager's direct reports. If access_restricted=True → say the employee is not in their team. NEVER repeat names from the user's question as if they are data.",
    "candidate": "\nYou are an Employee assistant. You can: view own profile, own interview history, own skill gaps.",
}


def _build_system_prompt(user: Dict, rag_context: str, team_context: str = "") -> str:
    role = user.get("role", "candidate")
    user_id = str(user.get("_id", ""))
    prompt = _SYSTEM_BASE.format(
        role=role,
        name=user.get("full_name", "User"),
        user_id=user_id,
        rag_context=f"\n{rag_context}\n" if rag_context else "",
    )
    addendum = _ROLE_ADDENDA.get(role, "")
    if role == "manager":
        addendum += team_context
        addendum += (
            f"\n\nYOU are '{user.get('full_name', '')}' (ID: '{user_id}'). NEVER look yourself up."
            f"\nFor team data use these shortcuts:"
            f"\n- Team skill gaps → generate_team_report(manager_id='{user_id}')"
            f"\n- Team scores → get_team_interview_summary(user_ids=[list above])"
            f"\n- One person → get_employee(identifier='Name', search_by='name')"
            f"\n- NEVER search for your own name."
        )
    return prompt + addendum


def _tools_for_role(role: str) -> List[ToolDefinition]:
    return [t for t in ALL_TOOLS.values() if role in t.allowed_roles]


_TOOL_KEYWORDS: List[tuple] = [
    ({"employee", "staff", "search", "find", "who", "people", "person", "member"}, ["search_employees", "get_employee"]),
    ({"update", "change", "modify", "edit", "set"}, ["update_employee", "update_user_role", "update_department", "assign_manager"]),
    ({"interview", "result", "score", "performance"}, ["get_interview_results", "get_team_interview_summary"]),
    ({"skill", "gap", "missing", "competency"}, ["get_skill_gaps", "get_analytics"]),
    ({"department", "team", "org", "unit"}, ["get_all_departments", "get_department_metrics", "create_department"]),
    ({"report", "analytics", "stat", "metric", "overview", "summary", "count", "many", "total"}, ["get_analytics", "generate_team_report", "search_employees"]),
    ({"user", "role", "admin", "create", "account"}, ["get_all_users", "create_user", "update_user_role"]),
    ({"audit", "log", "history", "activity"}, ["get_audit_logs", "create_audit_log"]),
]

MAX_TOOLS = 6


def _select_tools(message: str, role: str) -> List[ToolDefinition]:
    """Return at most MAX_TOOLS most relevant tools for this message."""
    allowed = {t.name: t for t in _tools_for_role(role)}
    msg_lower = message.lower()
    scored: Dict[str, int] = {}
    for keywords, tool_names in _TOOL_KEYWORDS:
        if any(kw in msg_lower for kw in keywords):
            for name in tool_names:
                if name in allowed:
                    scored[name] = scored.get(name, 0) + 1

    # Sort by score descending, fill up to MAX_TOOLS from allowed if needed
    ranked = sorted(scored, key=lambda n: -scored[n])
    selected = ranked[:MAX_TOOLS]
    if not selected:
        # No keyword match — fall back to the first MAX_TOOLS allowed tools
        selected = list(allowed.keys())[:MAX_TOOLS]
    return [allowed[n] for n in selected if n in allowed]


# ── Session management ─────────────────────────────────────────────────────────

async def _load_session(session_id: Optional[str], user_id: str) -> Dict[str, Any]:
    db = get_db()
    if session_id:
        session = await db[SESSION_COLLECTION].find_one(
            {"session_id": session_id, "user_id": user_id}
        )
        if session:
            return session
    # Create new session
    now = datetime.utcnow()
    session = {
        "session_id": str(uuid.uuid4()),
        "user_id": user_id,
        "messages": [],
        "pending_action": None,
        "created_at": now,
        "updated_at": now,
    }
    await db[SESSION_COLLECTION].insert_one(session)
    return session


async def _save_session(session: Dict[str, Any]) -> None:
    db = get_db()
    session["updated_at"] = datetime.utcnow()
    await db[SESSION_COLLECTION].update_one(
        {"session_id": session["session_id"]},
        {"$set": {
            "messages": session["messages"],
            "pending_action": session.get("pending_action"),
            "updated_at": session["updated_at"],
        }},
    )


# ── Tool execution ─────────────────────────────────────────────────────────────

async def _execute_tool(
    tool_def: ToolDefinition,
    arguments: Dict[str, Any],
    _guard: RoleGuard,
    tool_call_id: str,
) -> Dict[str, Any]:
    """Execute a tool handler and return structured result."""
    try:
        result = await tool_def.handler(**arguments)
    except PermissionDeniedError as e:
        result = {"success": False, "error": str(e), "permission_denied": True}
    except OwnershipError as e:
        result = {"success": False, "error": str(e), "ownership_denied": True}
    except Exception as e:
        logger.error(f"Tool '{tool_def.name}' raised: {e}", exc_info=True)
        result = {"success": False, "error": f"Tool execution error: {e}"}

    return {
        "tool_name": tool_def.name,
        "tool_call_id": tool_call_id,
        "result": result,
        "success": result.get("success", False),
    }


# ── Manager team pre-fetch ─────────────────────────────────────────────────────

async def _build_manager_team_context(user_id: str) -> str:
    """Pre-fetch direct reports and return a formatted string for the system prompt."""
    try:
        from app.repositories.employee_repository import EmployeeRepository
        db = get_db()
        team = await EmployeeRepository(db).find_by_manager(user_id)
        if not team:
            return "\nYour team has no direct reports assigned yet."
        lines = ["\nYOUR DIRECT REPORTS — already fetched, use these IDs directly in tool calls:"]
        for emp in team:
            lines.append(
                f"  • {emp.get('full_name', 'Unknown')} | ID: {emp['_id']}"
                f" | Email: {emp.get('email', '')}"
                f" | Dept: {emp.get('department_id', 'N/A')}"
            )
        ids = [emp["_id"] for emp in team]
        lines.append(f"\nAll team member IDs as a list: {ids}")
        lines.append(
            f"\nSHORTCUTS — call these directly without a search step:"
            f"\n  • Skill gaps for whole team  → generate_team_report(manager_id='{user_id}')"
            f"\n  • Team interview scores       → get_team_interview_summary(user_ids={ids})"
            f"\n  • Team analytics overview     → get_analytics(manager_id='{user_id}')"
        )
        return "\n".join(lines)
    except Exception as e:
        logger.warning(f"Could not pre-fetch team context: {e}")
        return ""


# ── Main orchestrator ──────────────────────────────────────────────────────────

class AgentOrchestrator:

    @staticmethod
    async def chat(
        user: Dict[str, Any],
        message: str,
        session_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Non-streaming agent turn using JSON-prompt tool calling.
        Avoids the heavy OpenAI function-calling schema so small CPU-bound
        models can respond quickly.

        Returns: {session_id, response, requires_confirmation, pending_action, tool_executions, model_used}
        """
        user_id = str(user["_id"])
        role = user.get("role", "candidate")
        guard = RoleGuard(user)

        # Pre-validate: catch out-of-scope queries before hitting the LLM
        redirect = validate_user_query(message, role)
        if redirect:
            session = await _load_session(session_id, user_id)
            session["messages"].append({"role": "user", "content": message, "timestamp": str(datetime.utcnow())})
            session["messages"].append({"role": "assistant", "content": redirect, "timestamp": str(datetime.utcnow())})
            await _save_session(session)
            return {
                "session_id": session["session_id"],
                "response": redirect,
                "requires_confirmation": False,
                "pending_action": None,
                "tool_executions": [],
                "model_used": "guardrail",
            }

        session = await _load_session(session_id, user_id)
        tool_executions: List[Dict] = []

        rag_context = RetrievalService.build_context_string(message)
        available_tools = _select_tools(message, role)

        # Pre-fetch team roster for managers so LLM knows member IDs without extra tool calls
        team_context = await _build_manager_team_context(user_id) if role == "manager" else ""

        # Build a compact tool catalogue for the system prompt
        tool_lines = "\n".join(
            f"- {t.name}: {t.description}"
            for t in available_tools
        )
        tool_section = (
            f"\nAVAILABLE TOOLS:\n{tool_lines}\n\n"
            "To call a tool respond with EXACTLY this on its own line (no other text):\n"
            'TOOL:{"tool":"<name>","args":{<key>:<value>}}\n'
            "After receiving the tool result, write your final answer in plain text."
        ) if available_tools else ""

        system_prompt = _build_system_prompt(user, rag_context, team_context) + tool_section

        history = session["messages"][-6:]
        session["messages"].append({"role": "user", "content": message, "timestamp": str(datetime.utcnow())})

        lm_messages = [{"role": "system", "content": system_prompt}] + [
            {"role": m["role"], "content": m.get("content", "")}
            for m in history
        ] + [{"role": "user", "content": message}]

        final_response = ""
        model_used = llm.OLLAMA_MODEL

        for _ in range(MAX_ITERATIONS):
            raw = await llm.chat(messages=lm_messages, temperature=0.3)

            # Detect TOOL:{...} anywhere in the response; strip markdown fences first
            cleaned = re.sub(r'```[a-z]*\n?', '', raw).strip()
            tool_match = re.search(r'TOOL:\s*(\{.*?\})\s*$', cleaned, re.DOTALL | re.MULTILINE | re.IGNORECASE)
            if not tool_match:
                # Fallback: find first {...} after "TOOL:"
                tool_match = re.search(r'TOOL:\s*(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})', cleaned, re.DOTALL | re.IGNORECASE)
            if not tool_match:
                final_response = raw.strip()
                session["messages"].append({
                    "role": "assistant",
                    "content": final_response,
                    "timestamp": str(datetime.utcnow()),
                })
                break

            # Parse the tool call — try to fix minor JSON issues
            raw_json = tool_match.group(1).strip()
            try:
                call = json.loads(raw_json)
            except json.JSONDecodeError:
                # Remove trailing commas and retry
                raw_json = re.sub(r',\s*([}\]])', r'\1', raw_json)
                try:
                    call = json.loads(raw_json)
                except json.JSONDecodeError:
                    logger.warning(f"Unparseable tool JSON: {raw_json!r}")
                    # Fall back to plain LLM answer on this turn
                    final_response = raw.split("TOOL:")[0].strip() or "I could not complete that action. Please try again."
                    session["messages"].append({"role": "assistant", "content": final_response, "timestamp": str(datetime.utcnow())})
                    break

            tool_name = call.get("tool", "")
            args = call.get("args", {})

            call_id = str(uuid.uuid4())
            tool_def = ALL_TOOLS.get(tool_name)

            if not tool_def:
                tool_result_text = json.dumps({"success": False, "error": f"Unknown tool: {tool_name}"})
            else:
                try:
                    guard.assert_can_execute(tool_name)
                except PermissionDeniedError as e:
                    tool_result_text = json.dumps({"success": False, "error": str(e)})
                    tool_def = None

                if tool_def and tool_def.requires_confirmation:
                    desc = _describe_action(tool_name, args)
                    confirmation_msg = _build_confirmation_message(tool_name, args, desc, guard.risk_level(tool_name))
                    pending = PendingAction(
                        tool_name=tool_name,
                        arguments=args,
                        description=desc,
                        risk_level=guard.risk_level(tool_name),
                        confirmation_message=confirmation_msg,
                        tool_call_id=call_id,
                    )
                    session["pending_action"] = pending.model_dump()
                    await _save_session(session)
                    return {
                        "session_id": session["session_id"],
                        "response": confirmation_msg,
                        "requires_confirmation": True,
                        "pending_action": pending.model_dump(),
                        "tool_executions": tool_executions,
                        "model_used": model_used,
                    }

                if tool_def:
                    exec_result = await _execute_tool(tool_def, args, guard, call_id)

                    # Enforce manager ownership: filter employee results to direct reports only
                    if role == "manager" and exec_result.get("result", {}).get("success"):
                        r = exec_result["result"]
                        if tool_name == "get_employee" and "employee" in r:
                            if not guard.can_access_employee(r["employee"]):
                                exec_result["result"] = {
                                    "success": False,
                                    "access_restricted": True,
                                    "error": (
                                        f"'{r['employee'].get('full_name', 'This employee')}' "
                                        "is not in your direct reports. They belong to a "
                                        "different team or department that you do not have access to."
                                    ),
                                }
                        elif tool_name == "search_employees" and "employees" in r:
                            filtered = [e for e in r["employees"] if guard.can_access_employee(e)]
                            exec_result["result"]["employees"] = filtered
                            exec_result["result"]["count"] = len(filtered)
                            if not filtered:
                                exec_result["result"]["message"] = (
                                    "No employees matching your query were found in your direct reports."
                                )

                    tool_executions.append(exec_result)
                    tool_result_text = _format_tool_result(tool_name, exec_result["result"])

            # Feed result back so the LLM writes the final answer
            lm_messages.append({"role": "assistant", "content": raw})
            lm_messages.append({"role": "user", "content": (
                f"TOOL RESULT:\n{tool_result_text}\n\n"
                "Summarize this data for the user. Rules:\n"
                "- Keep the **bold names** and structure from the data above.\n"
                "- Use exact names, numbers, and skills. Do NOT invent any.\n"
                "- If a value is 0, empty, or missing → say \"not recorded yet\".\n"
                "- Add a brief 1-sentence insight if the data suggests something (e.g. \"3 of 5 members have gaps in cloud skills\").\n"
                "- Keep Profile: links exactly as shown — do not remove or change them.\n"
                "- Do NOT add information not in the TOOL RESULT."
            )})
        else:
            final_response = "I reached the maximum reasoning steps. Please rephrase or break it into smaller questions."

        # Post-validate: check for hallucinations and off-topic content
        guardrail = validate_response(
            final_response,
            tool_executions,
            message,
            role,
        )
        if not guardrail.passed:
            logger.info(f"Guardrail flags: {guardrail.flags}")
            final_response = guardrail.response
            # Update the last assistant message in session
            if session["messages"] and session["messages"][-1]["role"] == "assistant":
                session["messages"][-1]["content"] = final_response

        await _save_session(session)
        return {
            "session_id": session["session_id"],
            "response": final_response,
            "requires_confirmation": False,
            "pending_action": None,
            "tool_executions": tool_executions,
            "model_used": model_used,
        }

    @staticmethod
    async def confirm_action(
        user: Dict[str, Any],
        session_id: str,
        confirmed: bool,
        reason: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Execute or cancel the pending action stored in a session."""
        user_id = str(user["_id"])
        session = await _load_session(session_id, user_id)
        pending_raw = session.get("pending_action")

        if not pending_raw:
            return {"success": False, "error": "No pending action found for this session"}

        pending = PendingAction(**pending_raw)

        if not confirmed:
            session["pending_action"] = None
            session["messages"].append({
                "role": "assistant",
                "content": f"Action cancelled.{f' Reason: {reason}' if reason else ''}",
                "timestamp": str(datetime.utcnow()),
            })
            await _save_session(session)
            return {"success": True, "response": "Action cancelled.", "session_id": session_id}

        # Execute the confirmed action
        tool_def = ALL_TOOLS.get(pending.tool_name)
        if not tool_def:
            return {"success": False, "error": f"Tool '{pending.tool_name}' no longer available"}

        guard = RoleGuard(user)
        exec_result = await _execute_tool(tool_def, pending.arguments, guard, pending.tool_call_id)

        # Auto-create audit log for successful mutations
        if exec_result["success"]:
            from app.services.audit_service import AuditService
            await AuditService.log(
                actor_id=user_id,
                actor_email=user.get("email", ""),
                action=pending.tool_name,
                entity=_infer_entity(pending.tool_name),
                entity_id=str(pending.arguments.get("employee_id", pending.arguments.get("user_id", ""))),
                severity=pending.risk_level,
                metadata={
                    "source": "agent_confirmed",
                    "arguments": pending.arguments,
                    "old_values": exec_result["result"].get("old_values", {}),
                    "new_values": exec_result["result"].get("new_values", {}),
                },
                success=True,
            )

        response_text = (
            f"Done! {pending.description} completed successfully."
            if exec_result["success"]
            else f"The action failed: {exec_result['result'].get('error', 'Unknown error')}"
        )

        session["pending_action"] = None
        session["messages"].append({
            "role": "assistant",
            "content": response_text,
            "timestamp": str(datetime.utcnow()),
        })
        await _save_session(session)

        return {
            "success": exec_result["success"],
            "response": response_text,
            "session_id": session_id,
            "result": exec_result["result"],
        }

    @staticmethod
    async def stream_chat(
        user: Dict[str, Any],
        message: str,
        session_id: Optional[str] = None,
    ) -> AsyncGenerator[str, None]:
        """
        SSE-compatible streaming chat.
        Runs the full tool loop via chat(), then streams the final answer word-by-word.
        No second LLM call — the tool loop already produces the correct response.
        """
        try:
            result = await AgentOrchestrator.chat(user, message, session_id)
        except Exception as e:
            yield f"event: error\ndata: {json.dumps({'error': str(e)})}\n\n"
            return

        sid = result["session_id"]

        if result.get("requires_confirmation"):
            pending = result["pending_action"]
            yield f"event: pending_action\ndata: {json.dumps(pending)}\n\n"
            yield f"event: done\ndata: {json.dumps({'session_id': sid, 'requires_confirmation': True})}\n\n"
            return

        # Emit tool executions so the UI can show what the agent did
        for te in result.get("tool_executions", []):
            yield f"event: tool_result\ndata: {json.dumps(te, default=str)}\n\n"

        # Stream the final answer word-by-word (no second LLM call)
        final_text = result.get("response", "")
        if final_text:
            words = final_text.split(" ")
            for i, word in enumerate(words):
                token = word if i == len(words) - 1 else word + " "
                yield f"event: token\ndata: {json.dumps({'content': token})}\n\n"

        yield f"event: done\ndata: {json.dumps({'session_id': sid, 'requires_confirmation': False})}\n\n"

    @staticmethod
    async def get_sessions(user_id: str, limit: int = 10) -> List[Dict]:
        db = get_db()
        cursor = db[SESSION_COLLECTION].find(
            {"user_id": user_id},
            {"messages": {"$slice": -1}, "session_id": 1, "created_at": 1, "updated_at": 1}
        ).sort("updated_at", -1).limit(limit)

        sessions = []
        async for s in cursor:
            s["_id"] = str(s["_id"])
            last = s.get("messages", [{}])
            sessions.append({
                "session_id": s["session_id"],
                "created_at": str(s.get("created_at", "")),
                "updated_at": str(s.get("updated_at", "")),
                "last_message": last[-1].get("content", "")[:100] if last else "",
            })
        return sessions

    @staticmethod
    async def get_session_history(session_id: str, user_id: str) -> Optional[List[Dict]]:
        db = get_db()
        session = await db[SESSION_COLLECTION].find_one(
            {"session_id": session_id, "user_id": user_id}
        )
        if not session:
            return None
        return session.get("messages", [])

    @staticmethod
    async def delete_session(session_id: str, user_id: str) -> bool:
        db = get_db()
        result = await db[SESSION_COLLECTION].delete_one(
            {"session_id": session_id, "user_id": user_id}
        )
        return result.deleted_count > 0


# ── Helpers ────────────────────────────────────────────────────────────────────

def _describe_action(tool_name: str, args: Dict[str, Any]) -> str:
    descriptions = {
        "update_employee": lambda a: f"Update employee {a.get('employee_id', '')} with fields: {list(a.get('update_fields', {}).keys())}",
        "delete_employee": lambda a: f"Delete employee {a.get('employee_id', '')}",
        "create_user": lambda a: f"Create new user '{a.get('full_name', '')}' ({a.get('email', '')}) with role '{a.get('role', '')}'",
        "update_user_role": lambda a: f"Change role of user {a.get('user_id', '')} to '{a.get('new_role', '')}'",
        "assign_manager": lambda a: f"Assign manager {a.get('manager_id', '')} to employee {a.get('employee_id', '')}",
        "create_department": lambda a: f"Create department '{a.get('name', '')}'",
        "update_department": lambda a: f"Update department {a.get('department_id', '')} with: {list(a.get('update_fields', {}).keys())}",
    }
    fn = descriptions.get(tool_name)
    return fn(args) if fn else f"Execute {tool_name}"


def _build_confirmation_message(_tool_name: str, _args: Dict, description: str, risk: str) -> str:
    risk_emojis = {"low": "ℹ️", "medium": "⚠️", "high": "🚨"}
    emoji = risk_emojis.get(risk, "❓")
    return (
        f"{emoji} **Confirmation Required** ({risk.upper()} risk)\n\n"
        f"**Action:** {description}\n\n"
        f"Do you want to proceed? Reply **yes** to confirm or **no** to cancel."
    )


def _infer_entity(tool_name: str) -> str:
    if "employee" in tool_name:
        return "employee"
    if "user" in tool_name:
        return "user"
    if "department" in tool_name:
        return "department"
    return "entity"


def _format_employee_brief(emp: Dict[str, Any]) -> str:
    """
    Build a rich briefing-style summary from an enriched employee dict.
    This guides the small LLM to write a proper narrative answer.
    """
    name = emp.get("full_name", "Unknown")
    role = emp.get("display_role") or emp.get("role", "Unknown")
    dept = emp.get("department_name") or "Unassigned"
    email = emp.get("email", "")
    batch = emp.get("batch", "")
    profile_url = emp.get("profile_url", "")

    # Skills
    skills = emp.get("all_skills") or emp.get("extracted_skills") or emp.get("skills") or []
    top_skills = skills[:8]
    remaining = len(skills) - len(top_skills)

    # Resume analysis
    resume_score = emp.get("resume_score")
    analysis = emp.get("latest_resume_analysis") or {}
    matched = analysis.get("matched_skills") or []
    critical_missing = analysis.get("critical_missing") or []
    moderate_missing = analysis.get("moderate_missing") or []

    lines = [
        f"**{name}** — {role} in {dept}" + (f" (Batch {batch})" if batch else ""),
        f"Email: {email}",
        "",
    ]

    # Skills section
    if top_skills:
        skill_str = ", ".join(top_skills)
        if remaining > 0:
            skill_str += f" + {remaining} more"
        lines.append(f"Top skills: {skill_str}")
    else:
        lines.append("Skills: None recorded yet")

    # Resume analysis section
    if resume_score is not None:
        lines.append("")
        lines.append(f"Resume match score: {resume_score}%")
        if matched:
            lines.append(f"Matched skills: {', '.join(matched)}")
        if critical_missing:
            lines.append(f"Critical gaps: {', '.join(critical_missing[:6])}")
        if moderate_missing:
            lines.append(f"Nice-to-have gaps: {', '.join(moderate_missing[:4])}")

    if profile_url:
        lines.append("")
        lines.append(f"Profile: {profile_url}")

    return "\n".join(lines)


def _format_tool_result(tool_name: str, result: Dict[str, Any]) -> str:
    """
    Convert a structured tool result into readable plain text so that small
    models don't need to parse raw JSON when writing their final answer.
    Falls back to JSON for unknown tools.
    """
    if not result.get("success"):
        return f"Error: {result.get('error', 'Tool call failed')}"

    if tool_name == "generate_team_report":
        team_size = result.get("team_size", 0)
        members = result.get("members", [])
        depts = result.get("departments", [])
        lines = [
            f"**Team Overview** — {team_size} members" + (f" across {', '.join(depts)}" if depts else ""),
            "",
        ]
        strong_members = []
        needs_attention = []
        for m in members:
            name = m.get("name", "Unknown")
            gaps = m.get("skill_gaps", [])
            strengths = m.get("strengths", [])
            skills = m.get("skills", [])
            if gaps:
                needs_attention.append(f"- **{name}** — gaps in {', '.join(gaps[:4])}")
            elif strengths:
                strong_members.append(f"- **{name}** — strong in {', '.join(strengths[:4])}")
            else:
                strong_members.append(f"- **{name}** — {len(skills)} skills on file, no gaps identified")
        if needs_attention:
            lines.append("Needs development:")
            lines.extend(needs_attention)
            lines.append("")
        if strong_members:
            lines.append("Performing well:")
            lines.extend(strong_members)
        if not members:
            lines.append("No team member data available yet.")
        return "\n".join(lines)

    if tool_name == "get_team_interview_summary":
        team_size = result.get("team_size", 0)
        avg = result.get("team_avg_score", 0)
        summaries = result.get("member_summaries", [])
        lines = [
            f"**Team Interview Summary** — {team_size} members, average score {avg:.0f}%",
            "",
        ]
        top = sorted(summaries, key=lambda m: m.get("avg_score", 0), reverse=True)
        for m in top:
            name = m.get("name") or m.get("user_id", "Unknown")
            count = m.get("interviews_completed", 0)
            score = m.get("avg_score", 0)
            status = "no interviews yet" if count == 0 else f"{count} interview(s), scored {score:.0f}%"
            lines.append(f"- **{name}** — {status}")
        if not summaries:
            lines.append("No interview data recorded for this team yet.")
        return "\n".join(lines)

    if tool_name == "get_analytics":
        total = result.get("total_employees", 0)
        interviews = result.get("interviews_completed", 0)
        avg_score = result.get("avg_interview_score", 0)
        top_skills = result.get("top_skills", [])
        lines = [
            f"**Platform Analytics**",
            f"- {total} total employees",
            f"- {interviews} interviews completed (avg score: {avg_score:.0f}%)",
        ]
        if top_skills:
            lines.append("")
            lines.append("Most common skills across the platform:")
            for s in top_skills[:8]:
                lines.append(f"- {s['skill']} — {s['count']} people")
        return "\n".join(lines)

    if tool_name == "get_skill_gaps":
        gaps = result.get("skill_gaps", [])
        strengths = result.get("strengths", [])
        lines = []
        if gaps:
            lines.append(f"**Skill gaps** (below 60%): {', '.join(gaps)}")
        else:
            lines.append("**Skill gaps**: None identified — all assessed areas are above threshold")
        if strengths:
            lines.append(f"**Strengths** (above 80%): {', '.join(strengths)}")
        else:
            lines.append("**Strengths**: No areas scored above 80% yet")
        return "\n".join(lines)

    if tool_name == "get_interview_results":
        stats = result.get("stats", {})
        total = stats.get("total_sessions", 0)
        avg = stats.get("avg_score", 0)
        sessions = result.get("sessions", [])
        lines = [
            f"**Interview History** — {total} session(s), average score {avg:.0f}%",
            "",
        ]
        if sessions:
            for s in sessions:
                score = s.get("overall_score")
                score_str = f"{score:.0f}%" if score is not None else "pending"
                role = s.get("role", "Unknown role")
                status = s.get("status", "")
                lines.append(f"- {role} — scored {score_str}" + (f" ({status})" if status else ""))
        else:
            lines.append("No interview sessions recorded yet.")
        return "\n".join(lines)

    if tool_name == "get_employee":
        emp = result.get("employee", {})
        return _format_employee_brief(emp)

    if tool_name == "search_employees":
        emps = result.get("employees", [])
        if not emps:
            return "No employees found matching the query."
        if len(emps) == 1:
            return _format_employee_brief(emps[0])
        lines = [f"Found {len(emps)} employee(s):\n"]
        for e in emps:
            dept = e.get("department_name") or "Unassigned"
            role = e.get("display_role") or e.get("role", "")
            skills = e.get("all_skills") or e.get("extracted_skills") or []
            skill_count = len(skills)
            score = e.get("resume_score")
            score_str = f" | Resume: {score}%" if score is not None else ""
            lines.append(
                f"- **{e.get('full_name', 'Unknown')}** — {role}, {dept}"
                f" | {skill_count} skills on file{score_str}"
            )
        return "\n".join(lines)

    # Default: raw JSON (compact tools / simple responses)
    return json.dumps(result, default=str)
