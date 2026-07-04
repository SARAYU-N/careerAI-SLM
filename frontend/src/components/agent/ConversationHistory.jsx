import { useEffect, useState } from "react";
import { useAgent } from "../../context/AgentContext";
import { Plus, MessageSquare } from "lucide-react";

function formatTime(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return "Just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch (_) {
    return "";
  }
}

export default function ConversationHistory({ onSelect, onNew }) {
  const { sessions, sessionId, loadSessions } = useAgent();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    loadSessions().finally(() => setLoading(false));
  }, [loadSessions]);

  if (loading) {
    return (
      <div className="p-3 space-y-2">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-11 rounded-lg animate-pulse" style={{ background: "var(--bg-surface-3)" }} />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full" style={{ fontFamily: "var(--font-body)" }}>
      <div className="flex items-center justify-between px-4 h-[52px] shrink-0" style={{
        borderBottom: "1px solid var(--border)",
      }}>
        <span className="text-[12px] font-semibold" style={{ color: "var(--text-secondary)" }}>History</span>
        <button
          onClick={onNew}
          className="flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md transition-colors"
          style={{ color: "var(--accent)" }}
          onMouseEnter={e => e.currentTarget.style.background = "var(--accent-light)"}
          onMouseLeave={e => e.currentTarget.style.background = "transparent"}
        >
          <Plus size={12} />
          New
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {sessions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <MessageSquare size={18} style={{ color: "var(--text-muted)", opacity: 0.4 }} />
            <p className="text-[11px] mt-2" style={{ color: "var(--text-muted)" }}>No conversations yet</p>
          </div>
        )}
        {sessions.map((s) => (
          <button
            key={s.session_id}
            onClick={() => onSelect(s.session_id)}
            className="w-full text-left px-3 py-2.5 rounded-lg text-[12px] transition-all duration-100"
            style={{
              background: s.session_id === sessionId ? "var(--bg-surface)" : "transparent",
              border: s.session_id === sessionId ? "1px solid var(--border-md)" : "1px solid transparent",
              color: "var(--text-primary)",
            }}
            onMouseEnter={e => {
              if (s.session_id !== sessionId) e.currentTarget.style.background = "var(--bg-surface)";
            }}
            onMouseLeave={e => {
              if (s.session_id !== sessionId) e.currentTarget.style.background = "transparent";
            }}
          >
            <div className="font-medium truncate leading-tight">{s.last_message || "New conversation"}</div>
            <div className="text-[10px] mt-1" style={{ color: "var(--text-muted)" }}>{formatTime(s.updated_at)}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
