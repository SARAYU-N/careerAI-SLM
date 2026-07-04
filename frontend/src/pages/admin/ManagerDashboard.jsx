import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Users, AlertTriangle, CheckCircle2, Target,
  Zap, Brain, Activity, RefreshCw, ChevronRight,
  BookOpen, Star, Loader2, BarChart2,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { useAuth } from '../../context/AuthContext';

/* ── helpers ── */
const scoreColor = s => s >= 76 ? 'var(--green)' : s >= 61 ? 'var(--accent)' : s >= 41 ? 'var(--amber)' : 'var(--red)';
const scoreBg    = s => s >= 76 ? 'var(--green-light)' : s >= 61 ? 'var(--accent-light)' : s >= 41 ? 'var(--amber-light)' : 'var(--red-light)';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'; } catch { return '—'; } };

function StatCard({ icon: Icon, label, value, sub, color = 'var(--accent)', bg = 'var(--accent-light)' }) {
  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 20px', boxShadow: 'var(--shadow-sm)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon size={18} style={{ color }} />
        </div>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{value ?? '—'}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{label}</div>
          {sub && <div style={{ fontSize: 10, color, fontWeight: 600, marginTop: 1 }}>{sub}</div>}
        </div>
      </div>
    </div>
  );
}

function SectionCard({ title, icon: Icon, accent = 'var(--accent)', children }) {
  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 20, boxShadow: 'var(--shadow-sm)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
        <div style={{ width: 28, height: 28, borderRadius: 7, background: `${accent}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon size={13} style={{ color: accent }} />
        </div>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', flex: 1 }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

function EmployeeRow({ emp, onView }) {
  const sc = emp.readiness_score;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border)' }}
      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
    >
      <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#0EA5E9,#6366F1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
        {(emp.full_name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').toUpperCase().slice(0, 2) || 'U'}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{emp.full_name}</p>
        <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{emp.readiness_level || 'Not Computed'}</p>
      </div>
      {sc != null && (
        <span style={{ fontSize: 12, fontWeight: 700, color: scoreColor(sc), background: scoreBg(sc), padding: '2px 8px', borderRadius: 99, flexShrink: 0 }}>{Math.round(sc)}%</span>
      )}
      {onView && (
        <button onClick={() => onView(emp.user_id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4, borderRadius: 6, display: 'flex', alignItems: 'center' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-surface-2)'; e.currentTarget.style.color = 'var(--text-primary)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  );
}

function CoachingCard({ suggestion }) {
  const colors = { high: { bg: 'var(--red-light)', border: 'var(--border-md)', text: 'var(--red)', dot: 'var(--red)' }, medium: { bg: 'var(--amber-light)', border: 'var(--border)', text: 'var(--amber)', dot: 'var(--amber)' }, low: { bg: 'var(--accent-light)', border: 'var(--border)', text: 'var(--accent)', dot: 'var(--accent)' } };
  const c = colors[suggestion.priority] || colors.medium;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', background: c.bg, border: `1px solid ${c.border}`, borderRadius: 10, marginBottom: 8 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: c.dot, marginTop: 4, flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <p style={{ fontSize: 12, fontWeight: 600, color: c.text }}>{suggestion.action}</p>
        {suggestion.count != null && <p style={{ fontSize: 11, color: c.text, opacity: 0.8, marginTop: 2 }}>Affects {suggestion.count} employee(s)</p>}
      </div>
      <span style={{ fontSize: 10, fontWeight: 700, color: c.text, background: `${c.dot}22`, padding: '1px 6px', borderRadius: 99, flexShrink: 0, textTransform: 'uppercase' }}>{suggestion.priority}</span>
    </div>
  );
}

function SkillBar({ skill, count, max }) {
  const pct = max > 0 ? Math.round(count / max * 100) : 0;
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
        <span style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 500 }}>{skill}</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{count}</span>
      </div>
      <div style={{ height: 5, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg,var(--accent),var(--purple))', borderRadius: 99, transition: 'width 0.4s ease' }} />
      </div>
    </div>
  );
}

const LEVEL_COLORS = {
  'Critical Resource': { color: 'var(--green)',  bg: 'var(--green-light)'  },
  'High Performer':    { color: 'var(--accent)', bg: 'var(--accent-light)' },
  'Project Ready':     { color: 'var(--purple)', bg: 'var(--purple-light)' },
  'Developing':        { color: 'var(--amber)',  bg: 'var(--amber-light)'  },
  'Beginner':          { color: 'var(--amber)',  bg: 'var(--amber-light)'  },
  'Not Ready':         { color: 'var(--red)',    bg: 'var(--red-light)'    },
};

export default function ManagerDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';

  const [data,           setData]           = useState(null);
  const [forecast,       setForecast]       = useState(null);
  const [predictive,     setPredictive]     = useState(null);
  const [learningMetrics,setLearningMetrics]= useState(null);
  const [interventions,  setInterventions]  = useState([]);
  const [learningPaths,  setLearningPaths]  = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [error,          setError]          = useState(null);
  const [tab,            setTab]            = useState('overview');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, forecastRes, predRes, learnRes, intRes, pathsRes] = await Promise.allSettled([
        axios.get('/api/manager/dashboard'),
        axios.get('/api/admin/stats/workforce-forecast'),
        axios.get('/api/admin/stats/predictive'),
        axios.get('/api/manager/learning/org-metrics'),
        axios.get('/api/manager/intervention-alerts'),
        axios.get('/api/manager/learning-paths'),
      ]);
      if (dashRes.status === 'fulfilled')     setData(dashRes.value.data?.data ?? dashRes.value.data);
      if (forecastRes.status === 'fulfilled') setForecast(forecastRes.value.data?.data ?? forecastRes.value.data);
      if (predRes.status === 'fulfilled')     setPredictive(predRes.value.data?.data ?? predRes.value.data);
      if (learnRes.status === 'fulfilled')    setLearningMetrics(learnRes.value.data?.data ?? learnRes.value.data);
      if (intRes.status === 'fulfilled')      setInterventions(intRes.value.data?.data ?? []);
      if (pathsRes.status === 'fulfilled')    setLearningPaths(pathsRes.value.data?.data ?? []);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Admins go to admin profile; managers go to their own team profile view
  const handleView = isAdmin
    ? (userId) => navigate(`/admin/users/${userId}`)
    : (userId, emp) => navigate(`/admin/manager/team/${userId}`, { state: { emp } });

  const d = data || {};
  const dist = d.readiness_distribution || {};
  const totalWithScore = Object.values(dist).reduce((a, b) => a + b, 0);
  const skillHeatmap = d.skill_heatmap || [];
  const maxSkillCount = skillHeatmap[0]?.count || 1;
  const teamMembers = d.team_members || [];

  const ALL_TABS = [
    { id: 'overview',  label: 'Overview' },
    { id: 'team',      label: `Team (${teamMembers.length})` },
    { id: 'coaching',  label: 'Coaching' },
    { id: 'skills',    label: 'Skills' },
    { id: 'learning',  label: `Learning${interventions.length > 0 ? ` (${interventions.filter(i => i.severity === 'high').length}⚠)` : ''}` },
    // Actions tab is admin-only — managers have read-only access
    ...(isAdmin ? [{ id: 'actions', label: 'Actions' }] : []),
    { id: 'forecast',  label: 'Forecast' },
  ];
  const TABS = ALL_TABS;

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1200, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
              {isAdmin ? 'Manager Intelligence' : 'My Department'}
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {isAdmin
                ? 'Workforce visibility · readiness · deployment · coaching'
                : 'Read-only view of your team · readiness · learning · coaching signals'}
            </p>
          </div>
          <button onClick={load} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 500, cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)' }}>
            {loading ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} /> : <RefreshCw size={13} />}
            Refresh
          </button>
        </div>

        {error && (
          <div style={{ padding: '12px 16px', background: 'var(--red-light)', border: '1px solid var(--border-md)', borderRadius: 10, marginBottom: 20, fontSize: 13, color: 'var(--red)' }}>
            {error}
          </div>
        )}

        {loading && !data ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '50vh', gap: 12 }}>
            <Loader2 size={24} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--text-muted)' }} />
            <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Loading workforce intelligence…</span>
          </div>
        ) : (
          <>
            {/* KPI strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
              <StatCard icon={Users}        label="Total Employees"    value={d.total_employees}          color="var(--accent)"  bg="var(--accent-light)"  />
              <StatCard icon={Target}       label="Avg Readiness"      value={d.avg_readiness != null ? `${d.avg_readiness}%` : '—'} color="var(--purple)" bg="var(--purple-light)" sub="composite score" />
              <StatCard icon={CheckCircle2} label="Deployment Ready"   value={d.deployment_ready_count}   color="var(--green)"  bg="var(--green-light)"  sub="score ≥ 61%" />
              <StatCard icon={AlertTriangle}label="At-Risk Employees"  value={d.at_risk_count}            color="var(--red)"    bg="var(--red-light)"    sub="low score + inactive" />
            </div>

            {/* Tab bar */}
            <div style={{ display: 'flex', gap: 4, background: 'var(--bg-surface-2)', padding: 4, borderRadius: 10, marginBottom: 20, width: 'fit-content', border: '1px solid var(--border)' }}>
              {TABS.map(t => (
                <button key={t.id} onClick={() => setTab(t.id)} style={{ padding: '7px 16px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: tab === t.id ? 700 : 500, fontFamily: 'var(--font-body)', background: tab === t.id ? 'var(--bg-surface)' : 'transparent', color: tab === t.id ? 'var(--text-primary)' : 'var(--text-muted)', boxShadow: tab === t.id ? '0 1px 4px rgba(0,0,0,0.08)' : 'none', transition: 'all 0.15s ease' }}>
                  {t.label}
                </button>
              ))}
            </div>

            {/* ── OVERVIEW TAB ── */}
            {tab === 'overview' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>

                {/* Readiness Distribution */}
                <SectionCard title="Readiness Distribution" icon={BarChart2} accent="var(--purple)">
                  {totalWithScore === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>Run readiness compute to populate scores.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {Object.entries(LEVEL_COLORS).map(([level, { color, bg }]) => {
                        const cnt = dist[level] || 0;
                        const pct = totalWithScore > 0 ? Math.round(cnt / totalWithScore * 100) : 0;
                        return cnt > 0 ? (
                          <div key={level} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color, background: bg, padding: '2px 8px', borderRadius: 99, minWidth: 120, textAlign: 'center' }}>{level}</span>
                            <div style={{ flex: 1, height: 6, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 99, transition: 'width 0.4s ease' }} />
                            </div>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 40, textAlign: 'right' }}>{cnt} ({pct}%)</span>
                          </div>
                        ) : null;
                      })}
                    </div>
                  )}
                </SectionCard>

                {/* Top Performers */}
                <SectionCard title="Top Performers" icon={Star} accent="var(--amber)">
                  {(d.top_performers || []).length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No high performers computed yet.</p>
                  ) : (
                    (d.top_performers || []).map(emp => <EmployeeRow key={emp.user_id} emp={emp} onView={handleView} />)
                  )}
                </SectionCard>

                {/* At-Risk Employees */}
                <SectionCard title="At-Risk Employees" icon={AlertTriangle} accent="var(--red)">
                  {(d.at_risk_employees || []).length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No at-risk employees detected.</p>
                  ) : (
                    (d.at_risk_employees || []).map(emp => (
                      <div key={emp.user_id}>
                        <EmployeeRow emp={emp} onView={handleView} />
                        {emp.days_inactive != null && (
                          <p style={{ fontSize: 11, color: 'var(--red)', paddingLeft: 46, marginTop: -6, marginBottom: 4 }}>Inactive {emp.days_inactive}d · score {Math.round(emp.readiness_score || 0)}%</p>
                        )}
                      </div>
                    ))
                  )}
                </SectionCard>

                {/* Deployment Ready */}
                <SectionCard title="Deployment Ready" icon={CheckCircle2} accent="var(--green)">
                  {(d.deployment_ready || []).length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No deployment-ready employees yet.</p>
                  ) : (
                    (d.deployment_ready || []).map(emp => <EmployeeRow key={emp.user_id} emp={emp} onView={handleView} />)
                  )}
                </SectionCard>
              </div>
            )}

            {/* ── TEAM TAB ── */}
            {tab === 'team' && (
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-surface-2)' }}>
                      {['Employee', 'Readiness', 'Roadmap', 'Exams', 'Avg Score', 'Last Login'].map(h => (
                        <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', borderBottom: '1px solid var(--border)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {teamMembers.map((emp) => {
                      const sc = emp.readiness_score;
                      return (
                        <tr key={emp.user_id} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
                          onClick={() => handleView && handleView(emp.user_id, emp)}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                          onMouseLeave={e => e.currentTarget.style.background = ''}
                        >
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{emp.full_name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{emp.email}</div>
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            {sc != null ? <span style={{ fontSize: 12, fontWeight: 700, color: scoreColor(sc), background: scoreBg(sc), padding: '2px 8px', borderRadius: 99 }}>{Math.round(sc)}%</span> : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>}
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>{emp.roadmap_pct != null ? `${emp.roadmap_pct}%` : '—'}</td>
                          <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>{emp.exam_completion_rate != null ? `${emp.exam_completion_rate}%` : '—'}</td>
                          <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>{emp.avg_exam_score != null ? `${emp.avg_exam_score}%` : '—'}</td>
                          <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)' }}>{emp.last_login ? fmtDate(emp.last_login) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {teamMembers.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-muted)', fontSize: 13 }}>No team members found.</div>
                )}
              </div>
            )}

            {/* ── COACHING TAB ── */}
            {tab === 'coaching' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
                <SectionCard title="AI Coaching Suggestions" icon={Brain} accent="var(--purple)">
                  {(d.coaching_suggestions || []).length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No suggestions — team is on track!</p>
                  ) : (
                    (d.coaching_suggestions || []).map((s, i) => <CoachingCard key={i} suggestion={s} />)
                  )}
                </SectionCard>

                <SectionCard title="Stagnant Learners" icon={BookOpen} accent="var(--amber)">
                  {(d.stagnant_learners || []).length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No stagnant learners detected.</p>
                  ) : (
                    (d.stagnant_learners || []).map(emp => (
                      <div key={emp.user_id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                        <EmployeeRow emp={emp} onView={handleView} />
                        <p style={{ fontSize: 11, color: 'var(--amber)', paddingLeft: 46, marginTop: -4 }}>
                          Roadmap {emp.roadmap_pct}% · Readiness {Math.round(emp.readiness_score || 0)}%
                        </p>
                      </div>
                    ))
                  )}
                </SectionCard>
              </div>
            )}

            {/* ── SKILLS TAB ── */}
            {tab === 'skills' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <SectionCard title="Skill Coverage Heatmap" icon={Activity} accent="var(--accent)">
                  {skillHeatmap.length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No skills data available yet.</p>
                  ) : (
                    skillHeatmap.map(s => <SkillBar key={s.skill} skill={s.skill} count={s.count} max={maxSkillCount} />)
                  )}
                </SectionCard>

                <SectionCard title="Deployment Ready Summary" icon={Zap} accent="var(--green)">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {[
                      { label: 'Deployment Ready (≥61%)', value: d.deployment_ready_count, color: 'var(--green)',  bg: 'var(--green-light)'  },
                      { label: 'At Risk (<40% + inactive)', value: d.at_risk_count,         color: 'var(--red)',    bg: 'var(--red-light)'    },
                      { label: 'Stagnant Learners', value: (d.stagnant_learners || []).length, color: 'var(--amber)', bg: 'var(--amber-light)' },
                      { label: 'Top Performers (≥76%)', value: (d.top_performers || []).length, color: 'var(--accent)', bg: 'var(--accent-light)' },
                    ].map(row => (
                      <div key={row.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: row.bg, borderRadius: 9 }}>
                        <span style={{ fontSize: 12, color: row.color, fontWeight: 500 }}>{row.label}</span>
                        <span style={{ fontSize: 16, fontWeight: 800, color: row.color }}>{row.value ?? 0}</span>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ── ACTIONS TAB ── */}
            {tab === 'actions' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
                <SectionCard title="Team Risk Radar" icon={AlertTriangle} accent="var(--red)">
                  {(predictive?.predictions || []).length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No risk signals detected.</p>
                  ) : (predictive?.predictions || []).slice(0, 5).map(p => (
                    <div key={p.user_id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>{p.full_name || p.email}</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: p.highest_severity === 'high' ? 'var(--red)' : 'var(--amber)', background: p.highest_severity === 'high' ? 'var(--red-light)' : 'var(--amber-light)', padding: '2px 8px', borderRadius: 99 }}>
                          {p.highest_severity?.toUpperCase()}
                        </span>
                      </div>
                      {(p.risks || []).slice(0, 2).map((r, i) => (
                        <div key={i} style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 2 }}>
                          · {r.message}
                        </div>
                      ))}
                      {isAdmin && (
                        <button onClick={() => handleView(p.user_id)} style={{ marginTop: 4, fontSize: 10, color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'var(--font-body)', fontWeight: 600 }}>
                          View Profile →
                        </button>
                      )}
                    </div>
                  ))}
                </SectionCard>

                <SectionCard title="Action Queue" icon={Zap} accent="var(--purple)">
                  {(d.at_risk_employees || []).length === 0 && (d.stagnant_learners || []).length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No actions required — team is on track.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {(d.at_risk_employees || []).slice(0, 3).map(emp => (
                        <div key={emp.user_id} style={{ padding: '10px 12px', background: 'var(--red-light)', borderRadius: 9, border: '1px solid var(--border)' }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--red)', marginBottom: 3 }}>{emp.full_name}</div>
                          <div style={{ fontSize: 11, color: 'var(--red)', opacity: 0.8, marginBottom: 6 }}>At-risk · Readiness {Math.round(emp.readiness_score || 0)}%</div>
                          {isAdmin && (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button onClick={() => handleView(emp.user_id)} style={{ fontSize: 10, padding: '3px 9px', borderRadius: 6, background: 'var(--text-primary)', color: 'var(--bg-base)', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600 }}>Profile</button>
                              <button onClick={() => window.location.href = `/admin/projects`} style={{ fontSize: 10, padding: '3px 9px', borderRadius: 6, background: 'var(--purple)', color: '#fff', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600 }}>Assign Project</button>
                            </div>
                          )}
                        </div>
                      ))}
                      {(d.stagnant_learners || []).slice(0, 2).map(emp => (
                        <div key={emp.user_id} style={{ padding: '10px 12px', background: 'var(--amber-light)', borderRadius: 9, border: '1px solid var(--border)' }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--amber)', marginBottom: 3 }}>{emp.full_name}</div>
                          <div style={{ fontSize: 11, color: 'var(--amber)', opacity: 0.8, marginBottom: 6 }}>Stagnant · Roadmap {emp.roadmap_pct ?? 0}%</div>
                          {isAdmin && (
                            <button onClick={() => handleView(emp.user_id)} style={{ fontSize: 10, padding: '3px 9px', borderRadius: 6, background: 'var(--text-primary)', color: 'var(--bg-base)', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600 }}>View &amp; Assign Roadmap</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              </div>
            )}

            {/* ── LEARNING TAB ── */}
            {tab === 'learning' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>

                {/* Learning Metrics */}
                <SectionCard title="Learning Engagement" icon={BookOpen} accent="var(--accent)">
                  {!learningMetrics ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No learning data yet.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {[
                        { label: 'Total Assignments',    value: learningMetrics.total_assignments ?? 0,    color: 'var(--text-primary)', bg: 'var(--bg-surface-2)' },
                        { label: 'Completed',            value: learningMetrics.completed ?? 0,             color: 'var(--green)',  bg: 'var(--green-light)'  },
                        { label: 'In Progress',          value: learningMetrics.in_progress ?? 0,           color: 'var(--accent)', bg: 'var(--accent-light)' },
                        { label: 'Overdue',              value: learningMetrics.overdue ?? 0,               color: 'var(--red)',    bg: 'var(--red-light)'    },
                        { label: 'Active Learners (7d)', value: learningMetrics.active_learners ?? 0,       color: 'var(--purple)', bg: 'var(--purple-light)' },
                        { label: 'Completion Rate',      value: `${learningMetrics.completion_rate ?? 0}%`, color: 'var(--green)',  bg: 'var(--green-light)'  },
                      ].map(row => (
                        <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: row.bg, borderRadius: 9 }}>
                          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>{row.label}</span>
                          <span style={{ fontSize: 15, fontWeight: 800, color: row.color }}>{row.value}</span>
                        </div>
                      ))}
                      {(learningMetrics.category_stats || []).length > 0 && (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>By Category</p>
                          {learningMetrics.category_stats.map(c => (
                            <div key={c.category} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                              <span style={{ fontSize: 11, color: 'var(--text-secondary)', flex: 1, textTransform: 'capitalize' }}>{c.category}</span>
                              <div style={{ width: 80, height: 5, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${c.completion_rate}%`, background: 'var(--accent)', borderRadius: 99 }} />
                              </div>
                              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', minWidth: 32, textAlign: 'right' }}>{c.completion_rate}%</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </SectionCard>

                {/* Intervention Alerts */}
                <SectionCard title={`Intervention Alerts${interventions.length > 0 ? ` (${interventions.length})` : ''}`} icon={AlertTriangle} accent="var(--red)">
                  {interventions.length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--green)', textAlign: 'center', padding: '24px 0' }}>No employees flagged for intervention.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
                      {interventions.slice(0, 12).map(emp => {
                        const sevColor = emp.severity === 'high' ? 'var(--red)' : emp.severity === 'medium' ? 'var(--amber)' : 'var(--accent)';
                        const sevBg    = emp.severity === 'high' ? 'var(--red-light)' : emp.severity === 'medium' ? 'var(--amber-light)' : 'var(--accent-light)';
                        const initials = (emp.full_name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').slice(0, 2).toUpperCase() || 'U';
                        return (
                          <div key={emp.user_id} style={{ padding: '10px 12px', background: sevBg, borderRadius: 10, border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                              <div style={{ width: 28, height: 28, borderRadius: '50%', background: sevColor, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{emp.full_name}</p>
                                <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{emp.readiness_score != null ? `${Math.round(emp.readiness_score)}% readiness` : 'Not evaluated'}</p>
                              </div>
                              <span style={{ fontSize: 9, fontWeight: 700, color: sevColor, background: 'var(--bg-surface)', border: '1px solid var(--border-md)', padding: '1px 6px', borderRadius: 99, textTransform: 'uppercase', flexShrink: 0 }}>{emp.severity}</span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {(emp.flags || []).slice(0, 3).map((flag, fi) => (
                                <span key={fi} style={{ fontSize: 10, color: sevColor, background: 'var(--bg-surface)', border: '1px solid var(--border)', padding: '2px 7px', borderRadius: 99 }}>{flag}</span>
                              ))}
                            </div>
                            {isAdmin && (
                              <button
                                onClick={() => handleView(emp.user_id)}
                                style={{ marginTop: 6, fontSize: 11, fontWeight: 600, color: sevColor, background: 'none', border: '1px solid var(--border-md)', borderRadius: 6, padding: '3px 10px', cursor: 'pointer', width: '100%' }}
                              >
                                View Profile →
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </SectionCard>
              </div>
            )}

            {/* ── LEARNING PATHS PANEL (Phase 1) — shown inside learning tab ── */}
            {tab === 'learning' && (
              <div style={{ marginTop: 16 }}>
                <SectionCard title={`Organization Learning Paths${learningPaths.length > 0 ? ` (${learningPaths.length})` : ''}`} icon={BookOpen} accent="var(--purple)">
                  {learningPaths.length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>
                      No learning paths created yet. Create paths in Admin → Learning to assign tracks to employees.
                    </p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
                      {learningPaths.slice(0, 8).map(path => {
                        const prioColor = path.priority === 'high' ? 'var(--red)' : path.priority === 'medium' ? 'var(--amber)' : 'var(--accent)';
                        const prioBg    = path.priority === 'high' ? 'var(--red-light)' : path.priority === 'medium' ? 'var(--amber-light)' : 'var(--accent-light)';
                        return (
                          <div key={path._id} style={{ padding: '12px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                              <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', flex: 1, marginRight: 6 }}>{path.title}</p>
                              <span style={{ fontSize: 9, fontWeight: 700, color: prioColor, background: prioBg, padding: '2px 6px', borderRadius: 99, flexShrink: 0, textTransform: 'capitalize' }}>{path.priority}</span>
                            </div>
                            {path.category && (
                              <span style={{ fontSize: 9, color: 'var(--purple)', background: 'var(--purple-light)', padding: '1px 6px', borderRadius: 99, fontWeight: 600, textTransform: 'capitalize', display: 'inline-block', marginBottom: 6 }}>
                                {path.category}
                              </span>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                              <span>{(path.courses || []).length} course{(path.courses || []).length !== 1 ? 's' : ''}</span>
                              <span>{path.assignment_count ?? 0} assigned</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </SectionCard>
              </div>
            )}

            {/* ── FORECAST TAB ── */}
            {tab === 'forecast' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
                <SectionCard title="Workforce Capacity" icon={Users} accent="var(--accent)">
                  {!forecast ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>Forecast unavailable.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {[
                        { label: 'Deployment Ready Now',  value: forecast.already_ready,   color: 'var(--green)',  bg: 'var(--green-light)'  },
                        { label: 'Almost Ready (50-61%)', value: forecast.deploying_soon,  color: 'var(--accent)', bg: 'var(--accent-light)' },
                        { label: 'At Risk (< 40%)',        value: forecast.at_risk_count,   color: 'var(--red)',    bg: 'var(--red-light)'    },
                        { label: 'Unfilled Project Roles', value: forecast.unfilled_demand, color: 'var(--amber)',  bg: 'var(--amber-light)'  },
                        { label: 'Overdue Exams',          value: forecast.overdue_exams,   color: 'var(--purple)', bg: 'var(--purple-light)' },
                      ].map(row => (
                        <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: row.bg, borderRadius: 9 }}>
                          <span style={{ fontSize: 12, color: row.color, fontWeight: 500 }}>{row.label}</span>
                          <span style={{ fontSize: 16, fontWeight: 800, color: row.color }}>{row.value ?? '—'}</span>
                        </div>
                      ))}
                      {forecast.avg_learning_velocity != null && (
                        <div style={{ padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Avg Learning Velocity </span>
                          <span style={{ fontSize: 14, fontWeight: 800, color: forecast.avg_learning_velocity >= 0 ? 'var(--green)' : 'var(--red)' }}>
                            {forecast.avg_learning_velocity > 0 ? '+' : ''}{forecast.avg_learning_velocity}% / analysis
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </SectionCard>

                <SectionCard title="Top Demanded Skills" icon={BarChart2} accent="var(--purple)">
                  {!(forecast?.top_demanded_skills?.length) ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>No open projects with skill requirements.</p>
                  ) : forecast.top_demanded_skills.map(s => (
                    <div key={s.skill} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1, fontWeight: 600 }}>{s.skill}</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--purple)', background: 'var(--purple-light)', padding: '2px 8px', borderRadius: 99 }}>{s.demand} project{s.demand !== 1 ? 's' : ''}</span>
                    </div>
                  ))}
                  {forecast?.projected_bench_risk && (
                    <div style={{ marginTop: 14, padding: '8px 12px', background: forecast.projected_bench_risk === 'high' ? 'var(--red-light)' : forecast.projected_bench_risk === 'elevated' ? 'var(--amber-light)' : 'var(--green-light)', borderRadius: 9 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: forecast.projected_bench_risk === 'high' ? 'var(--red)' : forecast.projected_bench_risk === 'elevated' ? 'var(--amber)' : 'var(--green)' }}>
                        Bench Risk: {forecast.projected_bench_risk.charAt(0).toUpperCase() + forecast.projected_bench_risk.slice(1)}
                      </span>
                    </div>
                  )}
                </SectionCard>
              </div>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
