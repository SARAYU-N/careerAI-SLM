import { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import axios from 'axios';
import {
  Users, Activity, FileText, AlertCircle,
  Search, ChevronRight, Star, Award,
  BookOpen, Target, Zap, Bell, UserX, Clock,
  Building2, UserCheck,
} from 'lucide-react';
import {
  ResponsiveContainer, Tooltip, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, BarChart, Bar,
} from 'recharts';
import AdminLayout from '../../components/admin/AdminLayout';
import SearchInput from '../../components/shared/SearchInput';
import { useNavigate } from 'react-router-dom';

const scoreColor = s => s >= 75 ? 'var(--green)' : s >= 50 ? 'var(--amber)' : 'var(--red)';
const scoreBg    = s => s >= 75 ? 'var(--green-light)' : s >= 50 ? 'var(--amber-light)' : 'var(--red-light)';
const scoreLabel = s => s >= 75 ? 'Strong' : s >= 50 ? 'Growing' : 'At Risk';

const fmtDate = ts => {
  if (!ts) return 'Never';
  try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }); } catch { return '—'; }
};


function StatCard({ icon: Icon, label, value, sub, color, bg, onClick, warn }) {
  const showSub = sub != null && sub !== 0 && (typeof sub !== 'number' || (sub > 0 && sub <= 200));
  return (
    <div style={{
      background: 'var(--bg-surface)', border: warn ? `1px solid ${color}33` : '1px solid var(--border)',
      borderRadius: 14, padding: '20px 22px',
      boxShadow: 'var(--shadow-sm)',
      transition: 'transform 0.2s, box-shadow 0.2s', cursor: onClick ? 'pointer' : 'default',
    }}
      onClick={onClick}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; }}
      onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ width: 42, height: 42, background: bg, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={19} style={{ color }} />
        </div>
        {showSub && (
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--green)', background: 'var(--green-light)', padding: '3px 9px', borderRadius: 99 }}>
            {typeof sub === 'number' ? `+${sub}%` : sub}
          </span>
        )}
      </div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 800, color: warn ? color : 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.02em' }}>
        {value ?? '—'}
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 5, fontWeight: 500 }}>{label}</div>
    </div>
  );
}

function HeatCell({ score }) {
  const pct = Math.round(score ?? 0);
  return (
    <div style={{ width: 44, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6, background: scoreBg(pct), color: scoreColor(pct), fontSize: 11, fontWeight: 700 }}>
      {pct > 0 ? pct : '—'}
    </div>
  );
}

const ChartTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'var(--admin-bg)', borderRadius: 8, padding: '8px 12px', border: '1px solid var(--admin-border)' }}>
      <p style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 4 }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color, fontSize: 12, fontWeight: 600 }}>{p.name}: {p.value}</p>
      ))}
    </div>
  );
};

const activityIcon = type => {
  if (type === 'resume_upload') return <FileText size={13} style={{ color: '#8B5CF6' }} />;
  if (type === 'interview')     return <Activity  size={13} style={{ color: '#10B981' }} />;
  return <BookOpen size={13} style={{ color: '#F59E0B' }} />;
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats,      setStats]      = useState(null);
  const [employees,  setEmployees]  = useState([]);
  const [activity,   setActivity]   = useState([]);
  const [recentFeed, setRecentFeed] = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [search,     setSearch]     = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [ovRes, empRes, actRes, feedRes] = await Promise.allSettled([
          axios.get('/api/admin/stats/overview'),
          axios.get('/api/admin/stats/employees'),
          axios.get('/api/admin/stats/activity?days=7'),
          axios.get('/api/admin/stats/recent-activity?limit=15'),
        ]);

        if (ovRes.status === 'fulfilled')   setStats(ovRes.value.data);
        if (empRes.status === 'fulfilled')  setEmployees(empRes.value.data ?? []);
        if (actRes.status === 'fulfilled')  setActivity(actRes.value.data ?? []);
        if (feedRes.status === 'fulfilled') setRecentFeed(feedRes.value.data ?? []);
      } catch (err) {
        toast.error(err?.response?.data?.detail || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return q ? employees.filter(u => u.full_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q)) : employees;
  }, [employees, search]);

  const topPerformers = useMemo(() =>
    [...employees].filter(u => u.readiness > 0).sort((a, b) => b.readiness - a.readiness).slice(0, 3),
    [employees]
  );

  const missingResume = useMemo(() => employees.filter(u => !u.has_resume), [employees]);

  const topSkills  = useMemo(() => (stats?.top_skills ?? []).slice(0, 8), [stats]);
  const weakSkills = useMemo(() => (stats?.weak_skills ?? []).slice(0, 6), [stats]);


  if (loading) return (
    <AdminLayout>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 12 }}>
        <div className="pf-spinner" />
        <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Loading dashboard…</span>
      </div>
    </AdminLayout>
  );

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1300, animation: 'pf-fade-up 0.4s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4, letterSpacing: '-0.02em' }}>
              Workforce Overview
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="pf-btn-secondary" style={{ fontSize: 13, borderRadius: 10 }} onClick={() => navigate('/admin/skills')}>
              <Search size={14} /> Skill Search
            </button>
            <button className="pf-btn-secondary" style={{ fontSize: 13, borderRadius: 10 }} onClick={() => navigate('/admin/users')}>
              <Users size={14} /> Manage Users
            </button>
          </div>
        </div>

        {/* Row 1 — Core counts */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 }}>
          <StatCard icon={Users}       label="Total Employees"  value={stats?.total_employees}  sub={stats?.user_growth}  color="#0EA5E9" bg="#E0F2FE" />
          <StatCard icon={Building2}   label="Departments"      value={stats?.total_departments ?? '—'} color="#6366F1" bg="#EEF2FF" onClick={() => navigate('/admin/departments')} />
          <StatCard icon={AlertCircle} label="Missing Resumes"  value={stats?.missing_resume_count} warn={stats?.missing_resume_count > 0} color="#F59E0B" bg="#FFFBEB" onClick={() => navigate('/admin/users')} />
        </div>

        {/* Row 2 — Scores */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
          <StatCard icon={Award}     label="Avg Resume Score"    value={stats?.avg_resume_score ? `${stats.avg_resume_score}%` : '—'}      color="#059669" bg="#ECFDF5" />
          <StatCard icon={Zap}       label="Avg Interview Score" value={stats?.avg_interview_score ? `${stats.avg_interview_score}%` : '—'} color="#0EA5E9" bg="#E0F2FE" />
          <StatCard icon={UserCheck} label="Total Managers"      value={stats?.total_managers ?? '—'}     color="#0284C7" bg="#E0F2FE" onClick={() => navigate('/admin/users')} />
        </div>

        {/* Activity Trend + Top Performers */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 16, marginBottom: 20 }}>

          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, boxShadow: 'var(--shadow-sm)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>7-Day Activity</h3>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Interviews & resume uploads</p>
              </div>
            </div>
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activity}>
                  <defs>
                    <linearGradient id="intGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="resGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0EA5E9" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="#0EA5E9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.06)" />
                  <XAxis dataKey="date" tickFormatter={d => d?.slice(5)} axisLine={false} tickLine={false} tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'var(--font-body)' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'var(--font-body)' }} />
                  <Tooltip content={<ChartTip />} />
                  <Area type="monotone" dataKey="interviews" name="Interviews" stroke="#10B981" strokeWidth={2} fill="url(#intGrad)" />
                  <Area type="monotone" dataKey="resumes"    name="Uploads"    stroke="#0EA5E9" strokeWidth={2} fill="url(#resGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, boxShadow: 'var(--shadow-sm)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Star size={14} style={{ color: '#F59E0B' }} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Top Performers</h3>
            </div>
            {topPerformers.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {topPerformers.map((u, i) => {
                  const initials = (u.full_name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').slice(0, 2).toUpperCase() || 'U';
                  const colors = ['#0EA5E9', '#10B981', '#8B5CF6'];
                  return (
                    <div key={u._id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', cursor: 'pointer' }}
                      onClick={() => navigate(`/admin/users/${u._id}`)}>
                      <div style={{ width: 34, height: 34, borderRadius: '50%', background: colors[i], color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.full_name}</p>
                        <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{u.readiness}% readiness</p>
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, color: scoreColor(u.readiness), background: scoreBg(u.readiness), padding: '2px 7px', borderRadius: 99 }}>#{i + 1}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>No data yet</p>
            )}
          </div>
        </div>

        {/* Top Skills + Weak Skills */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, boxShadow: 'var(--shadow-sm)' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>Top Skills Across Employees</h3>
            {topSkills.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={topSkills} layout="vertical" margin={{ left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(0,0,0,0.06)" />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'var(--font-body)' }} />
                  <YAxis dataKey="skill" type="category" width={90} axisLine={false} tickLine={false} tick={{ fill: '#475569', fontSize: 12 }} />
                  <Tooltip content={<ChartTip />} />
                  <Bar dataKey="count" name="Employees" fill="#0EA5E9" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>No skill data yet</p>}
          </div>

          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, boxShadow: 'var(--shadow-sm)' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Common Skill Gaps</h3>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 14 }}>Skills most employees are missing based on resume analysis</p>
            {weakSkills.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {weakSkills.map((s, i) => {
                  const pct = employees.length > 0 ? Math.round((s.count / employees.length) * 100) : 0;
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 500, width: 110, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.skill}</span>
                      <div style={{ flex: 1, height: 8, background: 'var(--bg-surface-3)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: pct >= 60 ? 'var(--red)' : pct >= 30 ? 'var(--amber)' : 'var(--accent)', borderRadius: 99, transition: 'width 0.4s ease' }} />
                      </div>
                      <span style={{ fontSize: 11, color: pct >= 60 ? 'var(--red)' : pct >= 30 ? 'var(--amber)' : 'var(--text-secondary)', fontWeight: 600, minWidth: 42, textAlign: 'right' }}>{s.count} ({pct}%)</span>
                    </div>
                  );
                })}
              </div>
            ) : <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>No skill gap data yet</p>}
          </div>
        </div>

        {/* Inactive Employees + Missing Resumes + Recent Activity */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 16, marginBottom: 20 }}>

          {/* Recent Activity */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, boxShadow: 'var(--shadow-sm)' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>Recent Activity</h3>
            {recentFeed.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                {recentFeed.map((a, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                    <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--purple-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
                      {activityIcon(a.type)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{a.user}</p>
                      <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 1 }}>{a.detail}</p>
                    </div>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 3 }}>
                      <Clock size={10} />{fmtDate(a.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>No recent activity</p>
            )}
          </div>

          {/* Missing Resumes */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, boxShadow: 'var(--shadow-sm)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <UserX size={15} style={{ color: 'var(--red)' }} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Missing Resumes</h3>
              {missingResume.length > 0 && (
                <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 700, color: 'var(--red)', background: 'var(--red-light)', padding: '2px 8px', borderRadius: 99 }}>{missingResume.length}</span>
              )}
            </div>
            {missingResume.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {missingResume.slice(0, 5).map(u => {
                  const initials = (u.full_name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').slice(0, 2).toUpperCase() || 'U';
                  return (
                    <div key={u._id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: 'var(--red-light)', borderRadius: 9, border: '1px solid rgba(239,68,68,0.2)' }}>
                      <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--red-light)', color: 'var(--red)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.full_name}</p>
                        <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{u.email}</p>
                      </div>
                      <button
                        style={{ fontSize: 10, fontWeight: 600, color: 'var(--red)', background: 'none', border: '1px solid var(--red-light)', borderRadius: 6, padding: '3px 8px', cursor: 'pointer' }}
                        onClick={async () => {
                          try { await axios.post(`/api/admin/users/${u._id}/notify-resume`); toast.success(`Notified ${u.full_name || u.email}`); }
                          catch { toast.error('Failed to send notification'); }
                        }}
                      >
                        <Bell size={10} style={{ marginRight: 3 }} />Notify
                      </button>
                    </div>
                  );
                })}
                {missingResume.length > 5 && (
                  <button className="pf-btn-secondary" style={{ fontSize: 12, marginTop: 4 }} onClick={() => navigate('/admin/users')}>+{missingResume.length - 5} more</button>
                )}
              </div>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--green)', textAlign: 'center', padding: '16px 0' }}>All employees have resumes</p>
            )}
          </div>
        </div>

        {/* Project Readiness Index */}
        {employees.length > 0 && (() => {
          const ready    = employees.filter(u => u.readiness >= 75);
          const partial  = employees.filter(u => u.readiness >= 50 && u.readiness < 75);
          const training = employees.filter(u => u.readiness < 50);
          const buckets = [
            { label: 'Project Ready',   count: ready.length,    pct: Math.round(ready.length / employees.length * 100),    color: 'var(--green)', bg: 'var(--green-light)', border: 'rgba(5,150,105,0.2)',  users: ready },
            { label: 'Partially Ready', count: partial.length,  pct: Math.round(partial.length / employees.length * 100),  color: 'var(--amber)', bg: 'var(--amber-light)', border: 'rgba(217,119,6,0.2)',  users: partial },
            { label: 'Needs Training',  count: training.length, pct: Math.round(training.length / employees.length * 100), color: 'var(--red)',   bg: 'var(--red-light)',   border: 'rgba(220,38,38,0.2)',  users: training },
          ];
          return (
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Target size={15} style={{ color: '#6366F1' }} />
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>Project Readiness Index</h3>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{employees.length} employees total</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
                {buckets.map(b => (
                  <div key={b.label} style={{ background: 'var(--bg-surface)', border: `1px solid ${b.border}`, borderRadius: 14, padding: 20, boxShadow: 'var(--shadow-sm)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div>
                        <p style={{ fontSize: 12, fontWeight: 700, color: b.color, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>{b.label}</p>
                        <p style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{b.count}</p>
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 700, color: b.color, background: b.bg, padding: '3px 10px', borderRadius: 99 }}>{b.pct}%</span>
                    </div>
                    <div style={{ height: 5, background: b.bg, borderRadius: 99, overflow: 'hidden', marginBottom: 10 }}>
                      <div style={{ height: '100%', width: `${b.pct}%`, background: b.color, borderRadius: 99 }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {b.users.slice(0, 3).map(u => (
                        <div key={u._id} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} onClick={() => navigate(`/admin/users/${u._id}`)}>
                          <div style={{ width: 22, height: 22, borderRadius: '50%', background: b.bg, color: b.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, flexShrink: 0 }}>
                            {(u.full_name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').slice(0, 2).toUpperCase() || 'U'}
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--text-secondary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.full_name}</span>
                          <span style={{ fontSize: 10, fontWeight: 600, color: b.color }}>{u.readiness}%</span>
                        </div>
                      ))}
                      {b.users.length > 3 && <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>+{b.users.length - 3} more</p>}
                      {b.users.length === 0 && <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>None in this category</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Employee Table */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, boxShadow: 'var(--shadow-sm)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>All Employees</h3>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <SearchInput value={search} onChange={setSearch} placeholder="Search employees…" style={{ width: 260 }} />
              <button className="pf-btn-secondary" style={{ fontSize: 12, height: 36, padding: '0 14px', borderRadius: 9 }} onClick={() => navigate('/admin/users')}>
                View All <ChevronRight size={12} />
              </button>
            </div>
          </div>

          <table className="pf-table">
            <thead>
              <tr>
                {['Employee', 'Resume Score', 'Interview', 'Assessments', 'Roadmap', 'Readiness', ''].map(h => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 10).map(u => {
                const initials = (u.full_name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').slice(0, 2).toUpperCase() || 'U';
                return (
                  <tr key={u._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--accent-light)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
                        <div>
                          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{u.full_name || '—'}</p>
                          <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td><HeatCell score={u.resume_score} /></td>
                    <td><HeatCell score={u.interview_score} /></td>
                    <td style={{ color: 'var(--text-secondary)' }}>{u.assessments_count ?? 0}</td>
                    <td>
                      {u.roadmap_progress > 0 ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ width: 50, height: 5, background: 'var(--bg-surface-3)', borderRadius: 99, overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${u.roadmap_progress}%`, background: 'var(--purple)', borderRadius: 99 }} />
                          </div>
                          <span style={{ fontSize: 11, color: '#8B5CF6', fontWeight: 600 }}>{u.roadmap_progress}%</span>
                        </div>
                      ) : <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</span>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 60, height: 5, background: 'var(--bg-surface-3)', borderRadius: 99, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${u.readiness}%`, background: scoreColor(u.readiness), borderRadius: 99 }} />
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: scoreColor(u.readiness), minWidth: 30 }}>{u.readiness}%</span>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{scoreLabel(u.readiness)}</span>
                      </div>
                    </td>
                    <td>
                      <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0EA5E9', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3, padding: '4px 8px', borderRadius: 6 }}
                        onMouseEnter={e => e.currentTarget.style.background = '#E0F2FE'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                        onClick={() => navigate(`/admin/users/${u._id}`)}>
                        Profile <ChevronRight size={12} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="pf-empty">
              <div className="pf-empty-icon"><Users size={22} style={{ color: 'var(--text-muted)' }} /></div>
              <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-secondary)' }}>No employees found</p>
            </div>
          )}
        </div>

      </div>
    </AdminLayout>
  );
}
