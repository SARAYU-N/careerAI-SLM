import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import {
  ArrowLeft, User, FileText, Activity, BookOpen,
  Award, CheckCircle, Clock, AlertCircle, MapPin,
  Briefcase, TrendingUp, Bell, Target, BarChart2,
  ChevronDown, ChevronUp, Zap, Brain, Shield,
  AlertTriangle, Star, Layers, Calendar,
  ThumbsUp, ThumbsDown, MessageSquare, Cpu, Download, Eye,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';

/* ─────────────────────── helpers ─────────────────────── */
const scoreColor = s => s >= 75 ? 'var(--green)' : s >= 50 ? 'var(--amber)' : 'var(--red)';
const scoreBg    = s => s >= 75 ? 'var(--green-light)' : s >= 50 ? 'var(--amber-light)' : 'var(--red-light)';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; } catch { return '—'; } };

/* ─────────────────────── primitives ─────────────────────── */
function ScoreBadge({ score, size = 'md' }) {
  if (score == null) return <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>;
  const s = Math.round(score);
  const fs = size === 'lg' ? 22 : size === 'sm' ? 11 : 14;
  return (
    <span style={{ fontWeight: 700, fontSize: fs, color: scoreColor(s), background: scoreBg(s), padding: size === 'sm' ? '2px 8px' : '3px 10px', borderRadius: 99 }}>
      {s}%
    </span>
  );
}

function Chip({ label, color = 'var(--accent)', bg = 'var(--accent-light)', size = 'md' }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: size === 'sm' ? 10 : 12, fontWeight: 500, color, background: bg, padding: size === 'sm' ? '2px 8px' : '4px 10px', borderRadius: 99, margin: size === 'sm' ? 2 : 3 }}>
      {label}
    </span>
  );
}

function ProgressBar({ pct, color = 'var(--accent)', height = 6 }) {
  return (
    <div style={{ height, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, pct || 0))}%`, background: color, borderRadius: 99, transition: 'width 0.4s ease' }} />
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 20, boxShadow: 'var(--shadow-sm)', ...style }}>
      {children}
    </div>
  );
}

function SectionHeader({ title, icon: Icon, accent = 'var(--accent)', count }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
      <div style={{ width: 28, height: 28, borderRadius: 7, background: `${accent}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={13} style={{ color: accent }} />
      </div>
      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', flex: 1 }}>{title}</h3>
      {count != null && <span style={{ fontSize: 11, fontWeight: 600, color: accent, background: `${accent}18`, padding: '2px 8px', borderRadius: 99 }}>{count}</span>}
    </div>
  );
}

function Collapsible({ title, badge, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 8 }}>
      <button
        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-surface-2)', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }}
        onClick={() => setOpen(o => !o)}
      >
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', textAlign: 'left' }}>{title}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {badge}
          {open ? <ChevronUp size={13} style={{ color: 'var(--text-muted)' }} /> : <ChevronDown size={13} style={{ color: 'var(--text-muted)' }} />}
        </div>
      </button>
      {open && <div style={{ padding: '12px 14px', borderTop: '1px solid var(--border)' }}>{children}</div>}
    </div>
  );
}

function EmptyState({ icon: Icon = Layers, message }) {
  return (
    <div style={{ textAlign: 'center', padding: '32px 16px' }}>
      <Icon size={28} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
      <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{message}</p>
    </div>
  );
}

/* ─────────────────────── tab nav ─────────────────────── */
function TabNav({ tabs, active, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 2, background: 'var(--bg-surface-2)', borderRadius: 10, padding: 4, marginBottom: 20, flexWrap: 'wrap', border: '1px solid var(--border)' }}>
      {tabs.map(t => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
            fontSize: 12, fontWeight: active === t.id ? 700 : 500,
            fontFamily: 'var(--font-body)',
            background: active === t.id ? 'var(--bg-surface)' : 'transparent',
            color: active === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
            boxShadow: active === t.id ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            transition: 'all 0.15s ease',
          }}
        >
          <t.icon size={13} />
          {t.label}
          {t.count != null && t.count > 0 && (
            <span style={{ background: active === t.id ? 'var(--admin-accent)' : 'var(--border)', color: active === t.id ? '#fff' : 'var(--text-muted)', borderRadius: 99, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════ MAIN ═══════════════════════════════════ */
export default function AdminUserProfile() {
  const { userId } = useParams();
  const navigate   = useNavigate();
  const [profile,      setProfile]      = useState(null);
  const [intel,        setIntel]        = useState(null);
  const [learningIntel,setLearningIntel]= useState(null);
  const [certs,        setCerts]        = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [intelLoad,    setIntelLoad]    = useState(false);
  const [error,        setError]        = useState(null);
  const [activeTab,    setActiveTab]    = useState('overview');
  const [assignModal,  setAssignModal]  = useState({
    open: false, mode: 'path',
    paths: [], pathsLoaded: false, submitting: false, result: null,
    selectedPath: '', deadline: '',
    courseTitle: '', courseCategory: 'upskilling', coursePriority: 'medium',
  });

  const openAssignModal = async () => {
    const defaultMode = safeMissing.length > 0 ? 'suggestion' : 'path';
    setAssignModal(m => ({ ...m, open: true, result: null, mode: defaultMode, courseTitle: '', courseCategory: 'upskilling' }));
    if (!assignModal.pathsLoaded) {
      try {
        const res = await axios.get('/api/admin-learning/learning-paths');
        setAssignModal(m => ({ ...m, paths: res.data?.data ?? [], pathsLoaded: true }));
      } catch {
        setAssignModal(m => ({ ...m, paths: [], pathsLoaded: true }));
      }
    }
  };

  const handleAssignSubmit = async () => {
    if (assignModal.mode === 'path' && !assignModal.selectedPath) {
      toast.error('Please select a learning path'); return;
    }
    if ((assignModal.mode === 'course' || assignModal.mode === 'suggestion') && !assignModal.courseTitle.trim()) {
      toast.error('Please select or enter a course title'); return;
    }
    setAssignModal(m => ({ ...m, submitting: true, result: null }));
    try {
      let res;
      if (assignModal.mode === 'path') {
        res = await axios.post(`/api/admin-learning/learning-paths/${assignModal.selectedPath}/assign`, {
          user_ids: [userId], mode: 'specific',
          deadline: assignModal.deadline || null,
        });
        const d = res.data?.data || {};
        setAssignModal(m => ({
          ...m, submitting: false,
          result: { success: res.data?.success, message: `${d.assigned ?? 0} assigned, ${d.skipped ?? 0} already had this path.` },
        }));
      } else {
        res = await axios.post('/api/admin-learning/assign', {
          title: assignModal.courseTitle.trim(), category: assignModal.courseCategory,
          mode: 'specific', user_ids: [userId],
          deadline: assignModal.deadline || null,
        });
        const d = res.data?.data || {};
        setAssignModal(m => ({
          ...m, submitting: false,
          result: { success: res.data?.success, message: `${d.assigned ?? 0} assigned, ${d.skipped ?? 0} skipped.` },
        }));
      }
      // Refresh learning data if already loaded
      if (learningIntel) {
        try {
          const [pRes, aRes] = await Promise.allSettled([
            axios.get(`/api/admin-learning/users/${userId}/paths`),
            axios.get(`/api/admin-learning/users/${userId}/assignments`),
          ]);
          setLearningIntel(prev => ({
            ...prev,
            paths: pRes.status === 'fulfilled' ? (pRes.value.data?.data ?? []) : prev.paths,
            courseAssignments: aRes.status === 'fulfilled' ? (aRes.value.data?.data ?? []) : prev.courseAssignments,
          }));
        } catch { /* non-critical */ }
      }
    } catch (err) {
      setAssignModal(m => ({
        ...m, submitting: false,
        result: { success: false, message: err?.response?.data?.message || 'Assignment failed. Please try again.' },
      }));
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`/api/admin/users/${userId}/profile`);
        setProfile(res.data);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    })();
  }, [userId]);

  // Lazy-load intelligence data when user opens an intelligence tab
  const intelligenceTabs = new Set(['readiness-intel', 'skill-evo', 'timeline', 'risk', 'ai-recs']);
  const handleTabChange = async (tab) => {
    setActiveTab(tab);
    // Always re-fetch certificates when Resume tab is opened (ensures fresh data)
    if (tab === 'resume') {
      try {
        const res = await axios.get(`/api/admin/users/${userId}/certificates`);
        setCerts(res.data?.data ?? []);
      } catch { /* leave certs as-is */ }
    }
    if (intelligenceTabs.has(tab) && !intel) {
      setIntelLoad(true);
      try {
        const [readinessRes, skillRes, timelineRes] = await Promise.allSettled([
          axios.get(`/api/admin/users/${userId}/readiness`),
          axios.get(`/api/admin/users/${userId}/skill-evolution`),
          axios.get(`/api/admin/users/${userId}/timeline`),
        ]);
        setIntel({
          readiness: readinessRes.status === 'fulfilled' ? readinessRes.value.data : null,
          skills:    skillRes.status === 'fulfilled'    ? skillRes.value.data    : null,
          timeline:  timelineRes.status === 'fulfilled' ? timelineRes.value.data : null,
        });
      } catch { /* fallback to null — tabs show empty states */ }
      finally { setIntelLoad(false); }
    }
    // Lazy-load learning intelligence (consistency + paths + recommendations + course assignments)
    if (tab === 'learning' && !learningIntel) {
      try {
        const [consRes, pathsRes, recsRes, assignRes] = await Promise.allSettled([
          axios.get(`/api/admin-learning/users/${userId}/consistency`),
          axios.get(`/api/admin-learning/users/${userId}/paths`),
          axios.get(`/api/admin-learning/users/${userId}/recommendations`),
          axios.get(`/api/admin-learning/users/${userId}/assignments`),
        ]);
        setLearningIntel({
          consistency:     consRes.status === 'fulfilled'  ? (consRes.value.data?.data  ?? null) : null,
          paths:           pathsRes.status === 'fulfilled' ? (pathsRes.value.data?.data ?? [])   : [],
          recommendations: recsRes.status === 'fulfilled'  ? (recsRes.value.data?.data  ?? null) : null,
          courseAssignments: assignRes.status === 'fulfilled' ? (assignRes.value.data?.data ?? []) : [],
        });
      } catch { /* empty states */ }
    }
  };

  if (loading) return (
    <AdminLayout>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 12 }}>
        <div className="pf-spinner" />
        <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Loading intelligence profile…</span>
      </div>
    </AdminLayout>
  );

  if (error) return (
    <AdminLayout>
      <div style={{ maxWidth: 600, margin: '60px auto', textAlign: 'center' }}>
        <AlertCircle size={40} style={{ color: 'var(--red)', marginBottom: 12 }} />
        <p style={{ fontSize: 16, color: 'var(--red)', marginBottom: 16 }}>{error}</p>
        <button className="pf-btn-secondary" onClick={() => navigate(-1)}>Go back</button>
      </div>
    </AdminLayout>
  );

  const p = profile || {};

  /* ── null-safe derived values ── */
  const safeName        = typeof p.full_name === 'string' ? p.full_name : 'Unknown';
  const initials        = safeName.split(' ').filter(Boolean).map(n => n[0] || '').join('').toUpperCase().slice(0, 2) || 'U';
  const resumeScores    = Array.isArray(p.resume_scores)     ? p.resume_scores     : [];
  const latestScore     = resumeScores.length ? (resumeScores[resumeScores.length - 1]?.score ?? null) : null;
  const roadmap         = p.roadmap ?? null;
  const roadmapSteps    = Array.isArray(roadmap?.steps)      ? roadmap.steps       : [];
  const completedSteps  = roadmapSteps.filter(s => s?.completed).length;
  const roadmapPct      = roadmapSteps.length > 0 ? Math.round(completedSteps / roadmapSteps.length * 100) : null;
  const safeInterviews  = Array.isArray(p.interviews)        ? p.interviews        : [];
  const safeSubmissions = Array.isArray(p.exam_submissions)  ? p.exam_submissions  : [];
  const safeExamAssign  = Array.isArray(p.exam_assignments)  ? p.exam_assignments  : [];
  const safeAssignments = Array.isArray(p.assignments)       ? p.assignments       : [];
  const safeResumes     = Array.isArray(p.resumes)           ? p.resumes           : [];
  const safeSkills      = Array.isArray(p.skills)            ? p.skills            : [];
  const safeExtracted   = Array.isArray(p.extracted_skills)  ? p.extracted_skills  : [];
  const safeMatching    = Array.isArray(p.matching_skills)   ? p.matching_skills   : [];
  const safeMissing     = Array.isArray(p.missing_skills)    ? p.missing_skills    : [];
  const safeSkillEvo    = Array.isArray(p.skill_evolution)   ? p.skill_evolution   : [];
  const safeNotifs      = Array.isArray(p.notifications)     ? p.notifications     : [];
  const safeTimeline    = Array.isArray(p.activity_timeline) ? p.activity_timeline : [];
  const safeStagnant    = Array.isArray(p.stagnant_skills)   ? p.stagnant_skills   : [];
  const safeRecommended = Array.isArray(p.recommended_skills)? p.recommended_skills: [];
  const safeAnalyses    = Array.isArray(p.all_analyses)      ? p.all_analyses      : [];
  const completedExams  = safeExamAssign.filter(e => e?.status === 'completed').length;
  const overdueExams    = safeExamAssign.filter(e => e?.status === 'overdue').length;
  const readiness       = p.project_readiness || {};

  const TABS = [
    { id: 'overview',      label: 'Overview',      icon: Layers,       count: null },
    { id: 'resume',        label: 'Resume',         icon: FileText,     count: safeResumes.length || null },
    { id: 'learning',      label: 'Learning',       icon: BookOpen,     count: null },
    { id: 'assessments',   label: 'Assessments',    icon: Award,        count: safeExamAssign.length || null },
    { id: 'interviews',    label: 'Interviews',     icon: Activity,     count: safeInterviews.length || null },
    { id: 'performance',   label: 'Performance',    icon: TrendingUp,   count: null },
    // Intelligence tabs (lazy-loaded)
    { id: 'readiness-intel', label: 'Readiness',    icon: Target,       count: null },
    { id: 'skill-evo',       label: 'Skill Evo',    icon: Cpu,          count: null },
    { id: 'timeline',        label: 'Timeline',     icon: Calendar,     count: null },
    { id: 'risk',            label: 'Risk',          icon: AlertTriangle,count: null },
    { id: 'ai-recs',         label: 'AI Coaching',  icon: Brain,        count: null },
  ];

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1160, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* Back */}
        <button
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20, padding: 0 }}
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={14} /> Back to Users
        </button>

        {/* ── Profile Hero ── */}
        <Card style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            <div style={{ width: 68, height: 68, borderRadius: '50%', background: 'linear-gradient(135deg, #0EA5E9, #6366F1)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, flexShrink: 0 }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>{safeName}</h1>
                <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 9px', borderRadius: 99, background: p.is_active ? 'var(--green-light)' : 'var(--red-light)', color: p.is_active ? 'var(--green)' : 'var(--red)' }}>
                  {p.is_active ? 'Active' : 'Disabled'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {p.email     && <span style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}><User size={11} />{p.email}</span>}
                {p.job_title && <span style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}><Briefcase size={11} />{p.job_title}</span>}
                {p.location  && <span style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={11} />{p.location}</span>}
                <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={11} />Joined {fmtDate(p.created_at)}</span>
              </div>
            </div>
            {/* Quick stats */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                {[
                  { label: 'Resume',    value: latestScore != null ? `${Math.round(latestScore)}%` : '—',                                          color: 'var(--accent)'  },
                  { label: 'Interviews',value: safeInterviews.length,                                                                              color: 'var(--green)'   },
                  { label: 'Exams',     value: `${completedExams}/${safeExamAssign.length}`,                                                       color: 'var(--purple)'  },
                  { label: 'Roadmap',   value: roadmapPct != null ? `${roadmapPct}%` : '—',                                                        color: 'var(--amber)'   },
                  { label: 'Readiness', value: readiness.score != null ? `${Math.round(readiness.score)}%` : '—', color: readiness.score != null ? scoreColor(readiness.score) : 'var(--text-muted)' },
                ].map(st => (
                  <div key={st.label} style={{ textAlign: 'center', padding: '9px 10px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', minWidth: 60 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, color: st.color }}>{st.value}</div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2, fontWeight: 500 }}>{st.label}</div>
                  </div>
                ))}
              </div>
              {/* Admin action */}
              <button
                onClick={openAssignModal}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '7px 16px', borderRadius: 8,
                  background: 'var(--accent)', color: '#fff',
                  border: 'none', cursor: 'pointer',
                  fontSize: 12, fontWeight: 700,
                  fontFamily: 'var(--font-body)',
                  transition: 'opacity 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                onMouseLeave={e => e.currentTarget.style.opacity = '1'}
              >
                <BookOpen size={13} /> Assign Learning
              </button>
            </div>
          </div>
        </Card>

        {/* Tabs */}
        <TabNav tabs={TABS} active={activeTab} onChange={handleTabChange} />

        {/* ══════════════════════ OVERVIEW TAB ══════════════════════ */}
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 16, alignItems: 'start' }}>

            {/* Activity Timeline */}
            <Card>
              <SectionHeader title="Activity Timeline" icon={Calendar} accent="var(--purple)" count={safeTimeline.length || undefined} />
              {safeTimeline.length === 0 ? (
                <EmptyState icon={Calendar} message="No activity recorded yet." />
              ) : (
                <div style={{ position: 'relative', paddingLeft: 24 }}>
                  <div style={{ position: 'absolute', left: 7, top: 8, bottom: 8, width: 2, background: 'var(--border)' }} />
                  {safeTimeline.map((ev, i) => {
                    const TYPE = {
                      interview:    { color: 'var(--green)',  Icon: Activity },
                      resume:       { color: 'var(--accent)', Icon: FileText },
                      exam:         { color: 'var(--purple)', Icon: Award },
                      exam_overdue: { color: 'var(--red)',    Icon: AlertTriangle },
                      exam_assigned:{ color: 'var(--amber)',  Icon: Clock },
                    }[ev.type] || { color: 'var(--text-muted)', Icon: Zap };
                    return (
                      <div key={i} style={{ display: 'flex', gap: 12, marginBottom: 12, position: 'relative' }}>
                        <div style={{ position: 'absolute', left: -24, width: 14, height: 14, borderRadius: '50%', background: TYPE.color, display: 'flex', alignItems: 'center', justifyContent: 'center', top: 4, flexShrink: 0 }}>
                          <TYPE.Icon size={7} style={{ color: '#fff' }} />
                        </div>
                        <div style={{ flex: 1, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                            <div style={{ minWidth: 0 }}>
                              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{ev.title}</p>
                              {ev.subtitle && <p style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.subtitle}</p>}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
                              {ev.score != null && <ScoreBadge score={ev.score} size="sm" />}
                              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(ev.timestamp)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Right sidebar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Readiness Gauge */}
              <Card>
                <SectionHeader title="AI Readiness Score" icon={Target} accent="var(--purple)" />
                {readiness.score != null ? (
                  <>
                    <div style={{ textAlign: 'center', marginBottom: 12 }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 44, fontWeight: 800, color: scoreColor(readiness.score), lineHeight: 1 }}>
                        {Math.round(readiness.score)}%
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: scoreColor(readiness.score), marginTop: 4 }}>{readiness.label}</div>
                    </div>
                    <ProgressBar pct={readiness.score} color={scoreColor(readiness.score)} height={8} />
                    <div style={{ marginTop: 14 }}>
                      {Object.values(readiness.components || {}).map(c => (
                        <div key={c?.label} style={{ marginBottom: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{c?.label} <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>({c?.weight ?? 0}%)</span></span>
                            <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(c?.score ?? 0) }}>{Math.round(c?.score ?? 0)}%</span>
                          </div>
                          <ProgressBar pct={c?.score ?? 0} color={scoreColor(c?.score ?? 0)} height={4} />
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <EmptyState icon={Target} message="Score builds from resume, interviews, exams, and roadmap." />
                )}
              </Card>

              {/* Account Info */}
              <Card>
                <SectionHeader title="Account Info" icon={User} accent="#94A3B8" />
                {[
                  { label: 'Role',       value: p.role },
                  { label: 'Status',     value: p.is_active ? 'Active' : 'Disabled' },
                  { label: 'Joined',     value: fmtDate(p.created_at) },
                  { label: 'Last Login', value: fmtDate(p.last_login) },
                ].map(row => (
                  <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{row.label}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{row.value ?? '—'}</span>
                  </div>
                ))}
              </Card>

              {/* Notifications */}
              {safeNotifs.length > 0 && (
                <Card>
                  <SectionHeader title="Notifications" icon={Bell} accent="var(--purple)" count={safeNotifs.filter(n => !n.read).length || undefined} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {safeNotifs.slice(0, 5).map((n, i) => (
                      <div key={i} style={{ display: 'flex', gap: 8, padding: '7px 10px', background: 'var(--bg-surface-2)', borderRadius: 8, border: '1px solid var(--border)', alignItems: 'flex-start' }}>
                        <Bell size={11} style={{ color: 'var(--purple)', marginTop: 2, flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: n.read ? 400 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title || n.message || '—'}</p>
                          <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(n.created_at)}</p>
                        </div>
                        {!n.read && <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--purple)', marginTop: 3, flexShrink: 0 }} />}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════ RESUME TAB ══════════════════════ */}
        {activeTab === 'resume' && (
          <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              {/* Uploaded resumes */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="Uploaded Resumes" icon={FileText} accent="var(--purple)" count={safeResumes.length || undefined} />
                {safeResumes.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {safeResumes.map((r, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                        <FileText size={13} style={{ color: 'var(--purple)', flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r?.original_filename || r?.filename || 'Resume'}</p>
                          <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(r?.uploaded_at)}</p>
                        </div>
                        {i === 0 && <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--green)', background: 'var(--green-light)', padding: '2px 7px', borderRadius: 99, flexShrink: 0 }}>Latest</span>}
                        {(r?.id || r?._id) && (
                          <button
                            title="Download resume"
                            onClick={async () => {
                              try {
                                const resumeId = r.id || r._id;
                                const res = await axios.get(
                                  `/api/admin/users/${userId}/resume/${resumeId}/download`,
                                  { responseType: 'blob' }
                                );
                                const url = URL.createObjectURL(res.data);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = r?.original_filename || r?.filename || 'resume';
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                URL.revokeObjectURL(url);
                                toast.success('Resume downloaded');
                              } catch (err) {
                                const msg = err?.response?.data?.detail || 'File not available on server';
                                toast.error(`Download failed: ${msg}`);
                              }
                            }}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              width: 26, height: 26, borderRadius: 7,
                              background: 'var(--purple-light)', color: 'var(--purple)',
                              border: 'none', cursor: 'pointer', flexShrink: 0,
                              transition: 'background 0.15s ease',
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = 'var(--purple-light)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'var(--purple-light)'}
                          >
                            <Download size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : <EmptyState icon={FileText} message="No resumes uploaded yet." />}
              </Card>

              {/* Latest analysis */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="Latest Resume Analysis" icon={BarChart2} accent="var(--purple)" />
                {p.latest_analysis ? (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
                      {[
                        { label: 'ATS Score',      value: <ScoreBadge score={p.latest_analysis.final_readiness_score} /> },
                        { label: 'Matched Skills', value: p.latest_analysis.matched_skills?.length ?? 0 },
                        { label: 'Skill Gaps',     value: p.latest_analysis.missing_skills?.length ?? 0 },
                      ].map(it => (
                        <div key={it.label} style={{ padding: '10px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, textAlign: 'center', border: '1px solid var(--border)' }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{it.value}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{it.label}</div>
                        </div>
                      ))}
                    </div>
                    <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 10 }}>
                      Analyzed: {fmtDate(p.latest_analysis.analyzed_at)}{p.latest_analysis.resume_filename ? ` · ${p.latest_analysis.resume_filename}` : ''}{p.latest_analysis.jd_title ? ` · Role: ${p.latest_analysis.jd_title}` : ''}
                    </p>
                    {p.latest_analysis.explanation && (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', borderRadius: 8, padding: '10px 12px', lineHeight: 1.6, border: '1px solid var(--border)' }}>
                        {p.latest_analysis.explanation.slice(0, 350)}{p.latest_analysis.explanation.length > 350 ? '…' : ''}
                      </div>
                    )}
                  </>
                ) : <EmptyState icon={BarChart2} message="No resume analysis yet." />}
              </Card>

              {/* ATS score history */}
              <Card>
                <SectionHeader title="ATS Score History" icon={TrendingUp} accent="var(--amber)" />
                {resumeScores.length > 0 ? (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                    {resumeScores.map((s, i) => {
                      const isLatest = i === resumeScores.length - 1;
                      return (
                        <div key={i} style={{ flex: 1, textAlign: 'center', padding: '10px 8px', background: isLatest ? scoreBg(s.score) : 'var(--bg-surface-2)', borderRadius: 10, border: `1px solid ${isLatest ? scoreColor(s.score) + '40' : 'var(--border)'}` }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: scoreColor(s.score) }}>{s.score}%</div>
                          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>{fmtDate(s.analyzed_at)}</div>
                          {isLatest && <div style={{ fontSize: 9, fontWeight: 600, color: scoreColor(s.score), marginTop: 1 }}>Latest</div>}
                        </div>
                      );
                    })}
                  </div>
                ) : <EmptyState icon={TrendingUp} message="No score history yet." />}
              </Card>
            </div>

            <div>
              {/* Skills intelligence */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="Skills Intelligence" icon={Award} accent="var(--accent)" />
                {p.latest_analysis?.jd_title && (
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 12, marginTop: -6 }}>
                    Analyzed against role: <b style={{ color: 'var(--text-secondary)' }}>{p.latest_analysis.jd_title}</b>
                  </p>
                )}
                {[
                  { title: 'Profile Skills',        skills: safeSkills,    color: 'var(--accent)',  bg: 'var(--accent-light)' },
                  { title: 'Extracted from Resume', skills: safeExtracted, color: 'var(--green)',   bg: 'var(--green-light)' },
                  { title: 'Role-Matching Skills',  skills: safeMatching,  color: 'var(--purple)',  bg: 'var(--purple-light)' },
                ].filter(g => g.skills.length > 0).map(group => (
                  <div key={group.title} style={{ marginBottom: 12 }}>
                    <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>{group.title}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                      {group.skills.filter(Boolean).map(s => <Chip key={s} label={s} color={group.color} bg={group.bg} />)}
                    </div>
                  </div>
                ))}
                {!safeSkills.length && !safeExtracted.length && <EmptyState icon={Award} message="No skills data yet." />}
              </Card>

              {/* Skill gaps */}
              {safeMissing.length > 0 && (
                <Card style={{ marginBottom: 16 }}>
                  <SectionHeader title="Skill Gaps" icon={AlertTriangle} accent="var(--red)" count={safeMissing.length} />
                  <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                    {safeMissing.slice(0, 15).filter(Boolean).map(s => <Chip key={s} label={s} color="var(--red)" bg="var(--red-light)" />)}
                  </div>
                </Card>
              )}

              {/* Skill evolution */}
              {safeSkillEvo.length > 0 && (
                <Card>
                  <SectionHeader title="Skill Evolution" icon={TrendingUp} accent="var(--amber)" count={safeSkillEvo.length} />
                  {safeSkillEvo.map((snap, i) => (
                    <Collapsible
                      key={i}
                      title={`Analysis ${i + 1} — ${fmtDate(snap.date)}`}
                      badge={<ScoreBadge score={snap.score} size="sm" />}
                    >
                      <div style={{ marginBottom: 6 }}>
                        <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>Skills Present</p>
                        <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                          {(snap.skills || []).filter(Boolean).map(sk => <Chip key={sk} label={sk} color="var(--green)" bg="var(--green-light)" size="sm" />)}
                          {!(snap.skills || []).length && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</span>}
                        </div>
                      </div>
                      {(snap.missing || []).length > 0 && (
                        <div>
                          <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>Gaps at this Point</p>
                          <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                            {snap.missing.filter(Boolean).map(sk => <Chip key={sk} label={sk} color="var(--red)" bg="var(--red-light)" size="sm" />)}
                          </div>
                        </div>
                      )}
                    </Collapsible>
                  ))}
                </Card>
              )}
            </div>
          </div>

          {/* Certifications — full-width below grid */}
          <Card style={{ marginTop: 16 }}>
            <SectionHeader title="Certifications" icon={Award} accent="var(--amber)" count={certs.length || undefined} />
            {certs.length === 0 ? (
              <EmptyState icon={Award} message="No certificates uploaded by this employee yet." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {certs.map(c => {
                  const isPdf = (c.mime_type || '').includes('pdf');
                  const isImg = (c.mime_type || '').startsWith('image/');
                  const canPreview = isPdf || isImg;
                  return (
                    <div key={c._id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)', borderLeft: '3px solid var(--amber)' }}>
                      <Award size={16} style={{ color: 'var(--amber)', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{c.title}</p>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          {c.issued_by && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>by {c.issued_by}</span>}
                          {c.issue_date && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{c.issue_date}</span>}
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{c.original_filename}</span>
                          {!canPreview && <span style={{ fontSize: 10, color: 'var(--amber)', fontWeight: 600 }}>PDF/image preview only</span>}
                        </div>
                      </div>
                      {canPreview && (
                        <button
                          title="Preview in new tab"
                          onClick={async () => {
                            try {
                              const res = await axios.get(`/api/admin/certificates/${c._id}/preview`, { responseType: 'blob' });
                              const url = URL.createObjectURL(res.data);
                              const w = window.open(url, '_blank');
                              if (!w) toast.error('Pop-up blocked — allow pop-ups for this site');
                              setTimeout(() => URL.revokeObjectURL(url), 30000);
                            } catch { toast.error('Preview failed'); }
                          }}
                          style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-light)', border: '1px solid var(--accent)', borderRadius: 7, padding: '4px 10px', cursor: 'pointer', flexShrink: 0 }}
                        >
                          <Eye size={11} /> Preview
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          </>
        )}

        {/* ══════════════════════ LEARNING TAB ══════════════════════ */}
        {activeTab === 'learning' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              {/* Roadmap */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="Learning Roadmap" icon={Target} accent="var(--amber)" />
                {roadmap ? (
                  <>
                    <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>{roadmap.title || 'Active Roadmap'}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{completedSteps} / {roadmapSteps.length} milestones</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--amber)' }}>{roadmapPct}%</span>
                    </div>
                    <ProgressBar pct={roadmapPct} color="var(--amber)" height={8} />
                    <div style={{ marginTop: 14 }}>
                      {roadmapSteps.map((s, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                          {s.completed
                            ? <CheckCircle size={13} style={{ color: 'var(--green)', flexShrink: 0 }} />
                            : <Clock size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                          }
                          <span style={{ fontSize: 12, color: s.completed ? 'var(--green)' : 'var(--text-secondary)', textDecoration: s.completed ? 'line-through' : 'none', flex: 1 }}>{s.title}</span>
                          {s.completed && <span style={{ fontSize: 10, color: 'var(--green)', fontWeight: 600 }}>Done</span>}
                        </div>
                      ))}
                    </div>
                  </>
                ) : <EmptyState icon={Target} message="No roadmap assigned yet." />}
              </Card>

              {/* Learning assignments */}
              {safeAssignments.length > 0 && (
                <Card>
                  <SectionHeader title="Learning Assignments" icon={BookOpen} accent="var(--accent)" count={safeAssignments.length} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {safeAssignments.map((a, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', background: 'var(--bg-surface-2)', borderRadius: 8, border: '1px solid var(--border)' }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: a?.status === 'completed' ? 'var(--green)' : 'var(--amber)', background: a?.status === 'completed' ? 'var(--green-light)' : 'var(--amber-light)', padding: '2px 8px', borderRadius: 99, flexShrink: 0 }}>
                          {a?.status || 'pending'}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--text-primary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a?.title || '—'}</span>
                        {a?.score != null && <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(a.score), flexShrink: 0 }}>{Math.round(a.score)}%</span>}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>

            <div>
              {/* Learning velocity */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="Learning Velocity" icon={Zap} accent="var(--green)" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div style={{ textAlign: 'center', padding: '14px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: 'var(--amber)' }}>
                      {roadmapPct != null ? `${roadmapPct}%` : '—'}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>Roadmap Progress</div>
                  </div>
                  <div style={{ textAlign: 'center', padding: '14px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: 'var(--green)' }}>
                      {p.learning_velocity != null ? p.learning_velocity : '—'}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>Steps / Week</div>
                  </div>
                </div>
              </Card>

              {/* Stagnant skills */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="Stagnant Skill Gaps" icon={AlertTriangle} accent="var(--red)" count={safeStagnant.length || undefined} />
                {safeStagnant.length > 0 ? (
                  <>
                    <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
                      Persisted in gap reports across multiple analyses — requires targeted learning.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                      {safeStagnant.map(s => <Chip key={s} label={s} color="var(--red)" bg="var(--red-light)" />)}
                    </div>
                  </>
                ) : (
                  <EmptyState icon={AlertTriangle} message={safeAnalyses.length < 2 ? 'Requires 2+ resume analyses to detect patterns.' : 'No stagnant skill patterns detected.'} />
                )}
              </Card>

              {/* Recommended skills */}
              <Card>
                <SectionHeader title="Recommended Next Skills" icon={Star} accent="var(--purple)" count={safeRecommended.length || undefined} />
                {safeRecommended.length > 0 ? (
                  <>
                    <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
                      Priority skills from the latest role-fit analysis{p.latest_analysis?.jd_title ? ` for ${p.latest_analysis.jd_title}` : ''}.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                      {safeRecommended.map(s => <Chip key={s} label={s} color="var(--purple)" bg="var(--purple-light)" />)}
                    </div>
                  </>
                ) : (
                  <EmptyState icon={Star} message="Run a resume analysis to generate skill recommendations." />
                )}
              </Card>
            </div>
          </div>
        )}

        {/* ── Learning Intelligence additions (Phase 5/1/3) ── */}
        {activeTab === 'learning' && learningIntel && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>

            {/* Consistency Metrics */}
            {learningIntel.consistency && (
              <Card>
                <SectionHeader title="Learning Consistency" icon={Zap} accent="var(--green)" />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                  {[
                    { label: 'Streak', value: `${learningIntel.consistency.streak_days ?? 0}d`, color: learningIntel.consistency.streak_days >= 3 ? 'var(--green)' : 'var(--amber)' },
                    { label: 'Inactive', value: learningIntel.consistency.inactive_days >= 999 ? '—' : `${learningIntel.consistency.inactive_days}d`, color: learningIntel.consistency.inactive_days <= 7 ? 'var(--green)' : learningIntel.consistency.inactive_days <= 14 ? 'var(--amber)' : 'var(--red)' },
                    { label: 'Velocity (30d)', value: learningIntel.consistency.velocity_30d ?? 0, color: 'var(--accent)' },
                    { label: 'Engagement', value: learningIntel.consistency.engagement_score ?? 0, color: (learningIntel.consistency.engagement_score ?? 0) >= 60 ? 'var(--green)' : 'var(--amber)' },
                  ].map(m => (
                    <div key={m.label} style={{ textAlign: 'center', padding: '12px 8px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: m.color }}>{m.value}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{m.label}</div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 10, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 8 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Momentum: </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: learningIntel.consistency.momentum === 'improving' ? 'var(--green)' : learningIntel.consistency.momentum === 'inactive' ? 'var(--red)' : 'var(--amber)', textTransform: 'capitalize' }}>
                    {learningIntel.consistency.momentum ?? '—'}
                  </span>
                  {learningIntel.consistency.last_activity_at && (
                    <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 12 }}>
                      Last activity: {fmtDate(learningIntel.consistency.last_activity_at)}
                    </span>
                  )}
                </div>
              </Card>
            )}

            {/* Org Learning Paths */}
            {(learningIntel.paths || []).length > 0 ? (
              <Card>
                <SectionHeader title="Assigned Learning Paths" icon={Target} accent="var(--purple)" count={(learningIntel.paths || []).length} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(learningIntel.paths || []).map(lp => {
                    const prog     = lp.progress ?? 0;
                    const now      = new Date();
                    const deadline = lp.deadline ? new Date(lp.deadline) : null;
                    const isOverdue = deadline && deadline < now && lp.status !== 'completed';
                    const daysLeft  = deadline ? Math.ceil((deadline - now) / 86400000) : null;
                    const courses   = Array.isArray(lp.courses) ? lp.courses : [];
                    const done      = courses.filter(c => lp.item_completion?.[(c.title || '').toLowerCase().trim()] === true).length;

                    const sc   = lp.status === 'completed' ? 'var(--green)' : isOverdue ? 'var(--red)' : lp.status === 'in_progress' ? 'var(--accent)' : 'var(--amber)';
                    const scBg = lp.status === 'completed' ? 'var(--green-light)' : isOverdue ? 'var(--red-light)' : lp.status === 'in_progress' ? 'var(--accent-light)' : 'var(--amber-light)';
                    const statusLabel = lp.status === 'completed' ? 'Completed' : isOverdue ? 'Overdue' : lp.status === 'in_progress' ? 'In Progress' : 'Pending';

                    const priColor = lp.path_priority === 'high' ? 'var(--red)' : lp.path_priority === 'low' ? 'var(--green)' : 'var(--amber)';

                    return (
                      <div key={lp._id} style={{ padding: '12px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: `1px solid var(--border)`, borderLeft: `3px solid ${sc}` }}>
                        {/* Title row */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6, gap: 8 }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>
                              {lp.path_title || 'Learning Path'}
                            </p>
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 9, fontWeight: 700, color: sc, background: scBg, padding: '1px 7px', borderRadius: 99 }}>{statusLabel}</span>
                              {lp.path_category && <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--purple)', background: 'var(--purple-light)', padding: '1px 7px', borderRadius: 99, textTransform: 'capitalize' }}>{lp.path_category}</span>}
                              {lp.path_priority && <span style={{ fontSize: 9, fontWeight: 700, color: priColor, background: `${priColor}18`, padding: '1px 7px', borderRadius: 99, textTransform: 'capitalize' }}>{lp.path_priority} priority</span>}
                            </div>
                          </div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: sc, flexShrink: 0 }}>{prog}%</div>
                        </div>

                        {/* Progress bar */}
                        <div style={{ height: 5, background: 'var(--border)', borderRadius: 99, overflow: 'hidden', marginBottom: 8 }}>
                          <div style={{ height: '100%', width: `${prog}%`, background: sc, borderRadius: 99, transition: 'width 0.4s ease' }} />
                        </div>

                        {/* Meta row */}
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                          {courses.length > 0 && (
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle size={10} style={{ color: done >= courses.length && courses.length > 0 ? 'var(--green)' : 'var(--text-muted)' }} />
                              {done}/{courses.length} modules
                            </span>
                          )}
                          {lp.assigned_by_name && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Shield size={10} />
                              {lp.assigned_by_name}
                            </span>
                          )}
                          {deadline && (
                            <span style={{ fontSize: 11, fontWeight: isOverdue ? 700 : 400, color: isOverdue ? 'var(--red)' : daysLeft != null && daysLeft <= 7 ? 'var(--amber)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
                              <Clock size={10} />
                              {isOverdue
                                ? `Overdue · ${fmtDate(lp.deadline)}`
                                : daysLeft != null && daysLeft <= 7
                                  ? `${daysLeft}d left · ${fmtDate(lp.deadline)}`
                                  : `Due ${fmtDate(lp.deadline)}`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ) : (learningIntel !== null && (learningIntel.paths || []).length === 0) && (
              <Card>
                <SectionHeader title="Assigned Learning Paths" icon={Target} accent="var(--purple)" />
                <EmptyState icon={BookOpen} message="No learning paths assigned yet. Use 'Assign Learning' to get started." />
              </Card>
            )}

            {/* Admin-Assigned Courses */}
            {(() => {
              const courses = learningIntel.courseAssignments || [];
              if (courses.length === 0) return null;
              return (
                <Card>
                  <SectionHeader title="Assigned Courses" icon={BookOpen} accent="var(--accent)" count={courses.length} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {courses.map(c => {
                      const sc = c.status === 'completed' ? 'var(--green)' : c.status === 'overdue' ? 'var(--red)' : c.status === 'in_progress' ? 'var(--accent)' : 'var(--amber)';
                      const label = c.status === 'completed' ? 'Completed' : c.status === 'overdue' ? 'Overdue' : c.status === 'in_progress' ? 'In Progress' : 'Pending';
                      return (
                        <div key={c.id} style={{ padding: '10px 14px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)', borderLeft: `3px solid ${sc}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</p>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                              <span style={{ fontSize: 9, fontWeight: 700, color: sc, background: `${sc}22`, padding: '1px 7px', borderRadius: 99 }}>{label}</span>
                              {c.category && <span style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'capitalize' }}>{c.category}</span>}
                              {c.admin_name && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>by {c.admin_name}</span>}
                              {c.deadline && <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 4 }}>Due {fmtDate(c.deadline)}</span>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, flexShrink: 0 }}>
                            <span style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 800, color: sc }}>{c.progress ?? 0}%</span>
                            <div style={{ width: 60, height: 4, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${c.progress ?? 0}%`, background: sc, borderRadius: 99 }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })()}

            {/* AI Recommendations */}
            {learningIntel.recommendations && (learningIntel.recommendations.recommendations || []).length > 0 && (
              <Card>
                <SectionHeader title="AI Learning Recommendations" icon={Brain} accent="var(--purple)"
                  count={(learningIntel.recommendations.recommendations || []).length} />
                <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 10 }}>
                  Based on skill gaps, exam performance, and readiness components.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {(learningIntel.recommendations.recommendations || []).slice(0, 6).map((rec, i) => {
                    const prioColor = rec.priority === 'high' ? 'var(--red)' : rec.priority === 'medium' ? 'var(--amber)' : 'var(--green)';
                    const prioBg    = rec.priority === 'high' ? 'var(--red-light)' : rec.priority === 'medium' ? 'var(--amber-light)' : 'var(--green-light)';
                    return (
                      <div key={i} style={{ padding: '9px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', flex: 1, marginRight: 8 }}>{rec.title}</span>
                          <span style={{ fontSize: 9, fontWeight: 700, color: prioColor, background: prioBg, padding: '2px 7px', borderRadius: 99, flexShrink: 0, textTransform: 'capitalize' }}>{rec.priority}</span>
                        </div>
                        <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{rec.reason}</p>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* ══════════════════════ ASSESSMENTS TAB ══════════════════════ */}
        {activeTab === 'assessments' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Summary row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              {[
                { label: 'Assigned',  value: safeExamAssign.length,                                             color: 'var(--purple)' },
                { label: 'Completed', value: completedExams,                                                    color: 'var(--green)' },
                { label: 'Pending',   value: safeExamAssign.filter(e => e?.status === 'pending').length,        color: 'var(--amber)' },
                { label: 'Overdue',   value: overdueExams,                                                      color: overdueExams > 0 ? 'var(--red)' : 'var(--text-muted)' },
              ].map(s => (
                <Card key={s.label} style={{ textAlign: 'center', padding: '14px 16px' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{s.label}</div>
                </Card>
              ))}
            </div>

            {/* Assignments table */}
            <Card>
              <SectionHeader title="Company Exam Assignments" icon={BookOpen} accent="var(--purple)" count={safeExamAssign.length || undefined} />
              {safeExamAssign.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-surface-2)', borderBottom: '1px solid var(--border)' }}>
                        {['Exam', 'Topic', 'Assigned', 'Deadline', 'Submitted', 'Score', 'Status'].map(h => (
                          <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {safeExamAssign.map((ea, i) => {
                        const stCfg = {
                          completed: { color: 'var(--green)', bg: 'var(--green-light)', label: 'Done' },
                          overdue:   { color: 'var(--red)',   bg: 'var(--red-light)',   label: 'Overdue' },
                          pending:   { color: 'var(--amber)', bg: 'var(--amber-light)', label: 'Pending' },
                        }[ea?.status] || { color: 'var(--text-muted)', bg: 'var(--bg-surface-2)', label: ea?.status || '—' };
                        return (
                          <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '10px 12px', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{ea?.exam_title || 'Exam'}</td>
                            <td style={{ padding: '10px 12px', fontSize: 11, color: 'var(--text-muted)' }}>{ea?.exam_topic || '—'}</td>
                            <td style={{ padding: '10px 12px', fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{fmtDate(ea?.assigned_at)}</td>
                            <td style={{ padding: '10px 12px', fontSize: 11, color: ea?.status === 'overdue' ? 'var(--red)' : 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{ea?.deadline ? fmtDate(ea.deadline) : '—'}</td>
                            <td style={{ padding: '10px 12px', fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{ea?.submitted_at ? fmtDate(ea.submitted_at) : '—'}</td>
                            <td style={{ padding: '10px 12px' }}>{ea?.score != null ? <ScoreBadge score={ea.score} size="sm" /> : <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</span>}</td>
                            <td style={{ padding: '10px 12px' }}>
                              <span style={{ fontSize: 10, fontWeight: 700, color: stCfg.color, background: stCfg.bg, padding: '2px 9px', borderRadius: 99 }}>{stCfg.label}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState icon={BookOpen} message="No exams assigned yet." />}
            </Card>

          </div>
        )}

        {/* ══════════════════════ INTERVIEWS TAB ══════════════════════ */}
        {activeTab === 'interviews' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {safeInterviews.length === 0 ? (
              <Card><EmptyState icon={Activity} message="No interviews completed yet." /></Card>
            ) : safeInterviews.map((iv, i) => {
              const fr       = iv?.final_report || {};
              const score    = iv?.score ?? fr?.average_score ?? null;
              const strengths  = Array.isArray(fr.strengths)      ? fr.strengths      : [];
              const weaknesses = Array.isArray(fr.weaknesses)     ? fr.weaknesses     : [];
              const recs       = Array.isArray(fr.recommendations) ? fr.recommendations : [];
              return (
                <Card key={i}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
                    <div>
                      <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>{iv?.role || iv?.job_role || 'AI Interview'}</p>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {fmtDate(iv?.created_at)} · {iv?.interview_type || 'general'} · {iv?.questions_asked || fr?.questions_asked || 0} questions
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                      <ScoreBadge score={score} size="lg" />
                      {fr.readiness_label && (
                        <span style={{ fontSize: 10, fontWeight: 600, color: scoreColor(score || 0), background: scoreBg(score || 0), padding: '2px 8px', borderRadius: 99 }}>
                          {fr.readiness_label}
                        </span>
                      )}
                    </div>
                  </div>
                  {score != null && <div style={{ marginBottom: 14 }}><ProgressBar pct={score} color={scoreColor(score)} height={5} /></div>}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                    <div style={{ background: 'var(--green-light)', borderRadius: 10, padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 8 }}>
                        <ThumbsUp size={11} style={{ color: 'var(--green)' }} />
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--green)' }}>Strengths</span>
                      </div>
                      {strengths.length > 0
                        ? strengths.slice(0, 5).map((s, j) => <p key={j} style={{ fontSize: 11, color: 'var(--green)', marginBottom: 3, paddingLeft: 8, borderLeft: '2px solid var(--green)' }}>{s}</p>)
                        : <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</p>}
                    </div>
                    <div style={{ background: 'var(--red-light)', borderRadius: 10, padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 8 }}>
                        <ThumbsDown size={11} style={{ color: 'var(--red)' }} />
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--red)' }}>Areas to Improve</span>
                      </div>
                      {weaknesses.length > 0
                        ? weaknesses.slice(0, 5).map((w, j) => <p key={j} style={{ fontSize: 11, color: 'var(--red)', marginBottom: 3, paddingLeft: 8, borderLeft: '2px solid var(--red)' }}>{w}</p>)
                        : <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</p>}
                    </div>
                    <div style={{ background: 'var(--purple-light)', borderRadius: 10, padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 8 }}>
                        <MessageSquare size={11} style={{ color: 'var(--purple)' }} />
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--purple)' }}>Recommendations</span>
                      </div>
                      {recs.length > 0
                        ? recs.slice(0, 4).map((r, j) => <p key={j} style={{ fontSize: 11, color: 'var(--purple)', marginBottom: 3, paddingLeft: 8, borderLeft: '2px solid var(--purple)' }}>{r}</p>)
                        : <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</p>}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* ══════════════════════ PERFORMANCE TAB ══════════════════════ */}
        {activeTab === 'performance' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              {/* Composite readiness */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="AI Readiness Score" icon={Target} accent="var(--purple)" />
                {readiness.score != null ? (
                  <>
                    <div style={{ textAlign: 'center', padding: '16px 0 12px' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 52, fontWeight: 800, color: scoreColor(readiness.score), lineHeight: 1 }}>
                        {Math.round(readiness.score)}%
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: scoreColor(readiness.score), marginTop: 6 }}>{readiness.label}</div>
                    </div>
                    <ProgressBar pct={readiness.score} color={scoreColor(readiness.score)} height={10} />
                    <div style={{ marginTop: 16 }}>
                      {(readiness.components || []).map(c => (
                        <div key={c.label} style={{ marginBottom: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{c.label} <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>({c.weight}%)</span></span>
                            <ScoreBadge score={c.score} size="sm" />
                          </div>
                          <ProgressBar pct={c.score} color={scoreColor(c.score)} height={5} />
                        </div>
                      ))}
                    </div>
                  </>
                ) : <EmptyState icon={Target} message="Score builds from resume, interviews, exams, and roadmap." />}
              </Card>

              {/* Interview performance */}
              {safeInterviews.length > 0 && (() => {
                const scores   = safeInterviews.map(iv => iv?.score ?? iv?.final_report?.average_score).filter(s => s != null);
                const avg      = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
                const best     = scores.length ? Math.round(Math.max(...scores)) : null;
                const latestFr = safeInterviews[0]?.final_report || {};
                return (
                  <Card>
                    <SectionHeader title="Interview Performance" icon={Activity} accent="var(--green)" />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
                      {[
                        { label: 'Avg Score', value: avg != null ? `${avg}%` : '—',   color: 'var(--green)'  },
                        { label: 'Best Score', value: best != null ? `${best}%` : '—', color: 'var(--green)'  },
                        { label: 'Sessions',   value: safeInterviews.length,            color: 'var(--purple)' },
                      ].map(m => (
                        <div key={m.label} style={{ padding: '10px 8px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)', textAlign: 'center' }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: m.color }}>{m.value}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{m.label}</div>
                        </div>
                      ))}
                    </div>
                    {latestFr.readiness_label && (
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Latest: <strong style={{ color: scoreColor(safeInterviews[0]?.score || 0) }}>{latestFr.readiness_label}</strong>
                      </p>
                    )}
                  </Card>
                );
              })()}
            </div>

            <div>
              {/* Performance metrics */}
              <Card style={{ marginBottom: 16 }}>
                <SectionHeader title="Performance Metrics" icon={Shield} accent="var(--accent)" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                  {[
                    { label: 'Consistency Score', value: p.consistency_score, note: 'Resume score trend', color: 'var(--accent)'  },
                    { label: 'Discipline Score',  value: p.discipline_score,  note: 'Exams + roadmap',   color: 'var(--purple)' },
                  ].map(m => (
                    <div key={m.label} style={{ padding: '14px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', textAlign: 'center' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, color: m.value != null ? m.color : 'var(--text-muted)', marginBottom: 3 }}>
                        {m.value != null ? `${m.value}%` : '—'}
                      </div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 2 }}>{m.label}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{m.note}</div>
                    </div>
                  ))}
                </div>
                {p.consistency_score != null && (
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Consistency</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>{p.consistency_score}%</span>
                    </div>
                    <ProgressBar pct={p.consistency_score} color="var(--accent)" height={5} />
                  </div>
                )}
                {p.discipline_score != null && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Discipline</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--purple)' }}>{p.discipline_score}%</span>
                    </div>
                    <ProgressBar pct={p.discipline_score} color="var(--purple)" height={5} />
                  </div>
                )}
                {p.consistency_score == null && p.discipline_score == null && (
                  <EmptyState icon={Brain} message="Metrics compute once resume, exam, and roadmap data is available." />
                )}
              </Card>

              {/* Exam performance */}
              {safeExamAssign.length > 0 && (() => {
                const doneExams    = safeExamAssign.filter(e => e?.status === 'completed' && e?.score != null);
                const examScoreVals = doneExams.map(e => e.score);
                const avgExam      = examScoreVals.length ? Math.round(examScoreVals.reduce((a, b) => a + b, 0) / examScoreVals.length) : null;
                const completion   = safeExamAssign.length ? Math.round(completedExams / safeExamAssign.length * 100) : 0;
                return (
                  <Card>
                    <SectionHeader title="Assessment Performance" icon={Award} accent="var(--amber)" />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
                      {[
                        { label: 'Avg Score',  value: avgExam != null ? `${avgExam}%` : '—', color: 'var(--amber)' },
                        { label: 'Completion', value: `${completion}%`,                        color: 'var(--green)' },
                        { label: 'Overdue',    value: overdueExams,                            color: overdueExams > 0 ? 'var(--red)' : 'var(--text-muted)' },
                      ].map(m => (
                        <div key={m.label} style={{ padding: '10px 8px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)', textAlign: 'center' }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: m.color }}>{m.value}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{m.label}</div>
                        </div>
                      ))}
                    </div>
                    <ProgressBar pct={completion} color="var(--green)" height={5} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{completedExams} completed</span>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{safeExamAssign.length - completedExams} remaining</span>
                    </div>
                  </Card>
                );
              })()}
            </div>
          </div>
        )}

        {/* ══════════════════════ READINESS INTEL TAB ══════════════════════ */}
        {activeTab === 'readiness-intel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {intelLoad ? (
              <Card><div style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)', fontSize: 13 }}>Loading intelligence data…</div></Card>
            ) : !intel?.readiness ? (
              <Card><EmptyState icon={Target} message="Readiness data unavailable. Compute readiness first." /></Card>
            ) : (() => {
              const r = intel.readiness;
              const score = r.composite_score ?? r.score ?? null;
              const comps = r.components || {};
              const history = Array.isArray(r.history) ? r.history : [];
              const compList = Object.entries(comps).map(([k, v]) => ({
                label: k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
                score: typeof v === 'object' ? (v.score ?? v) : v,
                weight: typeof v === 'object' ? (v.weight ?? null) : null,
              }));
              return (
                <>
                  <Card>
                    <SectionHeader title="Composite Readiness Score" icon={Target} accent="var(--purple)" />
                    <div style={{ textAlign: 'center', padding: '20px 0 14px' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 64, fontWeight: 800, color: score != null ? scoreColor(score) : 'var(--text-muted)', lineHeight: 1 }}>
                        {score != null ? `${Math.round(score)}%` : '—'}
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: score != null ? scoreColor(score) : 'var(--text-muted)', marginTop: 8 }}>
                        {r.readiness_level || r.level || '—'}
                      </div>
                      {r.computed_at && (
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                          Computed {fmtDate(r.computed_at)} {r.cached ? '· cached' : '· fresh'}
                        </div>
                      )}
                    </div>
                    {score != null && <ProgressBar pct={score} color={scoreColor(score)} height={12} />}
                  </Card>

                  {compList.length > 0 && (
                    <Card>
                      <SectionHeader title="Score Components" icon={Shield} accent="var(--accent)" />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {compList.map(c => (
                          <div key={c.label}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                              <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                                {c.label}
                                {c.weight != null && <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 6 }}>({c.weight}% weight)</span>}
                              </span>
                              <ScoreBadge score={c.score} size="sm" />
                            </div>
                            <ProgressBar pct={c.score ?? 0} color={scoreColor(c.score ?? 0)} height={6} />
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}

                  {history.length > 0 && (
                    <Card>
                      <SectionHeader title="Readiness History" icon={TrendingUp} accent="var(--green)" count={history.length} />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {[...history].reverse().map((h, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                            <div style={{ width: 8, height: 8, borderRadius: '50%', background: scoreColor(h.score ?? 0), flexShrink: 0 }} />
                            <div style={{ flex: 1 }}>
                              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{h.level || '—'}</span>
                              <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 8 }}>{fmtDate(h.timestamp)}</span>
                            </div>
                            <ScoreBadge score={h.score} size="sm" />
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* ══════════════════════ SKILL EVOLUTION TAB ══════════════════════ */}
        {activeTab === 'skill-evo' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {intelLoad ? (
              <Card><div style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)', fontSize: 13 }}>Loading skill data…</div></Card>
            ) : !intel?.skills ? (
              <Card><EmptyState icon={Cpu} message="Skill evolution unavailable. Upload at least two resumes to track growth." /></Card>
            ) : (() => {
              const s = intel.skills;
              const growth = s.skill_growth || {};
              const trend = Array.isArray(s.mastery_trend) ? s.mastery_trend : [];
              return (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                    {[
                      { label: 'Learning Velocity', value: s.learning_velocity != null ? `${s.learning_velocity > 0 ? '+' : ''}${s.learning_velocity}%` : '—', color: s.learning_velocity > 0 ? 'var(--green)' : s.learning_velocity < 0 ? 'var(--red)' : 'var(--text-muted)' },
                      { label: 'Engagement',        value: s.engagement_score != null ? `${s.engagement_score}%` : '—',  color: 'var(--purple)' },
                      { label: 'Adaptability',      value: s.adaptability_score != null ? `${s.adaptability_score}%` : '—', color: 'var(--amber)' },
                      { label: 'Net Skill Gain',    value: growth.net_gain != null ? (growth.net_gain > 0 ? `+${growth.net_gain}` : growth.net_gain) : '—', color: growth.net_gain > 0 ? 'var(--green)' : 'var(--red)' },
                    ].map(m => (
                      <div key={m.label} style={{ padding: '12px 8px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', textAlign: 'center' }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: m.color }}>{m.value}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{m.label}</div>
                      </div>
                    ))}
                  </div>

                  {(growth.gained?.length > 0 || growth.lost?.length > 0 || growth.maintained?.length > 0) && (
                    <Card>
                      <SectionHeader title="Skill Growth Analysis" icon={TrendingUp} accent="var(--green)" />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                        {[
                          { label: 'Gained',     items: growth.gained     || [], color: 'var(--green)',  bg: 'var(--green-light)'  },
                          { label: 'Maintained', items: growth.maintained || [], color: 'var(--purple)', bg: 'var(--purple-light)' },
                          { label: 'Lost',       items: growth.lost       || [], color: 'var(--red)',    bg: 'var(--red-light)'    },
                        ].map(col => (
                          <div key={col.label}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: col.color, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{col.label} ({col.items.length})</div>
                            {col.items.length === 0 ? (
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>None</div>
                            ) : col.items.map(sk => (
                              <div key={sk} style={{ fontSize: 11, padding: '3px 8px', marginBottom: 4, background: col.bg, color: col.color, borderRadius: 6, fontWeight: 600 }}>{sk}</div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}

                  {s.emerging_skills?.length > 0 && (
                    <Card>
                      <SectionHeader title="Emerging Skills" icon={Zap} accent="var(--amber)" count={s.emerging_skills.length} />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {s.emerging_skills.map(sk => (
                          <span key={sk} style={{ fontSize: 12, padding: '4px 12px', background: 'var(--amber-light)', color: 'var(--amber)', borderRadius: 99, fontWeight: 700, border: '1px solid var(--border-md)' }}>{sk}</span>
                        ))}
                      </div>
                    </Card>
                  )}

                  {s.stagnant_skills?.length > 0 && (
                    <Card>
                      <SectionHeader title="Persistently Missing Skills" icon={AlertTriangle} accent="var(--red)" count={s.stagnant_skills.length} />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {s.stagnant_skills.map(sk => (
                          <span key={sk} style={{ fontSize: 12, padding: '4px 12px', background: 'var(--red-light)', color: 'var(--red)', borderRadius: 99, fontWeight: 600, border: '1px solid var(--border-md)' }}>{sk}</span>
                        ))}
                      </div>
                    </Card>
                  )}

                  {trend.length > 1 && (
                    <Card>
                      <SectionHeader title="Mastery Score Trend" icon={Activity} accent="var(--accent)" />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {trend.map((t, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: 10, color: 'var(--text-muted)', width: 72, flexShrink: 0 }}>{t.date}</span>
                            <div style={{ flex: 1 }}>
                              <ProgressBar pct={t.score ?? 0} color={scoreColor(t.score ?? 0)} height={8} />
                            </div>
                            <ScoreBadge score={t.score} size="sm" />
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}

                  {s.discipline_score != null && (
                    <Card>
                      <SectionHeader title="Discipline & Engagement" icon={Shield} accent="var(--purple)" />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        {[
                          { label: 'Discipline Score', value: s.discipline_score, color: 'var(--purple)' },
                          { label: 'Engagement Score', value: s.engagement_score, color: 'var(--purple)' },
                        ].map(m => (
                          <div key={m.label} style={{ padding: '14px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', textAlign: 'center' }}>
                            <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: m.value != null ? m.color : 'var(--text-muted)' }}>{m.value != null ? `${m.value}%` : '—'}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{m.label}</div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* ══════════════════════ TIMELINE TAB ══════════════════════ */}
        {activeTab === 'timeline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {intelLoad ? (
              <Card><div style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)', fontSize: 13 }}>Loading timeline…</div></Card>
            ) : !intel?.timeline?.events?.length ? (
              <Card><EmptyState icon={Calendar} message="No timeline events yet. Activity appears as the candidate engages with the platform." /></Card>
            ) : (
              <Card>
                <SectionHeader title="Career Intelligence Timeline" icon={Calendar} accent="var(--purple)" count={intel.timeline.events.length} />
                <div style={{ position: 'relative', paddingLeft: 28 }}>
                  <div style={{ position: 'absolute', left: 10, top: 0, bottom: 0, width: 2, background: 'var(--border)', borderRadius: 2 }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                    {intel.timeline.events.map((ev, i) => {
                      const iconMap = { resume: FileText, interview: Activity, exam: Award, roadmap: BookOpen, readiness: Target, skill: Zap };
                      const EvIcon = iconMap[ev?.event_type?.split('_')[0]] || Activity;
                      const colorMap = { resume: 'var(--purple)', interview: 'var(--green)', exam: 'var(--amber)', roadmap: 'var(--purple)', readiness: 'var(--accent)', skill: 'var(--amber)' };
                      const evColor = colorMap[ev?.event_type?.split('_')[0]] || 'var(--purple)';
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 14, paddingBottom: i < intel.timeline.events.length - 1 ? 18 : 0 }}>
                          <div style={{ width: 22, height: 22, borderRadius: '50%', background: evColor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginLeft: -11, marginTop: 2, zIndex: 1, position: 'relative' }}>
                            <EvIcon size={11} color="#fff" />
                          </div>
                          <div style={{ flex: 1, padding: '8px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                              <div>
                                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{ev?.title || ev?.event_type || 'Event'}</p>
                                {ev?.description && <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 0 }}>{ev.description}</p>}
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                                {ev?.score != null && <ScoreBadge score={ev.score} size="sm" />}
                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(ev?.timestamp)}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* ══════════════════════ RISK TAB ══════════════════════ */}
        {activeTab === 'risk' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {intelLoad ? (
              <Card><div style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)', fontSize: 13 }}>Analyzing risk signals…</div></Card>
            ) : (() => {
              const r = intel?.readiness || {};
              const s = intel?.skills || {};
              const tl = intel?.timeline || {};
              const score = r.composite_score ?? r.score ?? null;
              const vel = s.learning_velocity;
              const stagnantCount = (s.stagnant_skills || []).length;
              const lastActivity = tl.events?.[0]?.timestamp;
              const daysSinceActivity = lastActivity ? Math.floor((Date.now() - new Date(lastActivity)) / 86400000) : null;

              const risks = [
                {
                  id: 'readiness',
                  title: 'Readiness Score',
                  value: score != null ? `${Math.round(score)}%` : '—',
                  level: score == null ? 'unknown' : score < 40 ? 'critical' : score < 61 ? 'warning' : 'good',
                  detail: score == null ? 'No readiness data. Compute first.' : score < 40 ? 'Below deployment threshold. Immediate coaching needed.' : score < 61 ? 'Close to deployment-ready — targeted coaching can close the gap.' : 'On track for deployment.',
                },
                {
                  id: 'velocity',
                  title: 'Learning Velocity',
                  value: vel != null ? `${vel > 0 ? '+' : ''}${vel}% per analysis` : '—',
                  level: vel == null ? 'unknown' : vel < -5 ? 'critical' : vel < 0 ? 'warning' : vel === 0 ? 'warning' : 'good',
                  detail: vel == null ? 'No multi-resume data to compute trend.' : vel < 0 ? 'Score is declining across resume submissions.' : vel === 0 ? 'No measurable improvement between submissions.' : 'Positive learning trajectory.',
                },
                {
                  id: 'stagnation',
                  title: 'Skill Stagnation',
                  value: stagnantCount > 0 ? `${stagnantCount} persistent gaps` : 'None',
                  level: stagnantCount >= 4 ? 'critical' : stagnantCount >= 2 ? 'warning' : 'good',
                  detail: stagnantCount === 0 ? 'No recurring skill gaps detected.' : `${stagnantCount} skills persistently missing across resume uploads.`,
                },
                {
                  id: 'inactivity',
                  title: 'Inactivity Risk',
                  value: daysSinceActivity != null ? `${daysSinceActivity}d since last activity` : '—',
                  level: daysSinceActivity == null ? 'unknown' : daysSinceActivity > 30 ? 'critical' : daysSinceActivity > 14 ? 'warning' : 'good',
                  detail: daysSinceActivity == null ? 'No recorded activity.' : daysSinceActivity > 30 ? 'Candidate has been inactive for over a month.' : daysSinceActivity > 14 ? 'Low engagement in the past two weeks.' : 'Recently active.',
                },
              ];

              const riskColors = { critical: 'var(--red)', warning: 'var(--amber)', good: 'var(--green)', unknown: 'var(--text-muted)' };
              const riskBg     = { critical: 'var(--red-light)', warning: 'var(--amber-light)', good: 'var(--green-light)', unknown: 'var(--bg-surface-2)' };
              const riskLabel  = { critical: 'Critical', warning: 'Warning', good: 'Good', unknown: 'No Data' };

              const critCount = risks.filter(r => r.level === 'critical').length;
              const warnCount = risks.filter(r => r.level === 'warning').length;

              return (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                    {[
                      { label: 'Critical Signals', value: critCount, color: critCount > 0 ? 'var(--red)' : 'var(--green)' },
                      { label: 'Warnings',          value: warnCount, color: warnCount > 0 ? 'var(--amber)' : 'var(--green)' },
                      { label: 'Overall Risk',       value: critCount > 0 ? 'High' : warnCount > 1 ? 'Medium' : 'Low', color: critCount > 0 ? 'var(--red)' : warnCount > 1 ? 'var(--amber)' : 'var(--green)' },
                    ].map(m => (
                      <div key={m.label} style={{ padding: '12px 8px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', textAlign: 'center' }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: m.color }}>{m.value}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{m.label}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {risks.map(risk => (
                      <div key={risk.id} style={{ padding: '14px 16px', background: riskBg[risk.level], borderRadius: 12, border: `1px solid ${riskColors[risk.level]}40` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{ width: 8, height: 8, borderRadius: '50%', background: riskColors[risk.level], flexShrink: 0 }} />
                            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{risk.title}</span>
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: riskColors[risk.level], padding: '2px 9px', background: `${riskColors[risk.level]}20`, borderRadius: 99 }}>
                            {riskLabel[risk.level]}
                          </span>
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: riskColors[risk.level], marginBottom: 4 }}>{risk.value}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{risk.detail}</div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* ══════════════════════ AI COACHING TAB ══════════════════════ */}
        {activeTab === 'ai-recs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {intelLoad ? (
              <Card><div style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)', fontSize: 13 }}>Generating coaching insights…</div></Card>
            ) : (() => {
              const rRecs  = intel?.readiness?.recommendations || [];
              const sRecs  = intel?.skills?.recommendations    || [];
              const allRecs = [...rRecs, ...sRecs];

              const score = intel?.readiness?.composite_score ?? intel?.readiness?.score ?? null;
              const vel   = intel?.skills?.learning_velocity;
              const stagnant = intel?.skills?.stagnant_skills || [];
              const emerging = intel?.skills?.emerging_skills || [];

              const autoRecs = [];
              if (score != null && score < 61) autoRecs.push({ type: 'readiness', priority: 'high', text: `Readiness score (${Math.round(score)}%) is below the deployment threshold of 61%. Focus on weak component scores.` });
              if (vel != null && vel < 0)      autoRecs.push({ type: 'velocity',  priority: 'high', text: `Learning velocity is ${vel}% (declining). Resume submissions are showing regression — review skill gap analysis.` });
              if (stagnant.length >= 3)        autoRecs.push({ type: 'skills',    priority: 'medium', text: `${stagnant.length} skills have been persistently missing: ${stagnant.slice(0,3).join(', ')}. Assign targeted learning resources.` });
              if (emerging.length > 0)         autoRecs.push({ type: 'emerging',  priority: 'low',    text: `${emerging.length} new skills detected: ${emerging.slice(0,3).join(', ')}. Positive signal — reinforce with project assignments.` });

              const combined = [...allRecs.map(r => ({ type: 'ai', priority: 'medium', text: typeof r === 'string' ? r : r.text || r.recommendation || JSON.stringify(r) })), ...autoRecs];

              const priorityOrder = { high: 0, medium: 1, low: 2 };
              combined.sort((a, b) => (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1));

              const priorityColor = { high: 'var(--red)', medium: 'var(--amber)', low: 'var(--green)' };
              const priorityBg    = { high: 'var(--red-light)', medium: 'var(--amber-light)', low: 'var(--green-light)' };

              return combined.length === 0 ? (
                <Card><EmptyState icon={Brain} message="No coaching recommendations generated yet. More platform activity produces richer insights." /></Card>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                    {['high', 'medium', 'low'].map(p => {
                      const cnt = combined.filter(r => r.priority === p).length;
                      return (
                        <div key={p} style={{ padding: '12px 8px', background: priorityBg[p], borderRadius: 10, border: `1px solid ${priorityColor[p]}30`, textAlign: 'center' }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: priorityColor[p] }}>{cnt}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3, textTransform: 'capitalize' }}>{p} Priority</div>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {combined.map((rec, i) => (
                      <div key={i} style={{ padding: '14px 16px', background: 'var(--bg-surface-2)', borderRadius: 12, border: `1px solid ${priorityColor[rec.priority] || 'var(--border)'}30`, borderLeft: `4px solid ${priorityColor[rec.priority] || 'var(--border)'}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Brain size={14} style={{ color: priorityColor[rec.priority] || 'var(--text-muted)' }} />
                            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{rec.type}</span>
                          </div>
                          <span style={{ fontSize: 10, fontWeight: 700, color: priorityColor[rec.priority], padding: '2px 9px', background: priorityBg[rec.priority] || 'var(--bg-surface)', borderRadius: 99 }}>
                            {rec.priority} priority
                          </span>
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.6, margin: 0 }}>{rec.text}</p>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        )}

      </div>

      {/* ── Assignment Modal ── */}
      {assignModal.open && (() => {
        const missingSkills = safeMissing.slice(0, 8);
        const hasSkillGaps  = missingSkills.length > 0;

        const COURSE_TEMPLATES = [
          { suffix: 'Essentials',         category: 'upskilling'    },
          { suffix: 'Fundamentals',        category: 'course'        },
          { suffix: 'Certification Prep',  category: 'certification' },
        ];

        const skillSuggestions = hasSkillGaps
          ? missingSkills.flatMap(skill =>
              COURSE_TEMPLATES.slice(0, missingSkills.length <= 3 ? 3 : 1).map(t => ({
                title:    `${skill} ${t.suffix}`,
                category: t.category,
                skill,
              }))
            ).slice(0, 9)
          : [];

        const tabs = [
          ...(hasSkillGaps ? [{ id: 'suggestion', label: 'Skill Gap Courses' }] : []),
          { id: 'path',   label: 'Learning Path'   },
          { id: 'course', label: 'Custom Course'   },
        ];

        return (
          <div style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(5px)',
            zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 20,
          }}
            onClick={e => { if (e.target === e.currentTarget) setAssignModal(m => ({ ...m, open: false })); }}
          >
            <div className="pf-scale-in" style={{
              background: 'var(--bg-surface)', borderRadius: 18,
              border: '1px solid var(--border)',
              boxShadow: '0 24px 64px rgba(0,0,0,0.22)',
              width: '100%', maxWidth: 540,
              overflow: 'hidden',
              display: 'flex', flexDirection: 'column',
              maxHeight: '90vh',
            }}>

              {/* Header */}
              <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent), var(--purple))', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15, flexShrink: 0 }}>
                      {initials}
                    </div>
                    <div>
                      <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>
                        Assign Learning
                      </p>
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {p.full_name || 'Employee'}{p.employee_id ? ` · ${p.employee_id}` : ''}{p.role ? ` · ${p.role}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setAssignModal(m => ({ ...m, open: false }))}
                    style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', cursor: 'pointer', color: 'var(--text-muted)', padding: '4px 8px', borderRadius: 7, fontSize: 13, lineHeight: 1 }}
                  >✕</button>
                </div>

                {/* Skill gap context strip */}
                {hasSkillGaps && (
                  <div style={{ marginTop: 14, padding: '10px 14px', background: 'var(--accent-light)', borderRadius: 10, border: '1px solid rgba(37,99,235,0.1)', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', marginBottom: 5 }}>
                        {missingSkills.length} skill gap{missingSkills.length > 1 ? 's' : ''} detected
                      </p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {missingSkills.slice(0, 6).map(s => (
                          <span key={s} style={{ fontSize: 10, fontWeight: 600, color: 'var(--accent)', background: 'var(--bg-surface)', padding: '2px 8px', borderRadius: 99, border: '1px solid var(--border)' }}>{s}</span>
                        ))}
                        {missingSkills.length > 6 && (
                          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', padding: '2px 8px' }}>+{missingSkills.length - 6} more</span>
                        )}
                      </div>
                    </div>
                    {readiness?.score != null && (
                      <div style={{ textAlign: 'center', flexShrink: 0, padding: '4px 12px', background: 'var(--bg-surface)', borderRadius: 10, border: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 18, fontWeight: 800, color: scoreColor(readiness.score), fontFamily: 'var(--font-display)', lineHeight: 1 }}>{Math.round(readiness.score)}%</div>
                        <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>Readiness</div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Mode tabs */}
              <div style={{ display: 'flex', gap: 0, padding: '0 24px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
                {tabs.map(tab => (
                  <button key={tab.id}
                    onClick={() => setAssignModal(m => ({ ...m, mode: tab.id, result: null }))}
                    style={{
                      padding: '11px 16px', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600,
                      fontFamily: 'var(--font-body)',
                      borderBottom: assignModal.mode === tab.id ? '2px solid var(--accent)' : '2px solid transparent',
                      color: assignModal.mode === tab.id ? 'var(--accent)' : 'var(--text-muted)',
                      background: 'none', transition: 'color 0.15s',
                    }}
                  >{tab.label}</button>
                ))}
              </div>

              {/* Scrollable form body */}
              <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', flex: 1 }}>

                {/* ── SKILL GAP SUGGESTIONS TAB ── */}
                {assignModal.mode === 'suggestion' && (
                  <>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2 }}>
                      Select a course to assign to <strong>{p.full_name || 'this employee'}</strong>, then set a deadline.
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {skillSuggestions.map((s, i) => {
                        const isSelected = assignModal.courseTitle === s.title && assignModal.courseCategory === s.category;
                        return (
                          <button key={i}
                            onClick={() => setAssignModal(m => ({ ...m, courseTitle: s.title, courseCategory: s.category, result: null }))}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 12,
                              padding: '11px 14px', borderRadius: 10, textAlign: 'left', cursor: 'pointer',
                              background: isSelected ? 'var(--accent-light)' : 'var(--bg-surface)',
                              border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border)',
                              transition: 'all 0.12s',
                            }}
                          >
                            <div style={{
                              width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                              background: isSelected ? 'var(--accent)' : 'var(--border-md)',
                              boxShadow: isSelected ? '0 0 0 3px var(--accent-light)' : 'none',
                              transition: 'all 0.15s',
                            }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ fontSize: 13, fontWeight: 600, color: isSelected ? 'var(--accent)' : 'var(--text-primary)', lineHeight: 1.3 }}>{s.title}</p>
                            </div>
                            <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-light)', padding: '2px 8px', borderRadius: 99, flexShrink: 0, border: '1px solid rgba(37,99,235,0.1)' }}>{s.skill}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* ── LEARNING PATH TAB ── */}
                {assignModal.mode === 'path' && (
                  <div>
                    <label className="pf-form-label">Learning Path *</label>
                    {!assignModal.pathsLoaded ? (
                      <div className="pf-skeleton" style={{ height: 38, borderRadius: 8 }} />
                    ) : assignModal.paths.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                        <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--bg-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                          <BookOpen size={20} color="var(--text-muted)" />
                        </div>
                        <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)', marginBottom: 4 }}>No active learning paths</p>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Use <strong>Skill Gap Courses</strong> or <strong>Custom Course</strong> tab instead.</p>
                      </div>
                    ) : (
                      <select
                        value={assignModal.selectedPath}
                        onChange={e => setAssignModal(m => ({ ...m, selectedPath: e.target.value }))}
                        className="pf-input"
                      >
                        <option value="">— Select a learning path —</option>
                        {assignModal.paths.map(path => (
                          <option key={path._id} value={path._id}>
                            {path.title}{path.priority ? `  [${path.priority}]` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {/* ── CUSTOM COURSE TAB ── */}
                {assignModal.mode === 'course' && (
                  <>
                    <div>
                      <label className="pf-form-label">Course Title *</label>
                      <input
                        type="text" className="pf-input"
                        placeholder="e.g. Python for Data Science"
                        value={assignModal.courseTitle}
                        onChange={e => setAssignModal(m => ({ ...m, courseTitle: e.target.value }))}
                      />
                      {hasSkillGaps && (
                        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)', marginRight: 2 }}>Quick-fill:</span>
                          {missingSkills.slice(0, 4).map(s => (
                            <button key={s}
                              onClick={() => setAssignModal(m => ({ ...m, courseTitle: `${s} Essentials`, courseCategory: 'upskilling' }))}
                              style={{ fontSize: 10, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-light)', border: '1px solid rgba(37,99,235,0.15)', padding: '2px 8px', borderRadius: 99, cursor: 'pointer' }}
                            >{s}</button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="pf-form-label">Category</label>
                      <select
                        value={assignModal.courseCategory}
                        onChange={e => setAssignModal(m => ({ ...m, courseCategory: e.target.value }))}
                        className="pf-input"
                      >
                        <option value="upskilling">Upskilling</option>
                        <option value="certification">Certification</option>
                        <option value="course">Course</option>
                        <option value="learning_path">Learning Path</option>
                      </select>
                    </div>
                  </>
                )}

                {/* Due date */}
                <div>
                  <label className="pf-form-label">
                    Due Date <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
                  </label>
                  <input
                    type="date" className="pf-input"
                    value={assignModal.deadline}
                    onChange={e => setAssignModal(m => ({ ...m, deadline: e.target.value }))}
                  />
                </div>

                {/* Result feedback */}
                {assignModal.result && (
                  <div style={{
                    padding: '10px 14px', borderRadius: 9,
                    background: assignModal.result.success ? 'var(--green-light)' : 'var(--red-light)',
                    border: `1px solid ${assignModal.result.success ? 'rgba(22,163,74,0.2)' : 'rgba(220,38,38,0.2)'}`,
                    fontSize: 12, fontWeight: 600,
                    color: assignModal.result.success ? 'var(--green)' : 'var(--red)',
                    display: 'flex', alignItems: 'center', gap: 6,
                  }}>
                    {assignModal.result.success ? <CheckCircle size={13} /> : <AlertTriangle size={13} />}
                    {assignModal.result.message}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', alignItems: 'center', padding: '14px 24px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
                <button
                  onClick={() => setAssignModal(m => ({ ...m, open: false }))}
                  className="pf-btn-secondary"
                  style={{ fontSize: 12 }}
                >Close</button>
                <button
                  onClick={handleAssignSubmit}
                  disabled={assignModal.submitting}
                  className="pf-btn-primary"
                  style={{ fontSize: 12, padding: '9px 22px', opacity: assignModal.submitting ? 0.7 : 1 }}
                >{assignModal.submitting ? 'Assigning…' : 'Assign'}</button>
              </div>
            </div>
          </div>
        );
      })()}
    </AdminLayout>
  );
}
