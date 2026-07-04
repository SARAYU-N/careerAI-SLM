import { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { Users, Calendar, Building2, Search, Download, Star, TrendingUp } from 'lucide-react';
// Star used for 100% rows inline
import AdminLayout from '../../components/admin/AdminLayout';

const normDept = s => (s || '').toLowerCase().replace(/&/g, 'and').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();

const fmtDate = ts => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); } catch { return '—'; }
};


function SessionHeader({ session: s, index, thStyle }) {
  const [show, setShow] = useState(false);

  return (
    <th
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      style={{
        ...thStyle,
        minWidth: 44, maxWidth: 44, textAlign: 'center',
        padding: '8px 2px',
        borderLeft: '1px solid var(--border, #F1F5F9)',
        position: 'relative',
        cursor: 'pointer',
      }}>
      <div style={{
        width: 28, height: 28, borderRadius: 6, margin: '0 auto 4px',
        background: 'var(--bg-surface-2, #F1F5F9)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, fontWeight: 700, color: 'var(--text-secondary, #475569)',
      }}>
        S{index + 1}
      </div>
      <div style={{ fontSize: 9, color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.2 }}>
        {fmtDate(s.scheduled_date)}
      </div>
      {show && (
        <div style={{
          position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)',
          zIndex: 50, background: '#0F172A', color: '#F8FAFC',
          padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 500,
          whiteSpace: 'nowrap', boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
          pointerEvents: 'none', textTransform: 'none', letterSpacing: 0, lineHeight: 1.5,
        }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{s.title}</div>
          <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
            {fmtDate(s.scheduled_date)} · {s.department === 'all' ? 'All Depts' : s.department}
          </div>
        </div>
      )}
    </th>
  );
}


export default function AdminAttendanceDirectory() {
  const [data, setData]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState('');
  const [activeDept, setActiveDept] = useState('all');

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get('/api/academy/attendance-directory');
        setData(res.data);
      } catch { /* silent */ }
      finally { setLoading(false); }
    })();
  }, []);

  const deptMap = useMemo(() => {
    if (!data) return {};
    const m = {};
    data.departments.forEach(d => { m[d.id] = d.name; });
    return m;
  }, [data]);

  const deptTabs = useMemo(() => {
    if (!data) return [];
    const names = data.departments.map(d => d.name).sort();
    return ['All Departments', ...names];
  }, [data]);

  const sortedSessions = useMemo(() => {
    if (!data) return [];
    return [...data.sessions].sort((a, b) => new Date(a.scheduled_date) - new Date(b.scheduled_date));
  }, [data]);

  const filteredSessions = useMemo(() => {
    if (activeDept === 'all') return sortedSessions;
    const nd = normDept(activeDept);
    return sortedSessions.filter(s => {
      const sd = normDept(s.department);
      return sd === 'all' || sd === nd;
    });
  }, [sortedSessions, activeDept]);

  const attMatrix = useMemo(() => {
    if (!data) return {};
    const m = {};
    data.attendance.forEach(a => {
      if (!m[a.uid]) m[a.uid] = {};
      m[a.uid][a.sid] = a.p;
    });
    return m;
  }, [data]);

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.toLowerCase().trim();

    let users = data.users;
    if (activeDept !== 'all') {
      const deptId = data.departments.find(d => d.name.toLowerCase() === activeDept.toLowerCase())?.id;
      if (deptId) users = users.filter(u => u.dept_id === deptId);
      else users = [];
    }

    if (q) {
      users = users.filter(u =>
        u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.emp_id?.toLowerCase().includes(q)
      );
    }

    return users.map(u => {
      let attended = 0;
      let applicable = 0;
      const results = {};
      const userDeptName = deptMap[u.dept_id] || '';

      filteredSessions.forEach(s => {
        const sd = normDept(s.department);
        const isApplicable = sd === 'all' || sd === normDept(userDeptName);
        if (isApplicable) {
          applicable++;
          const val = attMatrix[u.id]?.[s.id];
          results[s.id] = val === undefined ? false : val;
          if (val === true) attended++;
        } else {
          results[s.id] = null;
        }
      });

      return {
        ...u,
        deptName: userDeptName || 'Unassigned',
        results,
        attended,
        applicable,
        pct: applicable > 0 ? Math.round((attended / applicable) * 100) : 0,
      };
    }).sort((a, b) => a.deptName.localeCompare(b.deptName) || a.name.localeCompare(b.name));
  }, [data, search, activeDept, filteredSessions, attMatrix, deptMap]);

  const departmentGroups = useMemo(() => {
    const groups = {};
    rows.forEach(r => {
      const key = r.deptName;
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    });
    return Object.entries(groups)
      .sort(([a], [b]) => a === 'Unassigned' ? 1 : b === 'Unassigned' ? -1 : a.localeCompare(b));
  }, [rows]);

  const totalInterns = rows.length;
  const avgPct = useMemo(() => {
    const withSessions = rows.filter(u => u.applicable > 0);
    if (!withSessions.length) return 0;
    return Math.round(withSessions.reduce((s, u) => s + u.pct, 0) / withSessions.length);
  }, [rows]);

  const pctColor = p => p >= 80 ? '#059669' : p >= 50 ? '#B45309' : '#DC2626';
  const pctBg    = p => p >= 80 ? '#F0FDF4' : p >= 50 ? '#FFFBEB' : '#FEF2F2';

  const downloadCSV = () => {
    if (!rows.length) return;
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Intern', 'Department', ...filteredSessions.map(s => s.title), 'Attended', 'Applicable', '%'];
    const lines = [header.map(esc).join(',')];
    rows.forEach(r => {
      const cells = [r.name, r.deptName, ...filteredSessions.map(s => { const v = r.results[s.id]; return v === true ? 'P' : v === false ? 'A' : '-'; }), r.attended, r.applicable, r.pct];
      lines.push(cells.map(esc).join(','));
    });
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const label = activeDept === 'all' ? 'All_Departments' : activeDept.replace(/\s+/g, '_');
    a.download = `Attendance_Directory_${label}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const thStyle = {
    padding: '10px 8px', fontSize: 10, fontWeight: 700,
    color: 'var(--text-muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.05em',
    borderBottom: '2px solid var(--border-md, #E2E8F0)',
    background: 'var(--bg-surface, #fff)', whiteSpace: 'nowrap',
    position: 'sticky', top: 0, zIndex: 5,
  };

  const tdStyle = {
    padding: '10px 8px', fontSize: 13, borderBottom: '1px solid var(--border, #F1F5F9)',
    color: 'var(--text-primary, #0F172A)',
  };

  const stickyCol = {
    position: 'sticky', left: 0, zIndex: 6,
    background: 'var(--bg-surface, #fff)',
    borderRight: '1px solid var(--border-md, #E2E8F0)',
  };

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1500, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
              Attendance Directory
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Intern attendance across all sessions — department-wise breakdown.
            </p>
          </div>
          <button onClick={downloadCSV} disabled={!rows.length}
            className="pf-btn-secondary"
            style={{ fontSize: 12, padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 6, opacity: rows.length ? 1 : 0.4 }}>
            <Download size={14} /> Export CSV
          </button>
        </div>

        {/* Summary cards row */}
        <div style={{ display: 'grid', gridTemplateColumns: activeDept !== 'all' ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)', gap: 14, marginBottom: 20 }}>
          {[
            { label: 'Total Interns', value: totalInterns, icon: Users, color: '#0EA5E9', bg: '#E0F2FE' },
            { label: 'Sessions', value: filteredSessions.length, icon: Calendar, color: '#8B5CF6', bg: '#EDE9FE' },
            ...(activeDept !== 'all' ? [{ label: 'Avg Attendance', value: `${avgPct}%`, icon: TrendingUp, color: pctColor(avgPct), bg: pctBg(avgPct) }] : []),
          ].map(c => (
            <div key={c.label} style={{
              background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14,
              padding: '18px 20px', boxShadow: 'var(--shadow-sm)',
              transition: 'transform 0.2s, box-shadow 0.2s', cursor: 'default',
            }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', marginBottom: 14 }}>
                <div style={{ width: 40, height: 40, background: c.bg, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <c.icon size={18} style={{ color: c.color }} />
                </div>
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.02em' }}>
                {c.value}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 5, fontWeight: 500 }}>{c.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs + search */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 0, background: 'var(--bg-surface-2, #F1F5F9)', borderRadius: 10, padding: 3, flexWrap: 'wrap' }}>
            {deptTabs.map(tab => {
              const isActive = (tab === 'All Departments' && activeDept === 'all') || tab.toLowerCase() === activeDept.toLowerCase();
              return (
                <button key={tab}
                  onClick={() => setActiveDept(tab === 'All Departments' ? 'all' : tab)}
                  style={{
                    padding: '7px 14px', fontSize: 12,
                    fontWeight: isActive ? 700 : 500,
                    color: isActive ? '#fff' : 'var(--text-muted, #64748B)',
                    background: isActive ? '#0F172A' : 'transparent',
                    border: 'none', borderRadius: 7, cursor: 'pointer',
                    transition: 'all 0.15s', whiteSpace: 'nowrap',
                  }}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <div style={{ position: 'relative', flex: 1, maxWidth: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input className="pf-input" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or email…" style={{ fontSize: 12, paddingLeft: 32, width: '100%' }} />
          </div>
        </div>

        {/* Spreadsheet */}
        <div style={{
          background: 'var(--bg-surface, #fff)',
          border: '1px solid var(--border-md, #E2E8F0)',
          borderRadius: 12,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-sm)',
        }}>
          {loading ? (
            <div style={{ padding: 60, textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
          ) : rows.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>
              <Users size={32} style={{ marginBottom: 10, opacity: 0.25 }} />
              <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-secondary)' }}>No attendance data yet</p>
              <p style={{ fontSize: 12, marginTop: 4 }}>Complete a session and mark attendance to see data here.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto', maxHeight: 600 }}>
              <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, ...stickyCol, zIndex: 12, minWidth: 220, textAlign: 'left', paddingLeft: 16 }}>
                      Intern
                    </th>
                    {activeDept === 'all' && (
                      <th style={{ ...thStyle, minWidth: 130, textAlign: 'left' }}>Department</th>
                    )}
                    {filteredSessions.map((s, i) => (
                      <SessionHeader key={s.id} session={s} index={i} thStyle={thStyle} />
                    ))}
                    <th style={{ ...thStyle, minWidth: 74, textAlign: 'center', borderLeft: '2px solid var(--border-md, #E2E8F0)' }}>
                      Score
                    </th>
                    <th style={{ ...thStyle, minWidth: 54, textAlign: 'center' }}>%</th>
                  </tr>
                </thead>

                <tbody>
                  {departmentGroups.map(([deptName, interns]) => (
                    <>{/* Department header */}
                      {activeDept === 'all' && (
                        <tr key={`dh-${deptName}`}>
                          <td colSpan={filteredSessions.length + (activeDept === 'all' ? 4 : 3)} style={{
                            padding: '8px 16px',
                            background: 'var(--bg-surface-2, #F8FAFC)',
                            borderTop: '2px solid var(--border-md, #E2E8F0)',
                            borderBottom: '1px solid var(--border, #E2E8F0)',
                            fontSize: 11, fontWeight: 700,
                            color: 'var(--text-secondary, #475569)',
                            textTransform: 'uppercase', letterSpacing: '0.06em',
                          }}>
                            <Building2 size={12} style={{ marginRight: 6, verticalAlign: 'middle', opacity: 0.5 }} />
                            {deptName}
                            <span style={{ fontWeight: 500, color: 'var(--text-muted)', marginLeft: 6 }}>({interns.length})</span>
                          </td>
                        </tr>
                      )}

                      {/* Intern rows */}
                      {interns.map((intern, rowIdx) => (
                        <tr key={intern.id}
                          style={{
                            background: rowIdx % 2 === 1 ? 'var(--bg-surface-2, #FAFBFC)' : 'transparent',
                            transition: 'background 0.12s',
                          }}
                          onMouseEnter={e => e.currentTarget.style.background = '#EFF6FF'}
                          onMouseLeave={e => e.currentTarget.style.background = rowIdx % 2 === 1 ? 'var(--bg-surface-2, #FAFBFC)' : 'transparent'}
                        >
                          <td style={{ ...tdStyle, ...stickyCol, paddingLeft: 16, fontWeight: 600, fontSize: 13, background: 'inherit' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{
                                width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                                background: intern.applicable > 0 && intern.pct === 100 ? '#F0FDF4' : 'var(--bg-surface-2, #F1F5F9)',
                                color: intern.applicable > 0 && intern.pct === 100 ? '#16A34A' : 'var(--text-muted)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: 10, fontWeight: 700,
                              }}>
                                {intern.name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                              </div>
                              <span>{intern.name || '—'}</span>
                              {intern.applicable > 0 && intern.pct === 100 && (
                                <Star size={11} style={{ color: '#EAB308', fill: '#EAB308', flexShrink: 0 }} />
                              )}
                            </div>
                          </td>
                          {activeDept === 'all' && (
                            <td style={{ ...tdStyle, fontSize: 11, background: 'inherit' }}>
                              <span style={{
                                padding: '2px 8px', borderRadius: 99, fontSize: 10, fontWeight: 600,
                                background: 'var(--bg-surface-2, #F1F5F9)', color: 'var(--text-secondary)',
                              }}>
                                {intern.deptName}
                              </span>
                            </td>
                          )}
                          {filteredSessions.map(s => {
                            const val = intern.results[s.id];
                            return (
                              <td key={s.id} style={{
                                ...tdStyle, textAlign: 'center',
                                borderLeft: '1px solid var(--border, #F1F5F9)',
                                padding: '6px 2px', background: 'inherit',
                              }}>
                                {val === true ? (
                                  <div style={{ width: 22, height: 22, borderRadius: '50%', margin: '0 auto', background: '#F0FDF4', color: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>P</div>
                                ) : val === false ? (
                                  <div style={{ width: 22, height: 22, borderRadius: '50%', margin: '0 auto', background: '#FEF2F2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>A</div>
                                ) : (
                                  <span style={{ color: 'var(--text-muted, #D4D4D8)', fontSize: 14 }}>·</span>
                                )}
                              </td>
                            );
                          })}
                          <td style={{
                            ...tdStyle, textAlign: 'center', background: 'inherit',
                            borderLeft: '2px solid var(--border-md, #E2E8F0)',
                            fontFamily: 'var(--font-mono, monospace)', fontWeight: 700, fontSize: 12,
                            color: intern.applicable === 0 ? 'var(--text-muted)' : 'var(--text-primary)',
                          }}>
                            {intern.applicable > 0 ? `${intern.attended}/${intern.applicable}` : '—'}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'center', background: 'inherit' }}>
                            {intern.applicable > 0 ? (
                              <span style={{
                                display: 'inline-block', padding: '3px 10px', borderRadius: 99,
                                fontFamily: 'var(--font-mono, monospace)', fontSize: 11, fontWeight: 700,
                                color: pctColor(intern.pct), background: pctBg(intern.pct),
                              }}>
                                {intern.pct}%
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
