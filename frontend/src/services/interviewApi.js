const API_BASE_URL = "/api";

function _authHeaders(extra = {}) {
  const token = localStorage.getItem("access_token");
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

async function _throwIfNotOk(response, fallback) {
  if (response.ok) return;
  let detail = fallback;
  try {
    const body = await response.json();
    if (body?.detail) detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
  } catch {}
  throw new Error(detail);
}

/**
 * Interview API
 */
export const interviewApi = {
  // Start role-based interview
  startRoleInterview: async (role, mode = "text", maxQuestions = 6, userId = null) => {
    const response = await fetch(`${API_BASE_URL}/interview/start/role`, {
      method: "POST",
      headers: _authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ role, mode, max_questions: maxQuestions, user_id: userId }),
    });

    await _throwIfNotOk(response, "Failed to start role interview");
    return response.json();
  },

  // Start resume-based interview
  startResumeInterview: async (
    resumeFile,
    resumeSummary = "",
    mode = "text",
    maxQuestions = 6,
    userId = null
  ) => {
    const formData = new FormData();
    formData.append("resume_file", resumeFile);
    formData.append("resume_summary", resumeSummary);
    formData.append("mode", mode);
    formData.append("max_questions", maxQuestions);
    if (userId) formData.append("user_id", userId);

    const response = await fetch(`${API_BASE_URL}/interview/start/resume`, {
      method: "POST",
      headers: _authHeaders(),
      body: formData,
    });

    await _throwIfNotOk(response, "Failed to start resume interview");
    return response.json();
  },

  // Submit answer
  submitAnswer: async (sessionId, answer) => {
    const response = await fetch(`${API_BASE_URL}/interview/answer`, {
      method: "POST",
      headers: _authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ session_id: sessionId, answer }),
    });

    await _throwIfNotOk(response, "Failed to submit answer");
    return response.json();
  },

  // End interview
  endInterview: async (sessionId) => {
    const response = await fetch(`${API_BASE_URL}/interview/end`, {
      method: "POST",
      headers: _authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ session_id: sessionId }),
    });

    await _throwIfNotOk(response, "Failed to end interview");
    return response.json();
  },

  // Get report
  getReport: async (sessionId) => {
    const response = await fetch(
      `${API_BASE_URL}/interview/report/${sessionId}`,
      { headers: _authHeaders() }
    );

    await _throwIfNotOk(response, "Failed to fetch report");
    return response.json();
  },
};
