import { useState } from "react";
import { AgentProvider } from "../../context/AgentContext";
import AgentChatPanel from "./AgentChatPanel";
import { useAuth } from "../../context/AuthContext";
import { agentApi } from "../../services/agentApi";
import AdminLayout from "../admin/AdminLayout";
import { RefreshCw, Settings } from "lucide-react";

function getGreeting(name) {
  const hour = new Date().getHours();
  const first = name?.split(" ")[0] || "";
  if (hour < 12) return `Good morning${first ? ", " + first : ""}`;
  if (hour < 17) return `Good afternoon${first ? ", " + first : ""}`;
  return `Good evening${first ? ", " + first : ""}`;
}

const ADMIN_QUICK_PROMPTS = [
  { text: "List all active managers", sub: "View user accounts" },
  { text: "How many employees in each department?", sub: "Department breakdown" },
  { text: "Show recent audit logs", sub: "Track system activity" },
  { text: "Generate platform-wide analytics", sub: "Full overview report" },
];

function RAGSettingsButton() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const triggerIndex = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const { data } = await agentApi.indexRag();
      setStatus({ ok: true, msg: `${data.total_indexed} docs indexed` });
    } catch (err) {
      setStatus({ ok: false, msg: err.response?.data?.detail || "Failed" });
    } finally {
      setLoading(false);
      setTimeout(() => setStatus(null), 4000);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {status && (
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md" style={{
          background: status.ok ? "var(--green-light)" : "var(--red-light)",
          color: status.ok ? "var(--green)" : "var(--red)",
        }}>
          {status.msg}
        </span>
      )}
      <button
        onClick={triggerIndex}
        disabled={loading}
        className="p-1.5 rounded-lg transition-colors disabled:opacity-50"
        style={{ color: "var(--text-muted)" }}
        onMouseEnter={e => e.currentTarget.style.background = "var(--bg-surface-2)"}
        onMouseLeave={e => e.currentTarget.style.background = "transparent"}
        title="Re-index knowledge base"
      >
        <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
      </button>
    </div>
  );
}

function AdminAssistantInner({ user }) {
  return (
    <div className="h-[calc(100vh-80px)] flex flex-col">
      {/* Minimal admin toolbar */}
      <div className="flex items-center justify-between px-4 h-10 shrink-0" style={{
        background: "var(--bg-surface-2)",
        borderBottom: "1px solid var(--border)",
      }}>
        <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          Admin Console
        </span>
        <RAGSettingsButton />
      </div>

      <div className="flex-1 min-h-0">
        <AgentChatPanel
          title="Orbit AI"
          greeting={getGreeting(user?.full_name)}
          placeholder="Message Orbit AI…"
          showSidebar={true}
          quickPrompts={ADMIN_QUICK_PROMPTS}
          role="admin"
        />
      </div>
    </div>
  );
}

export default function AdminAssistant() {
  const { user } = useAuth();

  return (
    <AdminLayout>
      <AgentProvider>
        <AdminAssistantInner user={user} />
      </AgentProvider>
    </AdminLayout>
  );
}
