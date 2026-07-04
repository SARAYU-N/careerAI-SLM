import React, { createContext, useState, useCallback, useEffect } from "react";

export const InterviewContext = createContext();

// Key we persist — only the session_id string, not the full session object
const LS_KEY = "pf_interview_session_id";

export const InterviewProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // On mount: expose any previously-stored session_id so InterviewSession
  // can attempt recovery. We do NOT auto-fetch here — that is the page's job.
  const [storedSessionId] = useState(() => {
    try { return localStorage.getItem(LS_KEY) || null; }
    catch { return null; }
  });

  const setSessionData = useCallback((data) => {
    setSession(data);
    setError(null);
    // Persist only the lightweight session_id
    if (data?.session_id) {
      try { localStorage.setItem(LS_KEY, data.session_id); } catch {}
    }
  }, []);

  const setErrorMessage = useCallback((message) => {
    setError(message);
  }, []);

  const setLoadingState = useCallback((state) => {
    setLoading(state);
  }, []);

  const clearSession = useCallback(() => {
    setSession(null);
    setError(null);
    try { localStorage.removeItem(LS_KEY); } catch {}
  }, []);

  const value = {
    session,
    setSessionData,
    loading,
    setLoadingState,
    error,
    setErrorMessage,
    clearSession,
    // Extra: let InterviewSession read this for refresh recovery
    storedSessionId,
  };

  return (
    <InterviewContext.Provider value={value}>
      {children}
    </InterviewContext.Provider>
  );
};

export const useInterview = () => {
  const context = React.useContext(InterviewContext);
  if (!context) {
    throw new Error("useInterview must be used within InterviewProvider");
  }
  return context;
};
