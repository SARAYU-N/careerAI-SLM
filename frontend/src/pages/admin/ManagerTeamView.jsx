import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Users, ChevronRight, Loader2, RefreshCw,
  User, Filter, Activity, Clock, BookOpen,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import SearchInput from '../../components/shared/SearchInput';

const scoreColor = s => s >= 76 ? 'var(--green)' : s >= 61 ? 'var(--accent)' : s >= 41 ? 'var(--amber)' : 'var(--red)';
const scoreBg    = s => s >= 76 ? 'var(--green-light)' : s >= 61 ? 'var(--accent-light)' : s >= 41 ? 'var(--amber-light)' : 'var(--red-light)';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Never'; } catch { return '—'; } };

const LEVEL_OPTIONS = [
  'All', 'Critical Resource', 'High Performer', 'Project Ready',
  'Developing', 'Beginner', 'Not Ready', 'Not Computed',
];

const LEVEL_COLORS = {
  'Critical Resource': { color: 'var(--green)',  bg: 'var(--green-light)'  },
  'High Performer':    { color: 'var(--accent)', bg: 'var(--accent-light)' },
  'Project Ready':     { color: 'var(--purple)', bg: 'var(--purple-light)' },
  'Developing':        { color: 'var(--amber)',  bg: 'var(--amber-light)'  },
  'Beginner':          { color: 'var(--amber)',  bg: 'var(--amber-light)'  },
  'Not Ready':         { color: 'var(--red)',    bg: 'var(--red-light)'    },
};

function initials(name) {
  return (name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').toUpperCase().slice(0, 2) || 'U';
}

function StatCard({ icon: Icon, label, value, color, bg }) {
  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '16px 20px', boxShadow: 'var(--shadow-sm)', display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ width: 38, height: 38, borderRadius: 10, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={17} style={{ color }} />
      </div>
      <div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{value ?? '—'}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{label}</div>
      </div>
    </div>
  );
}

export default function ManagerTeamView() {
  const navigate = useNavigate();
  const [members,     setMembers]     = useState([]);
  const [dashData,    setDashData]    = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState(null);
  const [search,      setSearch]      = useState('');
  const [filterLevel, setFilterLevel] = useState('All');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axios.get('/api/manager/dashboard');
      const d = res.data?.data ?? res.data;
      setDashData(d);
      setMembers(d?.team_members || []);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to load team');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = members.filter(m => {
    const q = search.toLowerCase();
    const matchSearch = !q || m.full_name?.toLowerCase().includes(q) || m.email?.toLowerCase().includes(q);
    const matchLevel  = filterLevel === 'All'
      || (filterLevel === 'Not Computed' ? !m.readiness_level || m.readiness_level === 'Not Computed' : m.readiness_level === filterLevel);
    return matchSearch && matchLevel;
  });

  const d = dashData || {};

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1100, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>My Team</h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>All employees mapped to you · readiness · learning · activity</p>
          </div>
          <button onClick={load} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 500, cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)' }}>
            {loading ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} /> : <RefreshCw size={13} />}
            Refresh
          </button>
        </div>

        {error && (
          <div style={{ padding: '12px 16px', background: 'var(--red-light)', border: '1px solid var(--border-md)', borderRadius: 10, marginBottom: 20, fontSize: 13, color: 'var(--red)' }}>{error}</div>
        )}

        {/* KPI Strip */}
        {!loading && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
            <StatCard icon={Users}    label="Total Members"      value={d.total_employees}         color="var(--accent)"  bg="var(--accent-light)"  />
            <StatCard icon={Activity} label="Avg Readiness"      value={d.avg_readiness != null ? `${d.avg_readiness}%` : '—'} color="var(--purple)" bg="var(--purple-light)" />
            <StatCard icon={BookOpen} label="Deployment Ready"   value={d.deployment_ready_count}  color="var(--green)"  bg="var(--green-light)"   />
            <StatCard icon={Clock}    label="At-Risk Employees"  value={d.at_risk_count}           color="var(--red)"    bg="var(--red-light)"     />
          </div>
        )}

        {/* Search + Filter */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email…" style={{ flex: '1 1 220px', maxWidth: 340 }} />

          <div style={{ position: 'relative' }}>
            <Filter size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <select
              value={filterLevel}
              onChange={e => setFilterLevel(e.target.value)}
              style={{ paddingLeft: 30, paddingRight: 28, paddingTop: 8, paddingBottom: 8, borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'var(--font-body)', outline: 'none', cursor: 'pointer', appearance: 'none' }}
            >
              {LEVEL_OPTIONS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>

          <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <Users size={12} /> {filtered.length} of {members.length}
          </span>
        </div>

        {/* Team Table */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
          {loading && members.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, gap: 10 }}>
              <Loader2 size={20} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--text-muted)' }} />
              <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading team members…</span>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-2)' }}>
                  {['Employee', 'Readiness', 'Level', 'Roadmap', 'Exam Score', 'Last Login', ''].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(emp => {
                  const sc   = emp.readiness_score;
                  const lvl  = emp.readiness_level;
                  const lc   = LEVEL_COLORS[lvl] || { color: 'var(--text-muted)', bg: 'var(--bg-surface-2)' };
                  return (
                    <tr
                      key={emp.user_id}
                      onClick={() => navigate(`/admin/manager/team/${emp.user_id}`, { state: { emp } })}
                      style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer', transition: 'background 0.12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                      onMouseLeave={e => e.currentTarget.style.background = ''}
                    >
                      {/* Employee */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#0EA5E9,#6366F1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                            {initials(emp.full_name)}
                          </div>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{emp.full_name || '—'}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{emp.email || '—'}</div>
                          </div>
                        </div>
                      </td>

                      {/* Readiness Score */}
                      <td style={{ padding: '12px 16px' }}>
                        {sc != null
                          ? <span style={{ fontSize: 12, fontWeight: 700, color: scoreColor(sc), background: scoreBg(sc), padding: '3px 10px', borderRadius: 99 }}>{Math.round(sc)}%</span>
                          : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>}
                      </td>

                      {/* Level */}
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: lc.color, background: lc.bg, padding: '2px 9px', borderRadius: 99 }}>
                          {lvl || 'Not Computed'}
                        </span>
                      </td>

                      {/* Roadmap % */}
                      <td style={{ padding: '12px 16px' }}>
                        {emp.roadmap_pct != null ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <div style={{ width: 56, height: 5, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${emp.roadmap_pct}%`, background: 'var(--accent)', borderRadius: 99 }} />
                            </div>
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{emp.roadmap_pct}%</span>
                          </div>
                        ) : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>}
                      </td>

                      {/* Avg Exam Score */}
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>
                        {emp.avg_exam_score != null ? `${emp.avg_exam_score}%` : '—'}
                      </td>

                      {/* Last Login */}
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-muted)' }}>
                        {fmtDate(emp.last_login)}
                      </td>

                      {/* Arrow */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--bg-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                          <ChevronRight size={13} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {!loading && filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: '56px 0' }}>
              <User size={28} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                {members.length === 0
                  ? 'No team members assigned to you yet.'
                  : 'No employees match your search or filter.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
