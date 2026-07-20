import { useState, useEffect } from 'react';
import axios from 'axios';
import { Calendar, Users, MapPin, Clock, ChevronDown, UserCheck } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import SearchInput from '../../components/shared/SearchInput';

const fmtDate = ts => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch { return '—'; }
};
const fmtTime = t => {
  if (!t) return '';
  try { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; } catch { return t; }
};

export default function AdminSessionAttendance() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const [filter, setFilter]     = useState('all');
  const [expanded, setExpanded] = useState(null);
  const [attendance, setAtt]    = useState([]);
  const [attLoading, setAttL]   = useState(false);

  useEffect(() => {
    axios.get('/api/academy/sessions')
      .then(r => setSessions((r.data ?? []).filter(s => s.status === 'completed' || s.status === 'active' || s.status === 'scheduled')))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = sessions.filter(s => {
    const q = search.toLowerCase();
    const matchSearch = !q || s.title?.toLowerCase().includes(q) || s.created_by_name?.toLowerCase().includes(q) || s.venue?.toLowerCase().includes(q);
    const matchFilter = filter === 'all' || s.status === filter;
    return matchSearch && matchFilter;
  });

  const toggleExpand = async (id) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    setAttL(true);
    try {
      const res = await axios.get(`/api/academy/sessions/${id}/attendance`);
      setAtt(res.data ?? []);
    } catch { setAtt([]); }
    finally { setAttL(false); }
  };

  const totalAttendance = sessions.reduce((sum, s) => sum + (s.attendance_count || 0), 0);

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1100, animation: 'pf-fade-up 0.3s ease both' }}>

        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>Session Attendance</h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>View attendance records per session — name, date, venue, host, and headcount.</p>
        </div>

        {/* Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
          {[
            { label: 'Total Sessions', value: sessions.length, color: '#0EA5E9', bg: '#E0F2FE', icon: Calendar },
            { label: 'Completed',      value: sessions.filter(s => s.status === 'completed').length, color: '#059669', bg: '#ECFDF5', icon: UserCheck },
            { label: 'Total Attended',  value: totalAttendance, color: '#8B5CF6', bg: '#EDE9FE', icon: Users },
          ].map(c => (
            <div key={c.label} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14, boxShadow: 'var(--shadow-sm)' }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: c.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <c.icon size={18} style={{ color: c.color }} />
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: c.color }}>{c.value}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>{c.label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search by session, host, or venue…" style={{ flex: 1, minWidth: 220 }} />
          {['all', 'completed', 'active', 'scheduled'].map(f => (
            <button key={f} onClick={() => setFilter(f)}
              style={{ padding: '7px 14px', borderRadius: 9, border: '1px solid', fontSize: 12, fontWeight: 600, cursor: 'pointer', background: filter === f ? 'var(--text-primary)' : 'var(--bg-surface)', color: filter === f ? '#fff' : 'var(--text-secondary)', borderColor: filter === f ? 'var(--text-primary)' : 'var(--border)' }}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        {/* Session table */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, boxShadow: 'var(--shadow-sm)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>
              <Calendar size={32} style={{ marginBottom: 8, opacity: 0.3 }} />
              <p style={{ fontSize: 14, fontWeight: 600 }}>No sessions found</p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-subtle,#F8FAFC)', borderBottom: '1px solid var(--border)' }}>
                  {['Session', 'Date & Time', 'Venue', 'Host', 'Department', 'Attended', ''].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(s => (
                  <>
                    <tr key={s.id} style={{ borderBottom: '1px solid #F8FAFC', cursor: 'pointer', transition: 'background 0.12s' }}
                      onClick={() => toggleExpand(s.id)}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-subtle,#F8FAFC)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '12px 16px' }}>
                        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{s.title}</p>
                        <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 99, background: s.session_category === 'quick_connect' ? '#FEF3C7' : '#DBEAFE', color: s.session_category === 'quick_connect' ? '#92400E' : '#1D4ED8' }}>
                          {s.session_category === 'quick_connect' ? 'Quick Connect' : 'Training'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>
                        {fmtDate(s.scheduled_date)}{s.scheduled_time ? ` · ${fmtTime(s.scheduled_time)}` : ''}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>{s.venue || '—'}</td>
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>{s.created_by_name || '—'}</td>
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>{s.department === 'all' ? 'All' : s.department}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, color: (s.attendance_count || 0) > 0 ? '#059669' : 'var(--text-muted)' }}>
                          {s.attendance_count ?? 0}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <ChevronDown size={14} style={{ color: 'var(--text-muted)', transform: expanded === s.id ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                      </td>
                    </tr>

                    {/* Expanded attendance list */}
                    {expanded === s.id && (
                      <tr key={`${s.id}-att`}>
                        <td colSpan={7} style={{ padding: '0 16px 16px', background: 'var(--bg-subtle,#F8FAFC)' }}>
                          {attLoading ? (
                            <div style={{ padding: 20, textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
                          ) : attendance.length === 0 ? (
                            <p style={{ padding: 16, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>No attendance records</p>
                          ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8, paddingTop: 8 }}>
                              {attendance.map((a, i) => (
                                <div key={a.id || i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: 'var(--bg-surface)', borderRadius: 8, border: '1px solid var(--border)' }}>
                                  <div style={{ width: 24, height: 24, borderRadius: '50%', background: a.is_present ? '#ECFDF5' : '#FEF2F2', color: a.is_present ? '#059669' : '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
                                    {a.is_present ? '✓' : '✗'}
                                  </div>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.user_name || '—'}</p>
                                    <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                      via {a.source || 'code'}
                                      {a.distance_m != null && ` · ${Math.round(a.distance_m)}m from venue`}
                                      {a.location_unverified && <span style={{ color: '#D97706' }}> · location unverified</span>}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
