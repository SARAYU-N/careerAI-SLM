import axios from "axios";

const BASE = "/api/agent";

export const agentApi = {
  chat: (message, sessionId = null) =>
    axios.post(`${BASE}/chat`, { message, session_id: sessionId }),

  confirmAction: (sessionId, confirmed, reason = null) =>
    axios.post(`${BASE}/confirm-action`, {
      session_id: sessionId,
      confirmed,
      reason,
    }),

  voice: (text, sessionId = null) =>
    axios.post(`${BASE}/voice`, { text, session_id: sessionId }),

  listSessions: (limit = 10) =>
    axios.get(`${BASE}/sessions`, { params: { limit } }),

  getSession: (sessionId) =>
    axios.get(`${BASE}/session/${sessionId}`),

  deleteSession: (sessionId) =>
    axios.delete(`${BASE}/session/${sessionId}`),

  indexRag: (sources = ["interview_questions", "eval_reports", "policies"]) =>
    axios.post(`${BASE}/rag/index`, { sources }),

  health: () =>
    axios.get(`${BASE}/health`),

  /**
   * SSE streaming chat — returns an EventSource-like async iterator via fetch.
   * onToken(str), onToolResult(obj), onPendingAction(obj), onDone(obj), onError(str)
   */
  streamChat: async (message, sessionId, { onToken, onToolResult, onPendingAction, onDone, onError } = {}) => {
    const token = localStorage.getItem("access_token");
    const response = await fetch(`/api/agent/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ message, session_id: sessionId }),
    });

    if (!response.ok) {
      onError?.(`HTTP ${response.status}`);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop(); // keep incomplete line

      let eventType = "";
      for (const line of lines) {
        if (line.startsWith("event: ")) {
          eventType = line.slice(7).trim();
        } else if (line.startsWith("data: ")) {
          const raw = line.slice(6).trim();
          try {
            const data = JSON.parse(raw);
            if (eventType === "token") onToken?.(data.content);
            else if (eventType === "tool_result") onToolResult?.(data);
            else if (eventType === "pending_action") onPendingAction?.(data);
            else if (eventType === "done") onDone?.(data);
            else if (eventType === "error") onError?.(data.error);
          } catch (_) {
            // non-JSON line, skip
          }
          eventType = "";
        }
      }
    }
  },
};
