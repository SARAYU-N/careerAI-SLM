import { useAgent } from "../../context/AgentContext";
import { AlertTriangle, ShieldAlert, Info } from "lucide-react";

const RISK_CONFIG = {
  high: {
    color: "var(--red)",
    bg: "var(--red-light)",
    button: "var(--red)",
    icon: ShieldAlert,
  },
  medium: {
    color: "var(--amber)",
    bg: "var(--amber-light)",
    button: "var(--amber)",
    icon: AlertTriangle,
  },
  low: {
    color: "var(--accent)",
    bg: "var(--accent-light)",
    button: "var(--accent)",
    icon: Info,
  },
};

export default function ConfirmationDialog() {
  const { pendingAction, confirmAction, isLoading } = useAgent();

  if (!pendingAction) return null;

  const risk = pendingAction.risk_level || "medium";
  const config = RISK_CONFIG[risk] || RISK_CONFIG.medium;
  const Icon = config.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: "rgba(0,0,0,0.35)", backdropFilter: "blur(2px)" }}>
      <div className="w-full max-w-md mx-4 rounded-2xl overflow-hidden" style={{
        background: "var(--bg-surface)",
        border: "1px solid var(--border-md)",
        boxShadow: "var(--shadow-xl)",
      }}>
        {/* Header */}
        <div className="px-6 py-4 flex items-center gap-3" style={{
          borderBottom: "1px solid var(--border)",
          background: config.bg,
        }}>
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--border)",
          }}>
            <Icon size={18} style={{ color: config.color }} />
          </div>
          <div>
            <h2 className="text-[14px] font-semibold" style={{
              color: "var(--text-primary)",
              fontFamily: "var(--font-display)",
            }}>Confirm Action</h2>
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: config.color }}>
              {risk} risk
            </span>
          </div>
        </div>

        <div className="p-6">
          <div className="p-4 rounded-xl mb-5" style={{
            background: "var(--bg-surface-2)",
            border: "1px solid var(--border)",
          }}>
            <p className="text-[13px] font-medium leading-relaxed whitespace-pre-wrap" style={{
              color: "var(--text-primary)",
              fontFamily: "var(--font-body)",
            }}>
              {pendingAction.description}
            </p>
          </div>

          {pendingAction.arguments?.update_fields && (
            <div className="mb-5">
              <p className="text-[10px] font-bold uppercase tracking-wider mb-2.5" style={{ color: "var(--text-muted)" }}>Changes</p>
              <div className="space-y-1.5">
                {Object.entries(pendingAction.arguments.update_fields).map(([k, v]) => (
                  <div key={k} className="flex justify-between items-center text-[12px] px-3 py-2 rounded-lg" style={{
                    background: "var(--bg-surface-2)",
                    border: "1px solid var(--border)",
                  }}>
                    <span className="font-medium" style={{ color: "var(--text-muted)" }}>{k}</span>
                    <span className="font-semibold truncate max-w-[55%] text-right" style={{ color: "var(--text-primary)" }}>
                      {String(v)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={() => confirmAction(false)}
              disabled={isLoading}
              className="flex-1 py-2.5 rounded-xl text-[13px] font-semibold transition-colors disabled:opacity-40"
              style={{
                color: "var(--text-secondary)",
                border: "1px solid var(--border-md)",
              }}
            >
              Cancel
            </button>
            <button
              onClick={() => confirmAction(true)}
              disabled={isLoading}
              className="flex-1 py-2.5 rounded-xl text-[13px] font-semibold text-white transition-all disabled:opacity-40"
              style={{ background: config.button }}
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  Executing…
                </span>
              ) : "Confirm"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
