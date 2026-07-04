import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAgent } from "../../context/AgentContext";
import ConfirmationDialog from "./ConfirmationDialog";
import ToolExecutionViewer from "./ToolExecutionViewer";
import ConversationHistory from "./ConversationHistory";
import {
  Send, Plus, User, PanelLeftClose, PanelLeft,
  ArrowUp, Sparkles, AlertCircle, ExternalLink,
} from "lucide-react";

/* ── Profile link button ── */
function ProfileButton({ url }) {
  return (
    <Link
      to={url}
      className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all hover:opacity-90 active:scale-95 no-underline"
      style={{
        background: "var(--accent)",
        color: "white",
      }}
    >
      <ExternalLink size={12} />
      View Profile
    </Link>
  );
}

/* ── Markdown-lite renderer ── */
function FormattedText({ text }) {
  if (!text) return null;
  const lines = text.split("\n");
  let profileUrl = null;

  return (
    <div className="leading-[1.75] text-[14px]" style={{ fontFamily: "var(--font-body)" }}>
      {lines.map((line, i) => {
        // Detect profile URL lines and render as button instead
        const profileMatch = line.match(/Profile:\s*(\/admin\/users\/\S+)/);
        if (profileMatch) {
          profileUrl = profileMatch[1];
          return <ProfileButton key={i} url={profileUrl} />;
        }

        const isBullet = /^[\-•*]\s/.test(line.trim());
        const content = isBullet ? line.replace(/^[\-•*]\s+/, "") : line;
        const parts = content.split(/\*\*(.+?)\*\*/g);
        const rendered = parts.map((p, j) =>
          j % 2 === 1 ? <strong key={j} className="font-semibold" style={{ color: "var(--text-primary)" }}>{p}</strong> : p
        );
        if (!line.trim()) return <div key={i} className="h-2.5" />;
        if (isBullet) return (
          <div key={i} className="flex gap-2.5 mb-1 items-baseline pl-0.5">
            <span className="w-[5px] h-[5px] rounded-full shrink-0 mt-[2px]" style={{ background: "var(--accent)" }} />
            <span>{rendered}</span>
          </div>
        );
        return <div key={i} className="mb-0.5">{rendered}</div>;
      })}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-3 py-1">
      <div className="flex gap-1">
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="w-[7px] h-[7px] rounded-full"
            style={{
              background: "var(--accent)",
              opacity: 0.5,
              animation: "agent-dot 1.4s ease-in-out infinite",
              animationDelay: `${i * 180}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/* ── ChatGPT-style full-width message row ── */
function MessageRow({ msg }) {
  const isUser = msg.role === "user";
  if (msg.role === "system") return null;

  return (
    <div className="animate-fade-in">
      <div className="max-w-[720px] mx-auto px-4">
        <div className={`flex gap-4 py-5 ${isUser ? "" : ""}`}>
          {/* Avatar */}
          <div className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center ${
            isUser
              ? "ring-1 ring-black/5"
              : ""
          }`} style={{
            background: isUser ? "var(--bg-surface-2)" : "var(--accent)",
          }}>
            {isUser
              ? <User size={14} style={{ color: "var(--text-secondary)" }} />
              : <Sparkles size={14} className="text-white" />}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0 pt-0.5">
            <p className="text-[12px] font-semibold mb-1.5" style={{
              color: isUser ? "var(--text-primary)" : "var(--accent)",
              fontFamily: "var(--font-display)",
            }}>
              {isUser ? "You" : "Orbit AI"}
            </p>

            {msg.isConfirmationResult ? (
              <div className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium ${
                msg.success
                  ? "text-emerald-700"
                  : "text-red-700"
              }`} style={{
                background: msg.success ? "var(--green-light)" : "var(--red-light)",
              }}>
                {msg.success ? "✓" : "✗"} {msg.content}
              </div>
            ) : isUser ? (
              <p className="text-[14px] leading-relaxed" style={{
                color: "var(--text-primary)",
                fontFamily: "var(--font-body)",
              }}>{msg.content}</p>
            ) : (
              <div style={{ color: "var(--text-secondary)" }}>
                <FormattedText text={msg.content} />
                {msg.streaming && (
                  <span className="inline-block w-[2px] h-4 ml-0.5 align-middle rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
                )}
              </div>
            )}

            {msg.toolExecutions?.length > 0 && (
              <div className="mt-3">
                <ToolExecutionViewer executions={msg.toolExecutions} />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="h-px w-full" style={{ background: "var(--border)" }} />
    </div>
  );
}

/* ── Empty state ── */
function EmptyState({ greeting, quickPrompts = [], onPromptClick }) {
  return (
    <div className="flex flex-col items-center justify-center flex-1 px-6 animate-fade-in">
      <div className="max-w-lg w-full flex flex-col items-center">
        {/* Logo mark */}
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-6 shadow-md" style={{
          background: "var(--accent)",
          boxShadow: "0 4px 14px rgba(37, 99, 235, 0.25)",
        }}>
          <Sparkles size={22} className="text-white" />
        </div>

        <h2 className="text-[22px] font-bold tracking-tight mb-1" style={{
          color: "var(--text-primary)",
          fontFamily: "var(--font-display)",
        }}>
          {greeting}
        </h2>
        <p className="text-[14px] mb-10" style={{ color: "var(--text-muted)" }}>
          How can I assist you today?
        </p>

        {/* Suggestion grid - 2x2 */}
        {quickPrompts.length > 0 && (
          <div className="grid grid-cols-2 gap-3 w-full">
            {quickPrompts.map((p, i) => (
              <button
                key={i}
                onClick={() => onPromptClick(p.text)}
                className="group text-left px-4 py-3.5 rounded-xl transition-all duration-150 hover:-translate-y-0.5"
                style={{
                  border: "1px solid var(--border-md)",
                  background: "var(--bg-surface)",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = "var(--accent)";
                  e.currentTarget.style.boxShadow = "0 4px 12px rgba(37, 99, 235, 0.08)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = "var(--border-md)";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <p className="text-[13px] font-medium leading-snug" style={{
                  color: "var(--text-primary)",
                  fontFamily: "var(--font-body)",
                }}>{p.text}</p>
                <p className="text-[11px] mt-1.5 font-medium" style={{ color: "var(--text-muted)" }}>
                  {p.sub || "Ask Orbit AI"}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AgentChatPanel({
  title = "Orbit AI",
  subtitle = "",
  placeholder = "Message Orbit AI…",
  className = "",
  showSidebar = true,
  quickPrompts = [],
  capabilities = [],
  limitations = [],
  greeting = "Good morning",
  role = "manager",
}) {
  const {
    messages, isLoading, isStreaming, error, pendingAction,
    sendMessage, resetSession, loadSession,
  } = useAgent();

  const [input, setInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const isBusy = isLoading || isStreaming;

  const hasConversation = messages.filter(m => m.role === "user").length > 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSend = () => {
    const text = input.trim();
    if (!text || isBusy || pendingAction) return;
    setInput("");
    sendMessage(text, true);
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handlePromptClick = (text) => {
    setInput("");
    sendMessage(text, true);
  };

  return (
    <div className={`flex h-full overflow-hidden rounded-xl ${className}`} style={{
      background: "var(--bg-surface)",
      border: "1px solid var(--border)",
      boxShadow: "var(--shadow-lg)",
    }}>

      {/* ── Sidebar ── */}
      {showSidebar && (
        <div
          className={`${sidebarOpen ? "w-[260px]" : "w-0"} shrink-0 overflow-hidden transition-all duration-300 ease-out`}
          style={{ borderRight: sidebarOpen ? "1px solid var(--border)" : "none", background: "var(--bg-surface-2)" }}
        >
          <ConversationHistory
            onSelect={(id) => { loadSession(id); setSidebarOpen(false); }}
            onNew={() => { resetSession(); setSidebarOpen(false); }}
          />
        </div>
      )}

      {/* ── Main ── */}
      <div className="flex flex-col flex-1 min-w-0">

        {/* Header */}
        <div className="flex items-center justify-between px-4 h-[52px] shrink-0" style={{
          borderBottom: "1px solid var(--border)",
        }}>
          <div className="flex items-center gap-2">
            {showSidebar && (
              <button
                onClick={() => setSidebarOpen(v => !v)}
                className="p-1.5 rounded-lg transition-colors"
                style={{ color: "var(--text-muted)" }}
                onMouseEnter={e => e.currentTarget.style.background = "var(--bg-surface-2)"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeft size={18} />}
              </button>
            )}
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold" style={{
                color: "var(--text-primary)",
                fontFamily: "var(--font-display)",
              }}>{title}</h2>
              {isBusy && (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full" style={{ background: "var(--accent-light)" }}>
                  <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
                  <span className="text-[10px] font-semibold" style={{ color: "var(--accent)" }}>Working</span>
                </div>
              )}
            </div>
          </div>

          <button
            onClick={resetSession}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors"
            style={{ color: "var(--text-muted)" }}
            onMouseEnter={e => e.currentTarget.style.background = "var(--bg-surface-2)"}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
          >
            <Plus size={14} />
            New chat
          </button>
        </div>

        {/* Messages / Empty state */}
        <div className="flex-1 overflow-y-auto flex flex-col">

          {!hasConversation ? (
            <EmptyState
              greeting={greeting}
              quickPrompts={quickPrompts}
              onPromptClick={handlePromptClick}
            />
          ) : (
            <div className="flex-1">
              {messages.map((msg) => <MessageRow key={msg.id} msg={msg} />)}

              {isLoading && !isStreaming && (
                <div className="animate-fade-in">
                  <div className="max-w-[720px] mx-auto px-4">
                    <div className="flex gap-4 py-5">
                      <div className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center" style={{ background: "var(--accent)" }}>
                        <Sparkles size={14} className="text-white" />
                      </div>
                      <div className="pt-1">
                        <p className="text-[12px] font-semibold mb-2" style={{ color: "var(--accent)", fontFamily: "var(--font-display)" }}>Orbit AI</p>
                        <TypingIndicator />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="max-w-[720px] mx-auto px-4 py-3 animate-fade-in">
                  <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl" style={{ background: "var(--red-light)" }}>
                    <AlertCircle size={14} className="mt-0.5 shrink-0" style={{ color: "var(--red)" }} />
                    <p className="text-[13px]" style={{ color: "var(--red)" }}>{error}</p>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Input area */}
        <div className="px-4 pb-4 pt-2 shrink-0">
          <div className="max-w-[720px] mx-auto">
            <div
              className="flex items-end gap-2 rounded-2xl px-4 py-3 transition-all duration-150"
              style={{
                background: "var(--bg-surface-2)",
                border: "1px solid var(--border-md)",
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = "var(--accent)";
                e.currentTarget.style.boxShadow = "0 0 0 3px rgba(37,99,235,0.08)";
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  e.currentTarget.style.borderColor = "var(--border-md)";
                  e.currentTarget.style.boxShadow = "none";
                }
              }}
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKey}
                disabled={isBusy || !!pendingAction}
                placeholder={pendingAction ? "Confirm or cancel the pending action…" : placeholder}
                rows={1}
                className="flex-1 resize-none bg-transparent text-[14px] leading-relaxed outline-none min-h-[28px] max-h-[140px] overflow-y-auto disabled:opacity-40"
                style={{
                  color: "var(--text-primary)",
                  fontFamily: "var(--font-body)",
                }}
              />
              <button
                onClick={handleSend}
                disabled={isBusy || !input.trim() || !!pendingAction}
                className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center transition-all duration-150 active:scale-90"
                style={{
                  background: (isBusy || !input.trim() || !!pendingAction) ? "var(--bg-surface-3)" : "var(--accent)",
                  cursor: (isBusy || !input.trim() || !!pendingAction) ? "default" : "pointer",
                }}
              >
                {isBusy
                  ? <div className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "var(--text-muted)", borderTopColor: "transparent" }} />
                  : <ArrowUp size={16} style={{ color: (isBusy || !input.trim() || !!pendingAction) ? "var(--text-muted)" : "white" }} />}
              </button>
            </div>
            <p className="text-[11px] text-center mt-2.5" style={{ color: "var(--text-muted)" }}>
              Orbit AI can make mistakes. Responses are based on your organization's data.
            </p>
          </div>
        </div>
      </div>

      <ConfirmationDialog />

      <style>{`
        @keyframes agent-dot {
          0%, 80%, 100% { opacity: 0.25; transform: scale(0.85); }
          40% { opacity: 1; transform: scale(1.1); }
        }
      `}</style>
    </div>
  );
}
