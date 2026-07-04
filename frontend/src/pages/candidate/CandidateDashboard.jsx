import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  FileText, Mic, ChevronRight, TrendingUp,
  Upload, Award, Zap, BookOpen, CheckCircle,
  ArrowUpRight, Target, Clock, AlertCircle, Sparkles, Brain,
  Building2, Users, X, Eye, ShieldCheck,
} from "lucide-react";
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, Tooltip,
} from "recharts";
import { useAuth } from "../../context/AuthContext";
import { resumeApi } from "../../services/api";
import { toast } from "sonner";
import ConfirmModal from "../../components/shared/ConfirmModal";
import SkillVennDiagram from "../../components/resume/SkillVennDiagram";

/* ── Helpers ── */
const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

const formatDate = (iso) => {
  if (!iso) return "";
  try { return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  catch { return ""; }
};

function ReadinessRing({ score, size = 88 }) {
  const pct    = Math.min(100, Math.max(0, Math.round(score || 0)));
  const R      = (size / 2) - 7;
  const CIRC   = 2 * Math.PI * R;
  const offset = CIRC * (1 - pct / 100);
  const arcColor = pct >= 75 ? "var(--green)" : pct >= 50 ? "var(--accent)" : pct > 0 ? "var(--red)" : "var(--border-md)";
  const uid = `rr-${size}`;
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <defs>
          <linearGradient id={uid} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={arcColor} stopOpacity="0.5" />
            <stop offset="100%" stopColor={arcColor} stopOpacity="1" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={R}
          fill="none" stroke="var(--border-md)" strokeWidth={4} />
        {pct > 0 && (
          <circle cx={size / 2} cy={size / 2} r={R}
            fill="none" stroke={`url(#${uid})`} strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 1.4s cubic-bezier(0.4,0,0.2,1)" }}
          />
        )}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontFamily: "var(--font-display)", fontSize: pct > 0 ? 20 : 14, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>
          {pct > 0 ? pct : "—"}
        </span>
        {pct > 0 && <span style={{ fontSize: 9, color: "var(--text-muted)", fontWeight: 500 }}>%</span>}
      </div>
    </div>
  );
}

/* ── Radar tooltip ── */
const RadarTip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div style={{ background: "var(--text-primary)", borderRadius: 8, padding: "7px 12px" }}>
      <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 10, marginBottom: 2 }}>{d.payload.subject}</p>
      <p style={{ color: "#fff", fontWeight: 700, fontSize: 13 }}>{d.value}%</p>
    </div>
  );
};

/* ── Radar data builder — uses ReadinessEngine components when available ── */
const buildRadar = (metrics, result, copilot) => {
  const comps = copilot?.readiness?.components ?? {};
  const resumeScore    = Math.min(100, Math.round(comps.resume_quality?.score ?? metrics.overall_readiness_score ?? 0));
  const interviewScore = Math.min(100, Math.round(comps.interview_performance?.score ?? (metrics.total_interviews || 0) * 12));
  const assessScore    = Math.min(100, Math.round(comps.exam_performance?.score ?? (metrics.total_assessments || 0) * 10));
  const learningScore  = Math.min(100, Math.round(comps.roadmap_completion?.score ?? metrics.learning_progress ?? 0));
  let skillCoverage = Math.min(100, Math.round(comps.skill_match?.score ?? 0));
  if (!skillCoverage && result) {
    const m = result.matched_skills?.length || 0;
    const t = m + (result.missing_skills?.length || 0);
    skillCoverage = t > 0 ? Math.round((m / t) * 100) : 0;
  }
  return [
    { subject: "Resume",      A: resumeScore },
    { subject: "Skills",      A: skillCoverage },
    { subject: "Interviews",  A: interviewScore },
    { subject: "Assessments", A: assessScore },
    { subject: "Learning",    A: learningScore },
  ];
};

/* ── Quick actions ── */
const QUICK_ACTIONS = [
  { icon: Upload,   label: "Analyze Resume",  path: "/resume/upload",         color: "var(--color-primary)", bg: "var(--color-primary-faint)", desc: "Skill gap analysis" },
  { icon: Mic,      label: "Start Interview", path: "/interview",              color: "var(--green)",          bg: "var(--color-green-bg)",     desc: "AI voice practice" },
  { icon: BookOpen, label: "View Roadmap",    path: "/resume/recommendations", color: "var(--accent)",          bg: "var(--accent-light)",     desc: "Personalised learning" },
];

const SUGGESTED = [
  { icon: Mic,        title: "Practice a Mock Interview",  desc: "AI-tailored questions, voice or text.",         path: "/interview",               chip: "Interview",  chipColor: "pf-chip-green" },
  { icon: TrendingUp, title: "Review Skill Gaps",          desc: "See your personalised roadmap & next steps.",   path: "/resume/recommendations",  chip: "Roadmap",    chipColor: "pf-chip-blue" },
];

/* ════════════════════════════════════════════════ */
export default function CandidateDashboard() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [data,         setData]         = useState(null);
  const [copilot,      setCopilot]      = useState(null);
  const [learning,     setLearning]     = useState(null);
  const [paths,        setPaths]        = useState([]);
  const [roadmaps,     setRoadmaps]     = useState([]);
  const [consistency,  setConsistency]  = useState(null);
  const [orgInfo,      setOrgInfo]      = useState(null);
  const [newRoadmap,   setNewRoadmap]   = useState({ open: false, title: "", goal: "", milestones: "" });
  const [certs,        setCerts]        = useState([]);
  const [certRequests, setCertRequests] = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [uploading,    setUploading]    = useState(false);
  const [uploadDrag,   setUploadDrag]   = useState(false);
  const fileInputRef = React.useRef(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      try {
        const [dashRes, copilotRes, learnRes, pathsRes, roadmapsRes, consistencyRes, certsRes, certReqRes] = await Promise.allSettled([
          resumeApi.getDashboardState(),
          axios.get('/api/candidate/copilot'),
          axios.get('/api/candidate/learning/assignments'),
          axios.get('/api/candidate/learning/paths'),
          axios.get('/api/candidate/learning/roadmaps'),
          axios.get('/api/candidate/learning/consistency'),
          axios.get('/api/candidate/certificates'),
          axios.get('/api/candidate/certification-requests'),
        ]);
        if (dashRes.status === 'fulfilled')        setData(dashRes.value);
        if (copilotRes.status === 'fulfilled')     setCopilot(copilotRes.value.data);
        if (learnRes.status === 'fulfilled')       setLearning(learnRes.value.data?.data ?? null);
        if (pathsRes.status === 'fulfilled')       setPaths(pathsRes.value.data?.data ?? []);
        if (roadmapsRes.status === 'fulfilled')    setRoadmaps(roadmapsRes.value.data?.data ?? []);
        if (consistencyRes.status === 'fulfilled') setConsistency(consistencyRes.value.data?.data ?? null);
        if (certsRes.status === 'fulfilled')       setCerts(certsRes.value.data?.data ?? []);
        if (certReqRes.status === 'fulfilled')     setCertRequests(certReqRes.value.data?.data ?? []);
      } catch (err) {
        toast.error("Failed to refresh dashboard stats.");
      } finally {
        setLoading(false);
      }
      try {
        const orgRes = await axios.get('/api/candidate/org-info');
        setOrgInfo(orgRes.data?.data ?? null);
      } catch { /* non-critical */ }
    })();
  }, [isAuthenticated]);

  const handleResumeUpload = async (file) => {
    if (!file) return;
    const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowed.includes(file.type)) { toast.error('Only PDF and DOCX files are allowed'); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error('File too large. Max 10MB'); return; }
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      await axios.post('/api/candidate/resume/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Resume saved successfully!');
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const metrics = data?.metrics ?? {
    avg_resume_score: 0, total_resumes: 0, total_interviews: 0,
    total_assessments: 0, overall_readiness_score: 0, learning_progress: 0,
  };

  const resumeSkills  = data?.extracted_skills || [];
  const matchedSkills = data?.matching_skills  || [];
  const missingSkills = data?.missing_skills   || [];
  const jdSkills       = [...matchedSkills, ...missingSkills];
  const dashboardSkillStatus = data?.skill_status || {};
  const latestRoleTitle = data?.analysis_history?.[0]?.jobTitle;
  const latestRole = (latestRoleTitle && latestRoleTitle !== "Unknown Position") ? latestRoleTitle : null;

  const stats = [
    { label: "Resume Analyses", value: metrics.total_resumes,    icon: FileText, color: "var(--color-primary)", bg: "var(--color-primary-faint)" },
    { label: "Interviews Done", value: metrics.total_interviews,  icon: Mic,      color: "var(--green)",          bg: "var(--color-green-bg)" },
    { label: "Assessments",     value: metrics.total_assessments, icon: Brain,    color: "var(--purple)",         bg: "var(--color-purple-bg)" },
    { label: "Resume Score", value: metrics.overall_readiness_score > 0 ? `${metrics.overall_readiness_score}%` : "—", icon: Award, color: "var(--accent)", bg: "var(--accent-light)" },
  ];

  const activity = useMemo(() => {
    if (!data) return [{ icon: Zap, label: "Welcome!", detail: "Start by analyzing your resume.", color: "var(--accent)", bg: "var(--accent-light)", time: "Now" }];
    const items = [];
    data.analysis_history?.forEach(a => items.push({ icon: FileText, label: "Resume analyzed", detail: `Score: ${a.score}% — ${a.jobTitle}`, color: "var(--color-primary)", bg: "var(--color-primary-faint)", date: new Date(a.date), time: formatDate(a.date) }));
    data.interview_history?.filter(i => i.status === "completed").forEach(i => items.push({ icon: Mic, label: "Interview completed", detail: `${i.role} · ${i.overallScore}%`, color: "var(--green)", bg: "var(--color-green-bg)", date: new Date(i.date), time: formatDate(i.date) }));
    data.assessment_history?.forEach(s => items.push({ icon: Brain, label: "Assessment done", detail: `${s.topic} · ${s.score}/${s.total}`, color: "var(--purple)", bg: "var(--color-purple-bg)", date: new Date(s.date), time: formatDate(s.date) }));
    items.sort((a, b) => b.date - a.date);
    if (!items.length) items.push({ icon: Zap, label: "Welcome!", detail: "Start by analyzing your resume.", color: "var(--accent)", bg: "var(--accent-light)", time: "Now" });
    return items.slice(0, 5);
  }, [data]);

  const radarData = useMemo(() => {
    const result = data?.analysis_history?.[0]
      ? { matched_skills: Array(data.analysis_history[0].matched_skills_count || 0), missing_skills: Array(data.analysis_history[0].missing_skills_count || 0) }
      : null;
    return buildRadar(metrics, result, copilot);
  }, [data, metrics, copilot]);

  const completedSkills   = data?.completed_skills || [];
  const learningPct       = metrics.learning_progress;
  const orgOverdueCount   = paths.filter(p => {
    const dl = p.deadline ? new Date(p.deadline) : null;
    return dl && dl < new Date() && p.status !== 'completed';
  }).length;

  if (loading) return (
    <div style={{ maxWidth: 1140, margin: "0 auto" }}>
      {/* Banner skeleton */}
      <div className="pf-skeleton" style={{ height: 120, borderRadius: "var(--radius-lg)", marginBottom: 24 }} />
      {/* Stat cards skeleton */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 24 }}>
        {[0,1,2,3].map(i => <div key={i} className="pf-skeleton" style={{ height: 100, borderRadius: "var(--radius-lg)" }} />)}
      </div>
      {/* Resume bar skeleton */}
      <div className="pf-skeleton" style={{ height: 64, borderRadius: "var(--radius-md)", marginBottom: 16 }} />
      {/* Middle row skeleton */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 16, marginBottom: 24 }}>
        <div className="pf-skeleton" style={{ height: 260, borderRadius: "var(--radius-lg)" }} />
        <div className="pf-skeleton" style={{ height: 260, borderRadius: "var(--radius-lg)" }} />
      </div>
      {/* Bottom row skeleton */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div className="pf-skeleton" style={{ height: 300, borderRadius: "var(--radius-lg)" }} />
        <div className="pf-skeleton" style={{ height: 300, borderRadius: "var(--radius-lg)" }} />
      </div>
    </div>
  );

  return (
    <div style={{ maxWidth: 1140, margin: "0 auto" }}>

      {/* ── Welcome Banner ── */}
      <div className="pf-fade-up pf-card" style={{
        padding: "24px 28px", marginBottom: 24,
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24,
      }}>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 3, fontWeight: 500 }}>
            {getGreeting()}
          </p>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, color: "var(--text-primary)", marginBottom: 5, letterSpacing: "-0.03em" }}>
            {user?.full_name ? `Welcome back, ${user.full_name.split(" ")[0]}` : "Welcome to Talent Orbit"}
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", maxWidth: 400, lineHeight: 1.5, letterSpacing: "-0.006em", marginBottom: (orgInfo?.department_name || orgInfo?.manager_name) ? 12 : 0 }}>
            Your career intelligence hub. Analyze resumes, practice interviews, and close skill gaps.
          </p>
          {(orgInfo?.department_name || orgInfo?.manager_name) && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {orgInfo.department_name && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 500, color: "var(--text-secondary)", background: "var(--bg-surface-2)", padding: "3px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border)" }}>
                  <Building2 size={10} /> {orgInfo.department_name}
                </span>
              )}
              {orgInfo.manager_name && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 500, color: "var(--text-secondary)", background: "var(--bg-surface-2)", padding: "3px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border)" }}>
                  <Users size={10} /> {orgInfo.manager_name}
                </span>
              )}
            </div>
          )}
        </div>

        {(() => {
          const composite   = copilot?.readiness?.composite_score ?? null;
          const level       = copilot?.readiness?.readiness_level ?? null;
          const components  = copilot?.readiness?.components ?? {};
          const signalCount = Object.keys(components).length;
          const pct         = Math.round(composite ?? 0);
          const levelColor  = pct >= 75 ? "var(--green)" : pct >= 50 ? "var(--accent)" : pct > 0 ? "var(--red)" : "var(--text-muted)";
          return (
            <div style={{ flexShrink: 0 }}>
              <div style={{
                background: "var(--bg-surface-2)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)",
                padding: "16px 20px",
                display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                minWidth: 115,
              }}>
                <ReadinessRing score={composite ?? 0} size={84} />
                <div style={{ textAlign: "center" }}>
                  <p style={{ fontSize: 11, color: levelColor, fontWeight: 600, marginBottom: 1 }}>
                    {level ?? "Not Computed"}
                  </p>
                  <p style={{ fontSize: 10, color: "var(--text-muted)" }}>
                    {signalCount > 0
                      ? `${signalCount} signals tracked`
                      : "Do more to unlock"}
                  </p>
                </div>
              </div>
            </div>
          );
        })()}

        <button className="pf-btn-primary" onClick={() => navigate("/resume/upload")} style={{ flexShrink: 0 }}>
          <Upload size={14} /> Analyze Resume
        </button>
      </div>

      {/* ── Verify Your Skills Prompt ── */}
      {(data?.unverified_skill_count ?? 0) > 0 && (
        <div className="pf-fade-up" style={{
          display: "flex", alignItems: "center", gap: 14,
          background: "var(--accent-light)", border: "1px solid var(--accent)",
          borderRadius: "var(--radius-lg)", padding: "14px 20px", marginBottom: 20,
        }}>
          <ShieldCheck size={20} style={{ color: "var(--accent)", flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
              You have {data.unverified_skill_count} unverified skill{data.unverified_skill_count > 1 ? "s" : ""} on your profile
            </p>
            <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              Take a short exam to verify them — verified skills carry more weight in staffing and matching.
            </p>
          </div>
          <button className="pf-btn-primary" onClick={() => navigate("/exams")} style={{ flexShrink: 0 }}>
            Verify Skills
          </button>
        </div>
      )}

      {/* ── Stat Cards ── */}
      <div className="pf-fade-up pf-fade-up-delay-1" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 24 }}>
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="pf-stat-card" style={{ padding: "18px 20px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <div style={{ width: 38, height: 38, background: s.bg, borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Icon size={17} style={{ color: s.color }} />
                </div>
                <ArrowUpRight size={13} style={{ color: "var(--text-muted)" }} />
              </div>
              <div className="stat-value">{s.value}</div>
              <div className="stat-label">{s.label}</div>
            </div>
          );
        })}
      </div>

      {/* ── Resume Status Card ── */}
      {(() => {
        const lastAnalysis = data?.analysis_history?.[0];
        const hasResume    = metrics.total_resumes > 0;
        const lastScore    = lastAnalysis?.score ?? null;
        const lastDate     = lastAnalysis?.date ? formatDate(lastAnalysis.date) : null;
        const scoreC       = lastScore != null ? (lastScore >= 75 ? 'var(--green)' : lastScore >= 50 ? 'var(--amber)' : 'var(--red)') : 'var(--text-muted)';
        const scoreBg2     = lastScore != null ? (lastScore >= 75 ? 'var(--green-light)' : lastScore >= 50 ? 'var(--amber-light)' : 'var(--red-light)') : 'var(--bg-surface-2)';
        return (
          <div
            className="pf-fade-up pf-fade-up-delay-1"
            onDragOver={e => { e.preventDefault(); setUploadDrag(true); }}
            onDragLeave={() => setUploadDrag(false)}
            onDrop={e => { e.preventDefault(); setUploadDrag(false); handleResumeUpload(e.dataTransfer.files[0]); }}
            style={{
              display: 'flex', alignItems: 'center', gap: 16,
              background: uploadDrag ? 'var(--color-primary-faint)' : 'var(--bg-surface)',
              border: `1px ${uploadDrag ? 'dashed' : 'solid'} ${uploadDrag ? 'var(--color-primary)' : 'var(--border)'}`,
              borderRadius: 'var(--radius-md)', padding: '14px 20px', marginBottom: 16, flexWrap: 'wrap',
              transition: 'all 0.15s ease',
            }}
          >
            {/* hidden file input */}
            <input
              ref={fileInputRef} type="file" accept=".pdf,.docx" style={{ display: 'none' }}
              onChange={e => { handleResumeUpload(e.target.files?.[0]); e.target.value = ''; }}
            />
            <div style={{ width: 36, height: 36, borderRadius: 9, background: hasResume ? 'var(--green-light)' : 'var(--bg-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <FileText size={16} style={{ color: hasResume ? 'var(--green)' : 'var(--text-muted)' }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>
                {uploadDrag ? 'Drop to save resume…' : hasResume ? 'Resume on file' : 'No resume uploaded yet'}
              </p>
              <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {hasResume
                  ? `${metrics.total_resumes} analysis${metrics.total_resumes !== 1 ? 'es' : ''} completed${lastDate ? ` · Last: ${lastDate}` : ''} · Drag & drop to replace`
                  : 'Upload PDF or DOCX — drag & drop here or click the button →'}
              </p>
            </div>
            {lastScore != null && (
              <span style={{ fontSize: 13, fontWeight: 700, color: scoreC, background: scoreBg2, padding: '4px 12px', borderRadius: 99, flexShrink: 0 }}>
                {lastScore}% last score
              </span>
            )}
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', borderRadius: 8,
                  background: uploading ? 'var(--border-md)' : 'var(--bg-surface-2)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border)',
                  fontSize: 12, fontWeight: 600,
                  cursor: uploading ? 'not-allowed' : 'pointer',
                  fontFamily: 'var(--font-body)', transition: 'all 0.15s ease',
                }}
              >
                <Upload size={12} />
                {uploading ? 'Saving…' : 'Save File'}
              </button>
              <button onClick={() => navigate('/resume/upload')} style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 8,
                background: hasResume ? 'var(--bg-surface-2)' : 'var(--color-primary)',
                color: hasResume ? 'var(--text-secondary)' : '#fff',
                border: hasResume ? '1px solid var(--border)' : 'none',
                fontSize: 12, fontWeight: 600, cursor: 'pointer',
                fontFamily: 'var(--font-body)', transition: 'all 0.15s ease',
              }}>
                <CheckCircle size={12} />
                {hasResume ? 'Re-analyze' : 'Analyze Skills'}
              </button>
            </div>
          </div>
        );
      })()}

      {/* ── Middle row: Activity + Quick Actions ── */}
      <div className="pf-fade-up pf-fade-up-delay-2" style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 16, marginBottom: 24 }}>

        {/* Activity feed */}
        <div className="pf-card" style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
              Recent Activity
            </h3>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{activity.length} events</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {activity.map((item, i) => {
              const Icon = item.icon;
              return (
                <div key={i} style={{
                  display: "flex", alignItems: "flex-start", gap: 13,
                  padding: "12px 0",
                  borderBottom: i < activity.length - 1 ? "1px solid var(--border)" : "none",
                }}>
                  <div style={{ width: 36, height: 36, background: item.bg, borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>
                    <Icon size={15} style={{ color: item.color }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{item.label}</p>
                    <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.detail}</p>
                  </div>
                  <span style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap", paddingTop: 1 }}>{item.time}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="pf-card" style={{ padding: 24 }}>
          <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 15, fontWeight: 700, marginBottom: 16, color: "var(--text-primary)" }}>
            Quick Actions
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {QUICK_ACTIONS.map((a) => {
              const Icon = a.icon;
              return (
                <button key={a.path} onClick={() => navigate(a.path)} style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "10px 13px", background: a.bg, border: "none",
                  borderRadius: "var(--radius-md)", cursor: "pointer", width: "100%",
                  textAlign: "left", transition: "all 0.18s ease",
                }}
                  onMouseEnter={e => { e.currentTarget.style.opacity = "0.8"; }}
                  onMouseLeave={e => { e.currentTarget.style.opacity = "1"; }}
                >
                  <div style={{ width: 32, height: 32, background: "rgba(255,255,255,0.7)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Icon size={15} style={{ color: a.color }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{a.label}</p>
                    <p style={{ fontSize: 10, color: "var(--text-secondary)", marginTop: 1 }}>{a.desc}</p>
                  </div>
                  <ChevronRight size={13} style={{ color: "var(--text-muted)" }} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Bottom row: Radar + Suggested ── */}
      <div className="pf-fade-up pf-fade-up-delay-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

        {/* Skill Radar */}
        <div className="pf-card" style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
            <div>
              <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 3 }}>
                Skill Profile
              </h3>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {copilot?.readiness?.composite_score != null ? "Your readiness across multiple signals." : "Complete activities to see your career profile."}
              </p>
            </div>
            {copilot?.readiness?.composite_score != null && (
              <span className="pf-chip pf-chip-blue" style={{ fontSize: 11 }}>
                {Math.round(copilot.readiness.composite_score)}% composite
              </span>
            )}
          </div>

          {/* Learning progress bar */}
          {learningPct > 0 && (
            <div style={{ marginBottom: 14, padding: "10px 12px", background: "var(--bg-surface-2)", borderRadius: "var(--radius-sm)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>Learning progress</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--color-primary)" }}>{learningPct}%</span>
              </div>
              <div className="pf-progress-track">
                <div className="pf-progress-fill" style={{ width: `${learningPct}%`, background: "var(--color-primary)" }} />
              </div>
              {completedSkills.length > 0 && (
                <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 5 }}>
                  {completedSkills.length} skill{completedSkills.length !== 1 ? "s" : ""} completed
                </p>
              )}
            </div>
          )}

          <div style={{ height: 210 }}>
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                <PolarGrid stroke="var(--border-color)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-body)" }} />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="You" dataKey="A"
                  stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.15} strokeWidth={2.2} />
                <Tooltip content={<RadarTip />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Suggested Next Steps */}
        <div className="pf-card" style={{ padding: 24 }}>
          <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 15, fontWeight: 700, marginBottom: 18, color: "var(--text-primary)" }}>
            Suggested Next Steps
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {SUGGESTED.map((s, i) => {
              const Icon = s.icon;
              return (
                <Link key={i} to={s.path} style={{
                  display: "flex", alignItems: "flex-start", gap: 13,
                  padding: "14px 16px",
                  background: "var(--bg-surface-2)",
                  borderRadius: "var(--radius-md)",
                  textDecoration: "none",
                  border: "1px solid transparent",
                  transition: "all 0.2s ease",
                }}
                  onMouseEnter={e => { e.currentTarget.style.background = "var(--accent-light)"; e.currentTarget.style.borderColor = "var(--border-md)"; }}
                  onMouseLeave={e => { e.currentTarget.style.background = "var(--bg-surface-2)"; e.currentTarget.style.borderColor = "transparent"; }}
                >
                  <div style={{ width: 36, height: 36, background: "var(--bg-surface)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, border: "1px solid var(--border)", marginTop: 1 }}>
                    <Icon size={15} style={{ color: "var(--color-primary)" }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{s.title}</p>
                      <span className={`pf-chip ${s.chipColor}`} style={{ fontSize: 10 }}>{s.chip}</span>
                    </div>
                    <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>{s.desc}</p>
                  </div>
                  <ChevronRight size={13} style={{ color: "var(--text-muted)", marginTop: 3, flexShrink: 0 }} />
                </Link>
              );
            })}
          </div>

          {/* CTA footer */}
          <div style={{ marginTop: 18, padding: "12px 14px", background: "var(--bg-surface-2)", borderRadius: "var(--radius-md)", border: "1px solid var(--border)" }}>
            <p style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}>
              <b>Tip:</b> Completing all 3 activities boosts your readiness score by ~35 points.
            </p>
            <button onClick={() => navigate("/resume/upload")} style={{
              background: "var(--text-primary)", border: "none",
              borderRadius: "var(--radius-sm)", padding: "5px 12px", fontSize: 11, fontWeight: 500,
              color: "#fff", cursor: "pointer", fontFamily: "var(--font-body)",
              transition: "opacity 0.15s ease",
            }}
              onMouseEnter={e => e.currentTarget.style.opacity = "0.85"}
              onMouseLeave={e => e.currentTarget.style.opacity = "1"}>
              Start with Resume →
            </button>
          </div>
        </div>
      </div>

      {/* ── Skill Overlap ── */}
      {resumeSkills.length > 0 && (
        <div className="pf-fade-up pf-card" style={{ padding: 24, marginTop: 16 }}>
          <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 15, fontWeight: 700, marginBottom: 3, color: "var(--text-primary)" }}>
            Skill Overlap
          </h3>
          <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>
            {latestRole
              ? <>Matched skills, gaps, and nice-to-haves against your latest analysis for <b>{latestRole}</b>.</>
              : "Matched skills, gaps, and nice-to-haves against your latest resume analysis."}
          </p>
          <SkillVennDiagram
            resumeSkills={resumeSkills}
            jdSkills={jdSkills}
            matchedSkills={matchedSkills}
            skillStatus={dashboardSkillStatus}
            extraLabel="Nice-to-Have Skills"
            roleTitle={latestRole}
          />
        </div>
      )}

      {/* ── AI Career Copilot ── */}
      {copilot && (
        <div className="pf-fade-up pf-fade-up-delay-3" style={{ marginTop: 24 }}>
          <div className="pf-card" style={{ padding: 24 }}>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
              <div style={{ width: 34, height: 34, background: "linear-gradient(135deg, var(--purple), var(--accent))", borderRadius: "var(--radius-md)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Sparkles size={16} color="#fff" strokeWidth={2.2} />
              </div>
              <div>
                <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>
                  AI Career Copilot
                </h3>
                <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  Personalised insights from your learning data — updated every session.
                </p>
              </div>
              {copilot.readiness?.readiness_level && (
                <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, padding: "4px 12px", borderRadius: 99, background: copilot.readiness.composite_score >= 61 ? "var(--green-light)" : copilot.readiness.composite_score >= 41 ? "var(--accent-light)" : "var(--red-light)", color: copilot.readiness.composite_score >= 61 ? "var(--green)" : copilot.readiness.composite_score >= 41 ? "var(--accent)" : "var(--red)" }}>
                  {copilot.readiness.readiness_level}
                </span>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>

              {/* Readiness Breakdown */}
              <div>
                {/* Section header + trend badge */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Readiness Breakdown
                  </p>
                  {copilot.skill_evolution?.learning_velocity != null && (
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                      display: "flex", alignItems: "center", gap: 3,
                      background: copilot.skill_evolution.learning_velocity > 0 ? "var(--green-light)" : copilot.skill_evolution.learning_velocity < 0 ? "var(--red-light)" : "var(--bg-surface-2)",
                      color: copilot.skill_evolution.learning_velocity > 0 ? "var(--green)" : copilot.skill_evolution.learning_velocity < 0 ? "var(--red)" : "var(--text-muted)",
                    }}>
                      <TrendingUp size={9} />
                      {copilot.skill_evolution.learning_velocity > 0 ? "+" : ""}{copilot.skill_evolution.learning_velocity} pts
                    </span>
                  )}
                </div>

                {/* Composite score card */}
                {copilot.readiness?.composite_score != null && (
                  <div style={{
                    display: "flex", alignItems: "center", gap: 12, marginBottom: 12,
                    padding: "10px 12px", background: "var(--bg-surface-2)",
                    borderRadius: 10, border: "1px solid var(--border)",
                  }}>
                    <div style={{
                      fontFamily: "var(--font-display)", fontSize: 32, fontWeight: 700, lineHeight: 1,
                      color: copilot.readiness.composite_score >= 61 ? "var(--green)" : copilot.readiness.composite_score >= 41 ? "var(--accent)" : "var(--red)",
                    }}>
                      {Math.round(copilot.readiness.composite_score)}
                    </div>
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>
                        {copilot.readiness.readiness_level || "Score"}
                      </p>
                      <p style={{ fontSize: 10, color: "var(--text-muted)" }}>composite readiness</p>
                    </div>
                  </div>
                )}

                {/* Component progress bars */}
                {Object.values(copilot.readiness?.components || {}).length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {Object.values(copilot.readiness?.components || {}).map((c, i) => {
                      const sc = c.score || 0;
                      const barColor = sc >= 70 ? "var(--green)" : sc >= 50 ? "var(--accent)" : "var(--red)";
                      return (
                        <div key={i} style={{
                          padding: "7px 9px", borderRadius: 8,
                          border: "1px solid transparent",
                          transition: "background 0.15s ease, border-color 0.15s ease",
                        }}
                          onMouseEnter={e => { e.currentTarget.style.background = "var(--bg-surface-2)"; e.currentTarget.style.borderColor = "var(--border)"; }}
                          onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.borderColor = "transparent"; }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                            <span style={{ fontSize: 11, color: "var(--text-secondary)", fontWeight: 500 }}>{c.label}</span>
                            <span style={{ fontSize: 11, fontWeight: 700, color: barColor, fontFamily: "var(--font-display)" }}>{Math.round(sc)}%</span>
                          </div>
                          <div style={{ height: 5, background: "var(--bg-surface-3)", borderRadius: 99, overflow: "hidden" }}>
                            <div style={{
                              height: "100%", width: `${Math.min(100, sc)}%`,
                              background: barColor, borderRadius: 99,
                              transition: "width 1.1s cubic-bezier(0.4, 0, 0.2, 1)",
                            }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
                    Complete a resume analysis to unlock readiness insights.
                  </p>
                )}

                {/* Top strength + critical gap callout */}
                {(() => {
                  const comps = Object.values(copilot.readiness?.components || {});
                  if (comps.length < 2) return null;
                  const sorted = [...comps].sort((a, b) => (b.score || 0) - (a.score || 0));
                  const best = sorted[0];
                  const worst = sorted[sorted.length - 1];
                  return (
                    <div style={{ marginTop: 10, display: "flex", gap: 6 }}>
                      <div style={{ flex: 1, padding: "6px 9px", background: "var(--green-light)", borderRadius: 8 }}>
                        <p style={{ fontSize: 9, fontWeight: 700, color: "var(--green)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>Top Strength</p>
                        <p style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>{best?.label}</p>
                      </div>
                      <div style={{ flex: 1, padding: "6px 9px", background: "var(--red-light)", borderRadius: 8 }}>
                        <p style={{ fontSize: 9, fontWeight: 700, color: "var(--red)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>Critical Gap</p>
                        <p style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>{worst?.label}</p>
                      </div>
                    </div>
                  );
                })()}

                {/* Next improvement step */}
                {(copilot.recommendations || []).length > 0 && (() => {
                  const top = copilot.recommendations[0];
                  return (
                    <div style={{
                      marginTop: 8, padding: "8px 10px",
                      background: "var(--color-primary-faint)", borderRadius: 8,
                      border: "1px solid var(--border)",
                    }}>
                      <p style={{ fontSize: 9, fontWeight: 700, color: "var(--color-primary)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>Next Step</p>
                      <p style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>{top.title}</p>
                      <p style={{ fontSize: 10, color: "var(--color-primary)", fontWeight: 600 }}>→ {top.action}</p>
                    </div>
                  );
                })()}

                {/* Skill evolution mini-cards */}
                {copilot.skill_evolution && (
                  <div style={{ marginTop: 12, display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[
                      { label: "Discipline",   value: copilot.skill_evolution.discipline_score },
                      { label: "Engagement",   value: copilot.skill_evolution.engagement_score },
                      { label: "Adaptability", value: copilot.skill_evolution.adaptability_score },
                    ].map(m => m.value != null && (
                      <div key={m.label} style={{ flex: 1, minWidth: 70, padding: "8px 10px", background: "var(--bg-surface-2)", borderRadius: 9, border: "1px solid var(--border)", textAlign: "center" }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-display)" }}>{m.value}%</p>
                        <p style={{ fontSize: 9, color: "var(--text-muted)", marginTop: 1 }}>{m.label}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Skill Gaps & Emerging */}
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 10 }}>
                  Skill Intelligence
                </p>
                {(copilot.skill_evolution?.stagnant_skills || []).length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <p style={{ fontSize: 11, color: "var(--red)", fontWeight: 600, marginBottom: 6, display: "flex", alignItems: "center", gap: 4 }}>
                      <AlertCircle size={11} /> Persistent Gaps
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {(copilot.skill_evolution?.stagnant_skills || []).slice(0, 5).map(sk => (
                        <span key={sk} style={{ fontSize: 10, padding: "2px 8px", borderRadius: 99, background: "var(--red-light)", color: "var(--red)", fontWeight: 600 }}>{sk}</span>
                      ))}
                    </div>
                  </div>
                )}
                {(copilot.skill_evolution?.emerging_skills || []).length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <p style={{ fontSize: 11, color: "var(--green)", fontWeight: 600, marginBottom: 6, display: "flex", alignItems: "center", gap: 4 }}>
                      <TrendingUp size={11} /> Recently Gained
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {(copilot.skill_evolution?.emerging_skills || []).slice(0, 5).map(sk => (
                        <span key={sk} style={{ fontSize: 10, padding: "2px 8px", borderRadius: 99, background: "var(--green-light)", color: "var(--green)", fontWeight: 600 }}>{sk}</span>
                      ))}
                    </div>
                  </div>
                )}
                {copilot.skill_evolution?.learning_velocity != null && (
                  <div style={{ padding: "8px 12px", background: "var(--bg-surface-2)", borderRadius: 9, border: "1px solid var(--border)" }}>
                    <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 2 }}>Learning Velocity</p>
                    <p style={{ fontSize: 16, fontWeight: 700, color: copilot.skill_evolution.learning_velocity > 0 ? "var(--green)" : copilot.skill_evolution.learning_velocity < 0 ? "var(--red)" : "var(--text-primary)", fontFamily: "var(--font-display)" }}>
                      {copilot.skill_evolution.learning_velocity > 0 ? "+" : ""}{copilot.skill_evolution.learning_velocity} pts/analysis
                    </p>
                  </div>
                )}
                {(copilot.skill_evolution?.stagnant_skills || []).length === 0 && (copilot.skill_evolution?.emerging_skills || []).length === 0 && !copilot.skill_evolution?.learning_velocity && (
                  <p style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Upload multiple resumes to track skill evolution.</p>
                )}
              </div>

              {/* AI Recommendations */}
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 10 }}>
                  AI Recommendations
                </p>
                {(copilot.recommendations || []).length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {(copilot.recommendations || []).slice(0, 4).map((rec, i) => {
                      const priColor = rec.priority === "high" ? "var(--red)" : rec.priority === "medium" ? "var(--accent)" : "var(--green)";
                      const priBg    = rec.priority === "high" ? "var(--red-light)" : rec.priority === "medium" ? "var(--accent-light)" : "var(--green-light)";
                      return (
                        <div key={i} style={{ padding: "10px 12px", background: priBg, borderRadius: 9, border: `1px solid ${priColor}22` }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                            <span style={{ fontSize: 9, fontWeight: 700, color: priColor, textTransform: "uppercase", letterSpacing: "0.05em" }}>{rec.priority}</span>
                            <p style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{rec.title}</p>
                          </div>
                          <p style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.4, marginBottom: 4 }}>{rec.message}</p>
                          <p style={{ fontSize: 10, color: priColor, fontWeight: 600 }}>→ {rec.action}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ padding: "14px 16px", background: "var(--bg-surface-2)", borderRadius: 10, border: "1px solid var(--border)", textAlign: "center" }}>
                    <CheckCircle size={22} style={{ color: "var(--green)", marginBottom: 6 }} />
                    <p style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 3 }}>You're on track!</p>
                    <p style={{ fontSize: 11, color: "var(--text-muted)" }}>No urgent actions. Keep up the learning momentum.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Learning Assignments — always visible ── */}
      <div className="pf-fade-up" style={{
        background: "var(--bg-surface)", border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)", padding: 24, marginTop: 20,
      }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: "var(--color-primary-faint)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <BookOpen size={16} style={{ color: "var(--color-primary)" }} />
            </div>
            <div>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 2 }}>
                Learning Assignments
              </h3>
              <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                {learning
                  ? `${learning.completed ?? 0} of ${learning.total_assigned ?? 0} completed · ${learning.completion_rate ?? 0}% done`
                  : "Courses assigned by your manager will appear here"}
              </p>
            </div>
          </div>
          {learning && learning.total_assigned > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[
                { label: "Done",        value: learning.completed,   color: "var(--green)", bg: "var(--green-light)" },
                { label: "In Progress", value: learning.in_progress, color: "var(--accent)", bg: "var(--accent-light)" },
                { label: "Overdue",     value: learning.overdue,     color: "var(--red)", bg: "var(--red-light)" },
                { label: "Pending",     value: learning.pending,     color: "var(--accent)", bg: "var(--accent-light)" },
              ].filter(s => s.value > 0).map(s => (
                <span key={s.label} style={{ fontSize: 11, fontWeight: 700, color: s.color, background: s.bg, padding: "3px 10px", borderRadius: 99 }}>
                  {s.value} {s.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Progress bar — only if assignments exist */}
        {learning && learning.total_assigned > 0 && (
          <div style={{ height: 6, background: "var(--bg-surface-2)", borderRadius: 99, overflow: "hidden", marginBottom: 18 }}>
            <div style={{ height: "100%", width: `${learning.completion_rate ?? 0}%`, background: "var(--accent)", borderRadius: 99, transition: "width 0.6s ease" }} />
          </div>
        )}

        {/* Cards or empty state */}
        {(!learning || learning.total_assigned === 0) ? (
          <div style={{ textAlign: "center", padding: "32px 20px", color: "var(--text-muted)" }}>
            <div style={{ width: 52, height: 52, borderRadius: "var(--radius-lg)", background: "var(--bg-surface-2)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
              <BookOpen size={22} style={{ color: "var(--text-muted)" }} />
            </div>
            <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 5 }}>No courses assigned yet</p>
            <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
              Your manager or admin can assign courses, certifications, and upskilling tracks here.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: 10 }}>
            {(learning.assignments || []).slice(0, 6).map((a) => {
              const prog = a.progress ?? 0;
              const statusColor = a.status === "completed" ? "var(--green)" : a.status === "overdue" ? "var(--red)" : a.status === "in_progress" ? "var(--accent)" : "var(--accent)";
              const statusBg    = a.status === "completed" ? "var(--green-light)" : a.status === "overdue" ? "var(--red-light)" : a.status === "in_progress" ? "var(--accent-light)" : "var(--accent-light)";
              const catColor    = a.category === "certification" ? "var(--purple)" : a.category === "upskilling" ? "var(--accent)" : "var(--accent)";
              const catBg       = a.category === "certification" ? "var(--purple-light)" : a.category === "upskilling" ? "var(--accent-light)" : "var(--accent-light)";
              return (
                <div key={a._id} style={{
                  padding: "14px 16px",
                  background: "var(--bg-surface-2)",
                  borderRadius: "var(--radius-lg)",
                  border: a.status === "overdue" ? "1px solid var(--red)" : "1px solid var(--border)",
                  display: "flex", flexDirection: "column", gap: 8,
                }}>
                  {/* Title row */}
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                        {a.title || "Untitled"}
                      </p>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: catColor, background: catBg, padding: "2px 7px", borderRadius: 99, textTransform: "capitalize" }}>{a.category?.replace("_", " ")}</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: statusColor, background: statusBg, padding: "2px 7px", borderRadius: 99, textTransform: "capitalize" }}>{a.status?.replace("_", " ")}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700, color: statusColor, lineHeight: 1 }}>{prog}%</div>
                      <div style={{ fontSize: 9, color: "var(--text-muted)", marginTop: 1 }}>progress</div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div style={{ height: 5, background: "var(--border)", borderRadius: 99, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${prog}%`, background: statusColor, borderRadius: 99, transition: "width 0.5s ease" }} />
                  </div>

                  {/* Deadline */}
                  {(() => {
                    const dl = a.deadline ? new Date(a.deadline) : null;
                    const daysLeft = dl ? Math.ceil((dl - new Date()) / 86400000) : null;
                    const isNear = daysLeft !== null && daysLeft <= 3 && daysLeft >= 0;
                    const dlColor = a.status === "overdue" ? "var(--red)" : isNear ? "var(--accent)" : a.deadline ? "var(--text-secondary)" : "var(--text-muted)";
                    return (
                      <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 8px", background: a.status === "overdue" ? "var(--red-light)" : isNear ? "var(--accent-light)" : "var(--bg-surface)", borderRadius: "var(--radius-sm)", border: `1px solid ${a.status === "overdue" ? "var(--red)" : isNear ? "var(--accent)" : "var(--border)"}` }}>
                        <Clock size={11} style={{ color: dlColor, flexShrink: 0 }} />
                        {a.deadline ? (
                          <span style={{ fontSize: 11, fontWeight: 600, color: dlColor }}>
                            {a.status === "overdue" ? "Overdue · " : daysLeft === 0 ? "Due today · " : isNear ? `Due in ${daysLeft}d · ` : "Due "}{new Date(a.deadline).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, color: "var(--text-muted)", fontStyle: "italic" }}>No deadline set</span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Mark progress */}
                  {a.status !== "completed" && (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {[25, 50, 75, 100].filter(p => p > prog).slice(0, 3).map(p => (
                        <button key={p}
                          onClick={async () => {
                            try {
                              await axios.patch(`/api/candidate/learning/assignments/${a._id}/progress`, { progress: p });
                              setLearning(prev => ({
                                ...prev,
                                assignments: (prev?.assignments || []).map(x =>
                                  x._id === a._id ? { ...x, progress: p, status: p >= 100 ? "completed" : "in_progress" } : x
                                ),
                              }));
                              if (p >= 100) toast.success("Course marked complete!");
                            } catch { toast.error("Failed to update progress"); }
                          }}
                          style={{ fontSize: 10, fontWeight: 700, color: statusColor, background: statusBg, border: `1px solid ${statusColor}30`, borderRadius: 6, padding: "3px 9px", cursor: "pointer" }}
                        >{p === 100 ? "Mark Done" : `${p}%`}</button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Learning Consistency Widget (Phase 5) ── */}
      {consistency && (
        <div className="pf-fade-up" style={{
          background: "var(--bg-surface)", border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)", padding: 20, marginTop: 20,
          display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12,
        }}>
          {[
            {
              label: "Learning Streak",
              value: `${consistency.streak_days}d`,
              sub: consistency.streak_days >= 3 ? "Keep it up!" : "Start a streak today",
              color: consistency.streak_days >= 5 ? "var(--green)" : consistency.streak_days >= 1 ? "var(--accent)" : "var(--text-muted)",
              icon: Zap,
            },
            {
              label: "Days Inactive",
              value: consistency.inactive_days >= 999 ? "—" : `${consistency.inactive_days}d`,
              sub: consistency.inactive_days <= 7 ? "Active recently" : consistency.inactive_days <= 14 ? "Stay consistent" : "Time to re-engage",
              color: consistency.inactive_days <= 7 ? "var(--green)" : consistency.inactive_days <= 14 ? "var(--accent)" : "var(--red)",
              icon: Clock,
            },
            {
              label: "Courses (30d)",
              value: consistency.velocity_30d,
              sub: `${consistency.completed_courses} total completed`,
              color: "var(--accent)",
              icon: BookOpen,
            },
            {
              label: "Engagement Score",
              value: `${consistency.engagement_score}`,
              sub: consistency.momentum === "improving" ? "Momentum improving" : consistency.momentum === "inactive" ? "Needs activity" : consistency.momentum === "stable" ? "Steady pace" : "Pick up pace",
              color: consistency.engagement_score >= 60 ? "var(--green)" : consistency.engagement_score >= 30 ? "var(--accent)" : "var(--red)",
              icon: TrendingUp,
            },
          ].map(({ label, value, sub, color, icon: Icon }) => (
            <div key={label} style={{ padding: "12px 14px", background: "var(--bg-surface-2)", borderRadius: 10, border: "1px solid var(--border)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <Icon size={12} style={{ color }} />
                <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</span>
              </div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, color, lineHeight: 1, marginBottom: 4 }}>{value}</div>
              <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Org Learning Paths (Phase 1) ── */}
      {paths.length > 0 && (
        <div className="pf-fade-up" style={{
          background: "var(--bg-surface)", border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)", padding: 24, marginTop: 20,
        }}>
          {/* Section header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 9, background: "var(--purple-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Target size={15} style={{ color: "var(--purple)" }} />
              </div>
              <div>
                <h3 style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>
                  Organization Learning Paths
                </h3>
                <p style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {paths.length} path{paths.length !== 1 ? "s" : ""} assigned · {paths.filter(p => p.status === "completed").length} completed
                </p>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {orgOverdueCount > 0 && (
                <span style={{ fontSize: 10, fontWeight: 700, color: "var(--red)", background: "var(--red-light)", padding: "3px 10px", borderRadius: 99 }}>
                  {orgOverdueCount} Overdue
                </span>
              )}
              <span style={{ fontSize: 10, fontWeight: 700, color: "var(--purple)", background: "var(--purple-light)", padding: "3px 10px", borderRadius: 99, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Org Assigned
              </span>
              <button
                onClick={() => navigate("/progress")}
                style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", background: "var(--accent-light)", border: "none", borderRadius: 7, padding: "4px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}
              >
                <ChevronRight size={11} /> View All
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {paths.slice(0, 6).map(p => {
              const prog = p.progress ?? 0;
              const courses = p.courses || [];
              const done = courses.filter(c => p.item_completion?.[(c.title || "").toLowerCase().trim()] === true).length;
              const now = new Date();
              const deadline = p.deadline ? new Date(p.deadline) : null;
              const isOverdue = deadline && deadline < now && p.status !== "completed";
              const daysUntilDue = deadline ? Math.ceil((deadline - now) / (1000 * 60 * 60 * 24)) : null;

              const statusColor = p.status === "completed" ? "var(--green)" : isOverdue ? "var(--red)" : p.status === "in_progress" ? "var(--accent)" : "var(--accent)";
              const statusBg    = p.status === "completed" ? "var(--green-light)" : isOverdue ? "var(--red-light)" : p.status === "in_progress" ? "var(--accent-light)" : "var(--accent-light)";
              const statusLabel = p.status === "completed" ? "Completed" : isOverdue ? "Overdue" : p.status === "in_progress" ? "In Progress" : "Pending";

              const priorityColor = p.path_priority === "high" ? "var(--red)" : p.path_priority === "low" ? "var(--green)" : "var(--accent)";
              const priorityBg    = p.path_priority === "high" ? "var(--red-light)" : p.path_priority === "low" ? "var(--green-light)" : "var(--accent-light)";

              return (
                <div key={p._id} style={{
                  padding: "16px 18px",
                  background: "var(--bg-surface-2)",
                  borderRadius: "var(--radius-lg)",
                  border: "1px solid var(--border)",
                  borderLeft: `3px solid ${statusColor}`,
                  transition: "box-shadow 0.18s ease",
                }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = "var(--shadow-md)"}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = "none"}
                >
                  {/* Title + chips + progress % */}
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 5 }}>
                        {p.path_title || "Learning Path"}
                      </p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: statusColor, background: statusBg, padding: "2px 8px", borderRadius: 99 }}>
                          {statusLabel}
                        </span>
                        {p.path_category && (
                          <span style={{ fontSize: 10, fontWeight: 600, color: "var(--purple)", background: "var(--purple-light)", padding: "2px 8px", borderRadius: 99, textTransform: "capitalize" }}>
                            {p.path_category}
                          </span>
                        )}
                        {p.path_priority && (
                          <span style={{ fontSize: 10, fontWeight: 700, color: priorityColor, background: priorityBg, padding: "2px 8px", borderRadius: 99, textTransform: "capitalize" }}>
                            {p.path_priority} priority
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, color: statusColor, flexShrink: 0, lineHeight: 1 }}>
                      {prog}%
                    </div>
                  </div>

                  {/* Description */}
                  {p.path_description && (
                    <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8, lineHeight: 1.5 }}>
                      {p.path_description.length > 120 ? p.path_description.slice(0, 120) + "…" : p.path_description}
                    </p>
                  )}

                  {/* Progress bar */}
                  <div style={{ height: 5, background: "var(--border)", borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
                    <div style={{ height: "100%", width: `${prog}%`, background: statusColor, borderRadius: 99, transition: "width 0.5s ease" }} />
                  </div>

                  {/* Meta: modules · assigned by · due date */}
                  <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                    {courses.length > 0 && (
                      <span style={{ fontSize: 11, color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 4 }}>
                        <CheckCircle size={10} style={{ color: done >= courses.length ? "var(--green)" : "var(--text-muted)" }} />
                        {done}/{courses.length} modules
                      </span>
                    )}
                    {p.assigned_by_name && (
                      <span style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                        <BookOpen size={10} />
                        {p.assigned_by_name}
                      </span>
                    )}
                    {deadline && (
                      <span style={{
                        fontSize: 11, fontWeight: isOverdue ? 700 : 400,
                        color: isOverdue ? "var(--red)" : daysUntilDue !== null && daysUntilDue <= 7 ? "var(--accent)" : "var(--text-muted)",
                        display: "flex", alignItems: "center", gap: 4, marginLeft: "auto",
                      }}>
                        <Clock size={10} />
                        {isOverdue ? `Overdue · ${formatDate(p.deadline)}` : `Due ${formatDate(p.deadline)}`}
                        {!isOverdue && daysUntilDue !== null && daysUntilDue <= 7 && (
                          <span style={{ fontSize: 9, fontWeight: 700, color: "var(--accent)", background: "var(--accent-light)", padding: "1px 5px", borderRadius: 99 }}>
                            {daysUntilDue}d left
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Course completion chips */}
                  {courses.length > 0 && p.status !== "completed" && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {courses.slice(0, 6).map((c, ci) => {
                          const courseKey = (c.title || "").toLowerCase().trim();
                          const isDone = p.item_completion?.[courseKey] === true;
                          return (
                            <button
                              key={ci}
                              onClick={async () => {
                                if (isDone) return;
                                try {
                                  await axios.patch(`/api/candidate/learning/paths/${p._id}/complete-item`, { item_key: courseKey });
                                  setPaths(prev => prev.map(x => {
                                    if (x._id !== p._id) return x;
                                    const newCompletion = { ...(x.item_completion || {}), [courseKey]: true };
                                    const newDone = (x.courses || []).filter(cc => newCompletion[(cc.title || "").toLowerCase().trim()] === true).length;
                                    const total = (x.courses || []).length;
                                    return { ...x, item_completion: newCompletion, progress: total > 0 ? Math.round((newDone / total) * 100) : 0, status: newDone >= total ? "completed" : "in_progress" };
                                  }));
                                  toast.success(`"${c.title || `Module ${ci + 1}`}" marked complete`);
                                } catch { toast.error("Failed to update progress"); }
                              }}
                              style={{
                                fontSize: 10, fontWeight: isDone ? 700 : 500,
                                color: isDone ? "var(--green)" : "var(--text-secondary)",
                                background: isDone ? "var(--green-light)" : "var(--bg-surface)",
                                border: `1px solid ${isDone ? "var(--green)" : "var(--border)"}`,
                                borderRadius: 5, padding: "3px 9px",
                                cursor: isDone ? "default" : "pointer",
                                display: "flex", alignItems: "center", gap: 4,
                                transition: "all 0.15s ease",
                                fontFamily: "var(--font-body)",
                              }}
                              onMouseEnter={e => { if (!isDone) e.currentTarget.style.borderColor = "var(--accent)"; }}
                              onMouseLeave={e => { if (!isDone) e.currentTarget.style.borderColor = "var(--border)"; }}
                            >
                              {isDone
                                ? <CheckCircle size={9} />
                                : <div style={{ width: 9, height: 9, borderRadius: "50%", border: "1.5px solid currentColor", opacity: 0.5 }} />
                              }
                              {c.title || `Module ${ci + 1}`}
                            </button>
                          );
                        })}
                        {courses.length > 6 && (
                          <span style={{ fontSize: 10, color: "var(--text-muted)", padding: "3px 6px" }}>
                            +{courses.length - 6} more
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Continue CTA */}
                  {p.status !== "completed" && (
                    <button
                      onClick={() => navigate("/progress")}
                      style={{
                        marginTop: 10, width: "100%",
                        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                        padding: "7px 12px", borderRadius: 8,
                        background: isOverdue ? "var(--red-light)" : "var(--color-primary-faint)",
                        color: isOverdue ? "var(--red)" : "var(--color-primary)",
                        border: `1px solid ${isOverdue ? "var(--red)" : "var(--color-primary)"}22`,
                        fontSize: 11, fontWeight: 700, cursor: "pointer",
                        fontFamily: "var(--font-body)", transition: "opacity 0.15s ease",
                      }}
                      onMouseEnter={e => e.currentTarget.style.opacity = "0.8"}
                      onMouseLeave={e => e.currentTarget.style.opacity = "1"}
                    >
                      <ArrowUpRight size={11} />
                      {isOverdue ? "Resume Now — Overdue" : "Continue Learning"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Personal Roadmaps (Phase 2) ── */}
      <div className="pf-fade-up" style={{
        background: "var(--bg-surface)", border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)", padding: 24, marginTop: 20,
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, background: "var(--accent-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Sparkles size={15} style={{ color: "var(--accent)" }} />
            </div>
            <div>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>
                Personal Career Roadmaps
              </h3>
              <p style={{ fontSize: 11, color: "var(--text-muted)" }}>Set goals · track milestones · grow at your own pace</p>
            </div>
          </div>
          <button
            onClick={() => setNewRoadmap(prev => ({ ...prev, open: !prev.open }))}
            style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", background: "var(--accent-light)", border: "1px solid var(--border-md)", borderRadius: 8, padding: "6px 14px", cursor: "pointer" }}
          >
            {newRoadmap.open ? "Cancel" : "+ New Roadmap"}
          </button>
        </div>

        {/* New roadmap form */}
        {newRoadmap.open && (
          <div style={{ background: "var(--bg-surface-2)", borderRadius: 10, border: "1px solid var(--border)", padding: 16, marginBottom: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: 4 }}>ROADMAP TITLE *</label>
                <input
                  value={newRoadmap.title}
                  onChange={e => setNewRoadmap(p => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Become ML Engineer"
                  style={{ width: "100%", fontSize: 12, padding: "7px 10px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-primary)", outline: "none", boxSizing: "border-box" }}
                />
              </div>
              <div>
                <label style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: 4 }}>GOAL (OPTIONAL)</label>
                <input
                  value={newRoadmap.goal}
                  onChange={e => setNewRoadmap(p => ({ ...p, goal: e.target.value }))}
                  placeholder="e.g. Land a senior ML role by Dec"
                  style={{ width: "100%", fontSize: 12, padding: "7px 10px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-primary)", outline: "none", boxSizing: "border-box" }}
                />
              </div>
            </div>
            <div style={{ marginBottom: 10 }}>
              <label style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: 4 }}>MILESTONES (comma separated)</label>
              <input
                value={newRoadmap.milestones}
                onChange={e => setNewRoadmap(p => ({ ...p, milestones: e.target.value }))}
                placeholder="e.g. Complete ML course, Build portfolio project, Apply to 5 companies"
                style={{ width: "100%", fontSize: 12, padding: "7px 10px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-primary)", outline: "none", boxSizing: "border-box" }}
              />
            </div>
            <button
              onClick={async () => {
                if (!newRoadmap.title.trim()) { toast.error("Title is required"); return; }
                try {
                  const milestones = newRoadmap.milestones.split(",").map(m => m.trim()).filter(Boolean);
                  await axios.post("/api/candidate/learning/roadmaps", {
                    title: newRoadmap.title.trim(), goal: newRoadmap.goal.trim(), milestones,
                  });
                  const res = await axios.get("/api/candidate/learning/roadmaps");
                  setRoadmaps(res.data?.data ?? []);
                  setNewRoadmap({ open: false, title: "", goal: "", milestones: "" });
                  toast.success("Roadmap created!");
                } catch { toast.error("Failed to create roadmap"); }
              }}
              style={{ fontSize: 11, fontWeight: 700, color: "#fff", background: "var(--accent)", border: "none", borderRadius: 7, padding: "7px 18px", cursor: "pointer" }}
            >
              Create Roadmap
            </button>
          </div>
        )}

        {roadmaps.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 20px" }}>
            <div style={{ width: 48, height: 48, borderRadius: "var(--radius-lg)", background: "var(--accent-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
              <Sparkles size={22} style={{ color: "var(--accent)" }} />
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>No career roadmaps yet</p>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16, maxWidth: 280, margin: "0 auto 16px" }}>
              Create a personal roadmap to set goals, track milestones, and grow at your own pace.
            </p>
            <button
              onClick={() => setNewRoadmap(p => ({ ...p, open: true }))}
              style={{ fontSize: 12, fontWeight: 700, color: "#fff", background: "var(--accent)", border: "none", borderRadius: 8, padding: "8px 20px", cursor: "pointer" }}
            >
              Create Your First Roadmap
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
            {roadmaps.map(rm => {
              const total = (rm.milestones || []).length;
              const done = (rm.milestones || []).filter(m => m.completed).length;
              const prog = rm.progress ?? (total > 0 ? Math.round(done / total * 100) : 0);
              return (
                <div key={rm._id} style={{ padding: "14px 16px", background: "var(--bg-surface-2)", borderRadius: "var(--radius-lg)", border: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 2 }}>{rm.title}</p>
                      {rm.goal && <p style={{ fontSize: 10, color: "var(--text-muted)" }}>{rm.goal}</p>}
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)", flexShrink: 0, marginLeft: 8 }}>{prog}%</span>
                  </div>
                  <div style={{ height: 4, background: "var(--border)", borderRadius: 99, overflow: "hidden", marginBottom: 10 }}>
                    <div style={{ height: "100%", width: `${prog}%`, background: "var(--accent)", borderRadius: 99, transition: "width 0.4s ease" }} />
                  </div>
                  {(rm.milestones || []).length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      {rm.milestones.slice(0, 4).map((m, idx) => (
                        <div key={idx} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                          <button
                            disabled={m.completed}
                            onClick={async () => {
                              if (m.completed) return;
                              try {
                                await axios.patch(`/api/candidate/learning/roadmaps/${rm._id}/milestones/complete`, { milestone_index: idx });
                                const res = await axios.get("/api/candidate/learning/roadmaps");
                                setRoadmaps(res.data?.data ?? []);
                              } catch { toast.error("Failed to update milestone"); }
                            }}
                            style={{ width: 14, height: 14, borderRadius: "50%", border: m.completed ? "none" : "2px solid var(--border-md)", background: m.completed ? "var(--green)" : "transparent", cursor: m.completed ? "default" : "pointer", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}
                          >
                            {m.completed && <CheckCircle size={12} style={{ color: "#fff" }} />}
                          </button>
                          <span style={{ fontSize: 11, color: m.completed ? "var(--text-muted)" : "var(--text-secondary)", textDecoration: m.completed ? "line-through" : "none" }}>
                            {m.title}
                          </span>
                        </div>
                      ))}
                      {rm.milestones.length > 4 && (
                        <p style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>+{rm.milestones.length - 4} more milestones</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Certifications Summary Card ── */}
      <div className="pf-fade-up" onClick={() => navigate("/certifications")} style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-xl)", padding: "20px 24px", marginTop: 20, cursor: "pointer", transition: "box-shadow 0.15s" }}
        onMouseEnter={e => e.currentTarget.style.borderColor = "var(--border-md)"}
        onMouseLeave={e => e.currentTarget.style.borderColor = "var(--border)"}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: "var(--radius-md)", background: "var(--purple-light)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Award size={17} style={{ color: "var(--purple)" }} />
            </div>
            <div>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 2 }}>Certifications</h3>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                {certRequests.filter(r => r.status === "pending").length > 0 && (
                  <span style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", display: "flex", alignItems: "center", gap: 4 }}>
                    <Clock size={10} /> {certRequests.filter(r => r.status === "pending").length} pending
                  </span>
                )}
                {certRequests.filter(r => r.status === "submitted").length > 0 && (
                  <span style={{ fontSize: 11, fontWeight: 600, color: "var(--green)", display: "flex", alignItems: "center", gap: 4 }}>
                    <CheckCircle size={10} /> {certRequests.filter(r => r.status === "submitted").length} submitted
                  </span>
                )}
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{certs.length} certificate{certs.length !== 1 ? "s" : ""} uploaded</span>
              </div>
            </div>
          </div>
          <ChevronRight size={18} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
        </div>
      </div>
    </div>
  );
}
