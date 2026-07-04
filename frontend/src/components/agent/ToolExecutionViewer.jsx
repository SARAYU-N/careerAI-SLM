import { useState } from "react";
import { ChevronDown, ChevronUp, Check, X } from "lucide-react";

const TOOL_LABELS = {
  get_employee: "Looked up employee",
  search_employees: "Searched employees",
  update_employee: "Updated employee",
  get_interview_results: "Fetched interview data",
  get_skill_gaps: "Analyzed skill gaps",
  get_team_interview_summary: "Fetched team scores",
  get_all_departments: "Listed departments",
  get_department_metrics: "Fetched dept metrics",
  create_department: "Created department",
  update_department: "Updated department",
  get_analytics: "Ran analytics",
  generate_team_report: "Generated report",
  get_all_users: "Listed users",
  create_user: "Created user",
  update_user_role: "Updated role",
  assign_manager: "Assigned manager",
  create_audit_log: "Logged action",
  get_audit_logs: "Fetched audit logs",
};

export function ToolExecutionBadge({ execution }) {
  const [expanded, setExpanded] = useState(false);
  const success = execution.success;
  const label = TOOL_LABELS[execution.tool_name] || execution.tool_name;

  return (
    <div className="animate-fade-in">
      <button
        onClick={() => setExpanded(v => !v)}
        className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md transition-all"
        style={{
          background: success ? "var(--green-light)" : "var(--red-light)",
          color: success ? "var(--green)" : "var(--red)",
        }}
      >
        {success ? <Check size={10} /> : <X size={10} />}
        <span>{label}</span>
        {expanded ? <ChevronUp size={9} className="opacity-50" /> : <ChevronDown size={9} className="opacity-50" />}
      </button>

      {expanded && (
        <div className="mt-1.5 p-3 rounded-lg text-[11px] overflow-auto max-h-36" style={{
          background: "var(--admin-bg)",
          color: "var(--green)",
          fontFamily: "var(--font-mono)",
          border: "1px solid var(--admin-border)",
        }}>
          <pre className="whitespace-pre-wrap break-all leading-relaxed">
            {JSON.stringify(execution.result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export default function ToolExecutionViewer({ executions = [] }) {
  if (!executions.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {executions.map((ex, i) => (
        <ToolExecutionBadge key={`${ex.tool_name}-${i}`} execution={ex} />
      ))}
    </div>
  );
}
