import { AgentProvider } from "../../context/AgentContext";
import AgentChatPanel from "./AgentChatPanel";
import { useAuth } from "../../context/AuthContext";
import AdminLayout from "../admin/AdminLayout";

function getGreeting(name) {
  const hour = new Date().getHours();
  const first = name?.split(" ")[0] || "";
  if (hour < 12) return `Good morning${first ? ", " + first : ""}`;
  if (hour < 17) return `Good afternoon${first ? ", " + first : ""}`;
  return `Good evening${first ? ", " + first : ""}`;
}

const QUICK_PROMPTS = [
  { text: "Show my team's interview scores", sub: "View performance data" },
  { text: "Who has critical skill gaps?", sub: "Identify development needs" },
  { text: "Who is deployment-ready?", sub: "Check readiness status" },
  { text: "Generate a team summary report", sub: "Get an overview" },
];

function ManagerAssistantInner({ user }) {
  return (
    <div className="h-[calc(100vh-80px)] flex flex-col">
      <AgentChatPanel
        title="Orbit AI"
        greeting={getGreeting(user?.full_name)}
        placeholder="Message Orbit AI…"
        showSidebar={true}
        quickPrompts={QUICK_PROMPTS}
        role="manager"
      />
    </div>
  );
}

export default function ManagerAssistant() {
  const { user } = useAuth();

  return (
    <AdminLayout>
      <AgentProvider>
        <ManagerAssistantInner user={user} />
      </AgentProvider>
    </AdminLayout>
  );
}
