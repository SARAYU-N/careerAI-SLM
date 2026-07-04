import React, { createContext, useState, useEffect, useContext } from "react";
import { useAuth } from "./AuthContext";
import { resumeApi } from "../services/api";

const _CANDIDATE_ROLES = new Set(["candidate", "recruiter", "mentor"]);

export const ResultContext = createContext();

export const ResultProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  
  // Stale-While-Revalidate: Initialize state from localStorage immediately
  const [result, setResultState] = useState(() => {
    try {
      const cached = localStorage.getItem("resume_result");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Custom setResult that keeps state and localStorage cache in sync
  const setResult = (data) => {
    setResultState(data);
    if (data) {
      localStorage.setItem("resume_result", JSON.stringify(data));
    } else {
      localStorage.removeItem("resume_result");
    }
  };

  const clearResult = () => {
    setResult(null);
    setError(null);
  };

  // Revalidate from backend once authenticated
  useEffect(() => {
    const fetchLatest = async () => {
      if (!isAuthenticated) {
        setResultState(null);
        return;
      }

      // Admin/manager never do resume analysis — skip to avoid 404 noise
      if (!_CANDIDATE_ROLES.has(user?.role)) {
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const latestAnalysis = await resumeApi.getLatestAnalysis();
        setResult(latestAnalysis);
      } catch (err) {
        if (err.message.includes("404") || err.message.toLowerCase().includes("not found")) {
          setResult(null);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchLatest();
  }, [isAuthenticated, user?.role]);

  const value = {
    result,
    setResult,
    loading,
    setLoading,
    error,
    setError,
    clearResult,
  };

  return (
    <ResultContext.Provider value={value}>
      {children}
    </ResultContext.Provider>
  );
};

export const useResult = () => {
  const context = useContext(ResultContext);
  if (!context) {
    throw new Error("useResult must be used within ResultProvider");
  }
  return context;
};
