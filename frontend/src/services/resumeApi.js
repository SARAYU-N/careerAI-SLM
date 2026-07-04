import axios from "axios";

const API_BASE_URL = "/api";

/**
 * Resume API
 */
export const resumeApi = {
  // Analyze resume against role requirements
  analyzeResume: async (
    resumeFile,
    jobDescriptionFile = null,
    jobDescriptionText = null,
    jobTitle = null
  ) => {
    const formData = new FormData();
    formData.append("resume", resumeFile);

    if (jobDescriptionFile) {
      formData.append("job_description_file", jobDescriptionFile);
    }

    if (jobDescriptionText) {
      formData.append("job_description_text", jobDescriptionText);
    }

    if (jobTitle) {
      formData.append("jd_title", jobTitle);
    }

    try {
      const response = await axios.post(
        `${API_BASE_URL}/resume/analyze`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
          timeout: 300000,
        }
      );

      return response.data;
    } catch (error) {
      throw new Error(
        error.response?.data?.detail || "Failed to analyze resume"
      );
    }
  },

  // Upload resume
  uploadResume: async (resumeFile) => {
    const formData = new FormData();
    formData.append("file", resumeFile);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/resume/upload`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );

      return response.data;
    } catch (error) {
      throw new Error(
        error.response?.data?.detail || "Failed to upload resume"
      );
    }
  },

  // Get the latest uploaded resume
  getLatestResume: async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/resume/latest`);
      return response.data;
    } catch (error) {
      throw new Error(
        error.response?.data?.detail || "Failed to retrieve latest resume"
      );
    }
  },

  // Get the latest analysis result
  getLatestAnalysis: async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/analysis/latest`);
      return response.data;
    } catch (error) {
      throw new Error(
        error.response?.data?.detail || "Failed to retrieve latest analysis"
      );
    }
  },

  // Get the latest learning path
  getLatestLearningPath: async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/learning-path/latest`);
      return response.data;
    } catch (error) {
      throw new Error(
        error.response?.data?.detail || "Failed to retrieve latest learning path"
      );
    }
  },

  // Save/update learning path
  saveLearningPath: async (activePlan, completedSkills) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/learning-path`, {
        active_plan: activePlan,
        completed_skills: completedSkills,
      });
      return response.data;
    } catch (error) {
      throw new Error(
        error.response?.data?.detail || "Failed to save learning path"
      );
    }
  },

  // Get dashboard state
  getDashboardState: async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/dashboard/state`);
      return response.data;
    } catch (error) {
      throw new Error(
        error.response?.data?.detail || "Failed to retrieve dashboard state"
      );
    }
  },
};