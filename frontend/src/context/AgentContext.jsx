import { createContext, useCallback, useContext, useReducer, useRef } from "react";
import { agentApi } from "../services/agentApi";

const AgentContext = createContext(null);

const initialState = {
  sessionId: null,
  messages: [],          // { id, role, content, toolExecutions, timestamp }
  pendingAction: null,
  isLoading: false,
  isStreaming: false,
  error: null,
  sessions: [],
};

function reducer(state, action) {
  switch (action.type) {
    case "SET_LOADING":
      return { ...state, isLoading: action.payload, error: null };
    case "SET_STREAMING":
      return { ...state, isStreaming: action.payload };
    case "SET_ERROR":
      return { ...state, error: action.payload, isLoading: false, isStreaming: false };
    case "ADD_MESSAGE":
      return { ...state, messages: [...state.messages, action.payload] };
    case "APPEND_TOKEN": {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last?.role === "assistant" && last.streaming) {
        msgs[msgs.length - 1] = { ...last, content: last.content + action.payload };
      } else {
        msgs.push({ id: Date.now(), role: "assistant", content: action.payload, streaming: true, timestamp: new Date().toISOString() });
      }
      return { ...state, messages: msgs };
    }
    case "FINALIZE_STREAM": {
      const msgs = state.messages.map((m) =>
        m.streaming ? { ...m, streaming: false } : m
      );
      return { ...state, messages: msgs, isStreaming: false };
    }
    case "SET_PENDING_ACTION":
      return { ...state, pendingAction: action.payload, isLoading: false };
    case "CLEAR_PENDING_ACTION":
      return { ...state, pendingAction: null };
    case "SET_SESSION_ID":
      return { ...state, sessionId: action.payload };
    case "RESET_SESSION":
      return { ...initialState, sessions: state.sessions };
    case "SET_SESSIONS":
      return { ...state, sessions: action.payload };
    case "ADD_TOOL_EXECUTION": {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last?.role === "assistant") {
        const tools = [...(last.toolExecutions || []), action.payload];
        msgs[msgs.length - 1] = { ...last, toolExecutions: tools };
      }
      return { ...state, messages: msgs };
    }
    default:
      return state;
  }
}

let _msgId = 0;
const nextId = () => ++_msgId;

export function AgentProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const abortRef = useRef(null);

  const sendMessage = useCallback(async (text, useStreaming = true) => {
    if (!text.trim() || state.isLoading || state.isStreaming) return;

    dispatch({
      type: "ADD_MESSAGE",
      payload: { id: nextId(), role: "user", content: text, timestamp: new Date().toISOString() },
    });

    if (useStreaming) {
      dispatch({ type: "SET_STREAMING", payload: true });
      let streamSessionId = state.sessionId;

      await agentApi.streamChat(text, state.sessionId, {
        onToken: (token) => dispatch({ type: "APPEND_TOKEN", payload: token }),
        onToolResult: (data) => dispatch({ type: "ADD_TOOL_EXECUTION", payload: data }),
        onPendingAction: (data) => {
          dispatch({ type: "FINALIZE_STREAM" });
          dispatch({ type: "SET_PENDING_ACTION", payload: data });
        },
        onDone: (data) => {
          if (data.session_id) {
            streamSessionId = data.session_id;
            dispatch({ type: "SET_SESSION_ID", payload: data.session_id });
          }
          dispatch({ type: "FINALIZE_STREAM" });
        },
        onError: (err) => dispatch({ type: "SET_ERROR", payload: err }),
      });
    } else {
      dispatch({ type: "SET_LOADING", payload: true });
      try {
        const { data } = await agentApi.chat(text, state.sessionId);
        if (data.session_id) dispatch({ type: "SET_SESSION_ID", payload: data.session_id });

        if (data.requires_confirmation) {
          dispatch({ type: "SET_PENDING_ACTION", payload: data.pending_action });
          dispatch({
            type: "ADD_MESSAGE",
            payload: {
              id: nextId(),
              role: "assistant",
              content: data.response,
              requiresConfirmation: true,
              pendingAction: data.pending_action,
              toolExecutions: data.tool_executions || [],
              timestamp: new Date().toISOString(),
            },
          });
        } else {
          dispatch({
            type: "ADD_MESSAGE",
            payload: {
              id: nextId(),
              role: "assistant",
              content: data.response,
              toolExecutions: data.tool_executions || [],
              timestamp: new Date().toISOString(),
            },
          });
        }
      } catch (err) {
        dispatch({ type: "SET_ERROR", payload: err.response?.data?.detail || err.message });
      } finally {
        dispatch({ type: "SET_LOADING", payload: false });
      }
    }
  }, [state.isLoading, state.isStreaming, state.sessionId]);

  const confirmAction = useCallback(async (confirmed, reason = null) => {
    if (!state.pendingAction || !state.sessionId) return;
    dispatch({ type: "SET_LOADING", payload: true });
    dispatch({ type: "CLEAR_PENDING_ACTION" });

    try {
      const { data } = await agentApi.confirmAction(state.sessionId, confirmed, reason);
      dispatch({
        type: "ADD_MESSAGE",
        payload: {
          id: nextId(),
          role: "assistant",
          content: data.response,
          isConfirmationResult: true,
          success: data.success,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      dispatch({ type: "SET_ERROR", payload: err.response?.data?.detail || err.message });
    } finally {
      dispatch({ type: "SET_LOADING", payload: false });
    }
  }, [state.pendingAction, state.sessionId]);

  const resetSession = useCallback(() => {
    dispatch({ type: "RESET_SESSION" });
  }, []);

  const injectMessage = useCallback((content, role = "assistant") => {
    dispatch({
      type: "ADD_MESSAGE",
      payload: { id: nextId(), role, content, timestamp: new Date().toISOString() },
    });
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const { data } = await agentApi.listSessions();
      dispatch({ type: "SET_SESSIONS", payload: data.sessions });
    } catch (_) {}
  }, []);

  const loadSession = useCallback(async (sessionId) => {
    try {
      const { data } = await agentApi.getSession(sessionId);
      dispatch({ type: "RESET_SESSION" });
      dispatch({ type: "SET_SESSION_ID", payload: sessionId });
      data.messages
        .filter((m) => m.role !== "system")
        .forEach((m) =>
          dispatch({
            type: "ADD_MESSAGE",
            payload: { id: nextId(), role: m.role, content: m.content, timestamp: m.timestamp },
          })
        );
    } catch (err) {
      dispatch({ type: "SET_ERROR", payload: "Failed to load session" });
    }
  }, []);

  return (
    <AgentContext.Provider
      value={{
        ...state,
        sendMessage,
        confirmAction,
        resetSession,
        loadSessions,
        loadSession,
        injectMessage,
      }}
    >
      {children}
    </AgentContext.Provider>
  );
}

export function useAgent() {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgent must be used within AgentProvider");
  return ctx;
}
