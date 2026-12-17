import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";

// Layout shell
import Layout from "./components/shared/Layout";

// Auth pages
import LoginPage           from "./pages/auth/LoginPage";
import AdminLoginPage      from "./pages/auth/AdminLoginPage";
import ProfilePage         from "./pages/auth/ProfilePage";
import ForgotPasswordPage  from "./pages/auth/ForgotPasswordPage";
import ChangePasswordPage  from "./pages/auth/ChangePasswordPage";

// Interview pages
import InterviewSetup   from "./pages/interview/InterviewSetup";
import InterviewSession from "./pages/interview/InterviewSession";
import InterviewReport  from "./pages/interview/InterviewReport";

// Resume pages
import Home            from "./pages/resume/Home";
import Upload          from "./pages/resume/Upload";
import Dashboard       from "./pages/resume/Dashboard";
import Recommendations from "./pages/resume/Recommendations";
import Simulation      from "./pages/resume/Simulation";

// Main dashboard
import CandidateDashboard from "./pages/candidate/CandidateDashboard";

// Admin pages
import AdminDashboard     from "./pages/admin/AdminDashboard";
import UserManagement     from "./pages/admin/UserManagement";
import ManagerExamCreator from "./pages/admin/ManagerExamCreator";
import AdminUserProfile   from "./pages/admin/AdminUserProfile";
import AdminSkillSearch   from "./pages/admin/AdminSkillSearch";
import AdminAssignedExams from "./pages/admin/AdminAssignedExams";
import JDBenchmarks       from "./pages/admin/JDBenchmarks";
import ProjectReadiness   from "./pages/admin/ProjectReadiness";
import ManagerDashboard        from "./pages/admin/ManagerDashboard";
import ManagerTeamView         from "./pages/admin/ManagerTeamView";
import ManagerEmployeeProfile  from "./pages/admin/ManagerEmployeeProfile";
import ManagerSkillSearch      from "./pages/admin/ManagerSkillSearch";
import DepartmentManagement    from "./pages/admin/DepartmentManagement";
import AdminAcademySessions    from "./pages/admin/AdminAcademySessions";
import AdminSessionAttendance  from "./pages/admin/AdminSessionAttendance";
import AdminAttendanceDirectory from "./pages/admin/AdminAttendanceDirectory";
import AdminCertifications     from "./pages/admin/AdminCertifications";

// Agent AI Assistant
import AdminAssistant   from "./components/agent/AdminAssistant";
import ManagerAssistant from "./components/agent/ManagerAssistant";

// Candidate exam hub + progress
import ExamHub           from "./pages/candidate/ExamHub";
import JDBenchmarkCompare from "./pages/candidate/JDBenchmarkCompare";
import CandidateProjectReadiness from "./pages/candidate/ProjectReadiness";
import ProgressDashboard    from "./pages/candidate/ProgressDashboard";
import CertificationsPage  from "./pages/candidate/CertificationsPage";
import EmployeeSessions  from "./pages/candidate/EmployeeSessions";
import SessionHostPage   from "./pages/candidate/SessionHostPage";

// Providers
import { AuthProvider, useAuth } from "./context/AuthContext";
import { InterviewProvider }     from "./context/InterviewContext";
import { ResultProvider }        from "./context/ResultContext";
import { ThemeProvider }         from "./context/ThemeContext";

/* ── Loading spinner shared by all guards ── */
const Spinner = () => (
  <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-base)" }}>
    <div className="pf-spinner" />
  </div>
);

/* ── Candidate-only route: blocks admin and manager ── */
const CandidateRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.must_change_password) return <Navigate to="/change-password" replace />;
  if (user?.role === "admin") return <Navigate to="/admin" replace />;
  if (user?.role === "manager") return <Navigate to="/admin/manager" replace />;
  return children;
};

/* ── Admin-only route: must be logged in AND role=admin ── */
const AdminRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  if (user?.must_change_password) return <Navigate to="/change-password" replace />;
  if (user?.role !== "admin") return <Navigate to="/dashboard" replace />;
  return children;
};

/* ── Manager route: accessible to admin OR manager ── */
const ManagerRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  if (user?.must_change_password) return <Navigate to="/change-password" replace />;
  if (user?.role !== "admin" && user?.role !== "manager") return <Navigate to="/dashboard" replace />;
  return children;
};

/* ── Public route: redirect away if already authenticated ── */
const PublicRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (isAuthenticated) {
    if (user?.must_change_password) return <Navigate to="/change-password" replace />;
    if (user?.role === "admin") return <Navigate to="/admin" replace />;
    if (user?.role === "manager") return <Navigate to="/admin/manager" replace />;
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

/* ── Authenticated route for change-password (allowed even when must_change) ── */
const AuthOnlyRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
};

function AppContent() {
  return (
    <ThemeProvider>
      <InterviewProvider>
        <ResultProvider>
          <BrowserRouter>
            <Routes>
              {/* ── Admin routes (AdminLayout is internal to each page) ── */}
              <Route path="/admin/login"             element={<PublicRoute><AdminLoginPage /></PublicRoute>} />
              <Route path="/change-password"         element={<AuthOnlyRoute><ChangePasswordPage /></AuthOnlyRoute>} />
              <Route path="/admin"                   element={<AdminRoute><AdminDashboard /></AdminRoute>} />
              <Route path="/admin/users"             element={<AdminRoute><UserManagement /></AdminRoute>} />
              <Route path="/admin/users/:userId"     element={<AdminRoute><AdminUserProfile /></AdminRoute>} />
              <Route path="/admin/exams"             element={<AdminRoute><ManagerExamCreator /></AdminRoute>} />
              <Route path="/admin/skills"            element={<AdminRoute><AdminSkillSearch /></AdminRoute>} />
              <Route path="/admin/assignments"       element={<AdminRoute><AdminAssignedExams /></AdminRoute>} />
              <Route path="/admin/jd-benchmarks"    element={<AdminRoute><JDBenchmarks /></AdminRoute>} />
              <Route path="/admin/project-readiness" element={<AdminRoute><ProjectReadiness /></AdminRoute>} />
              <Route path="/admin/manager"                      element={<ManagerRoute><ManagerDashboard /></ManagerRoute>} />
              <Route path="/admin/manager/team"             element={<ManagerRoute><ManagerTeamView /></ManagerRoute>} />
              <Route path="/admin/manager/team/:userId"     element={<ManagerRoute><ManagerEmployeeProfile /></ManagerRoute>} />
              <Route path="/admin/manager/skills"           element={<ManagerRoute><ManagerSkillSearch /></ManagerRoute>} />
              <Route path="/admin/manager/assistant"        element={<ManagerRoute><ManagerAssistant /></ManagerRoute>} />
              <Route path="/admin/departments"      element={<AdminRoute><DepartmentManagement /></AdminRoute>} />
              <Route path="/admin/academy"          element={<AdminRoute><AdminAcademySessions /></AdminRoute>} />
              <Route path="/admin/academy/attendance"   element={<AdminRoute><AdminSessionAttendance /></AdminRoute>} />
              <Route path="/admin/academy/directory"    element={<AdminRoute><AdminAttendanceDirectory /></AdminRoute>} />
              <Route path="/admin/certifications"   element={<AdminRoute><AdminCertifications /></AdminRoute>} />
              <Route path="/admin/assistant"        element={<AdminRoute><AdminAssistant /></AdminRoute>} />

              {/* ── All other routes use the candidate Layout shell ── */}
              <Route path="*" element={
                <Layout>
                  <Routes>
                    {/* Public auth */}
                    <Route path="/login"  element={<PublicRoute><LoginPage /></PublicRoute>} />
                    <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />

                    {/* Landing — requires login */}
                    <Route path="/" element={<CandidateRoute><Home /></CandidateRoute>} />

                    {/* Candidate-only routes */}
                    <Route path="/profile"   element={<CandidateRoute><ProfilePage /></CandidateRoute>} />
                    <Route path="/dashboard" element={<CandidateRoute><CandidateDashboard /></CandidateRoute>} />

                    {/* Resume */}
                    <Route path="/resume"                 element={<Navigate to="/" />} />
                    <Route path="/resume/upload"          element={<CandidateRoute><Upload /></CandidateRoute>} />
                    <Route path="/resume/dashboard"       element={<CandidateRoute><Dashboard /></CandidateRoute>} />
                    <Route path="/resume/recommendations" element={<CandidateRoute><Recommendations /></CandidateRoute>} />
                    <Route path="/resume/simulation"      element={<CandidateRoute><Simulation /></CandidateRoute>} />

                    {/* Interview */}
                    <Route path="/interview"         element={<CandidateRoute><InterviewSetup /></CandidateRoute>} />
                    <Route path="/interview/session" element={<CandidateRoute><InterviewSession /></CandidateRoute>} />
                    <Route path="/interview/report"  element={<CandidateRoute><InterviewReport /></CandidateRoute>} />

                    {/* Admin-assigned exams hub */}
                    <Route path="/exams"    element={<CandidateRoute><ExamHub /></CandidateRoute>} />

                    {/* Learning progress hub */}
                    <Route path="/progress" element={<CandidateRoute><ProgressDashboard /></CandidateRoute>} />

                    {/* Certifications */}
                    <Route path="/certifications" element={<CandidateRoute><CertificationsPage /></CandidateRoute>} />

                    {/* Role Benchmark comparison */}
                    <Route path="/jd-compare" element={<CandidateRoute><JDBenchmarkCompare /></CandidateRoute>} />

                    {/* Project Readiness */}
                    <Route path="/project-readiness" element={<CandidateRoute><CandidateProjectReadiness /></CandidateRoute>} />

                    {/* Academy sessions & attendance */}
                    <Route path="/sessions" element={<CandidateRoute><EmployeeSessions /></CandidateRoute>} />
                    <Route path="/sessions/:sessionId" element={<CandidateRoute><SessionHostPage /></CandidateRoute>} />

                    {/* Redirect removed /register to /login */}
                    <Route path="/register" element={<Navigate to="/login" replace />} />

                    {/* Fallback */}
                    <Route path="*" element={<Navigate to="/" />} />
                  </Routes>
                </Layout>
              } />
            </Routes>

            <Toaster position="top-right" richColors
              toastOptions={{ style: { fontFamily: "var(--font-body)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)" } }} />
          </BrowserRouter>
        </ResultProvider>
      </InterviewProvider>
    </ThemeProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
