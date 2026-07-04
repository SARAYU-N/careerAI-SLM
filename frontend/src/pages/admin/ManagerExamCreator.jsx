import { useState, useEffect } from 'react';
import axios from 'axios';
import ConfirmModal from '../../components/shared/ConfirmModal';
import SearchInput from '../../components/shared/SearchInput';
import {
  Upload, Trash2, CheckCircle, Loader2, ClipboardList, X, Zap,
  ChevronDown, ChevronUp, Users, Bell, BarChart2,
  Clock, CheckCircle2, Target, UserCheck, Sparkles, Send,
  ListChecks, AlignLeft, Bug, Code2, Plus, ArrowLeft, ChevronRight, FileText, Type,
} from 'lucide-react';
import { toast } from 'sonner';
import AdminLayout from '../../components/admin/AdminLayout';

const DIFFICULTY_OPTIONS = [
  { value: 'beginner',     label: 'Beginner',     color: '#10B981', bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.2)' },
  { value: 'intermediate', label: 'Intermediate', color: '#6366F1', bg: 'rgba(99,102,241,0.08)', border: 'rgba(99,102,241,0.2)' },
  { value: 'advanced',     label: 'Advanced',     color: '#E11D48',  bg: 'rgba(225,29,72,0.08)',  border: 'rgba(225,29,72,0.2)' },
];

const scoreColor = s => s >= 75 ? '#059669' : s >= 50 ? '#6366F1' : '#E11D48';
const scoreBg    = s => s >= 75 ? 'rgba(5,150,105,0.08)' : s >= 50 ? 'rgba(99,102,241,0.08)' : 'rgba(225,29,72,0.08)';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'; } catch { return '—'; } };

const Q_TYPES = [
  { key: 'mcq',        label: 'MCQ',          desc: 'Pick the correct option',        icon: ListChecks, color: '#3B82F6', bg: 'rgba(59,130,246,0.06)',  border: 'rgba(59,130,246,0.2)',  max: 15, defaultCount: 5 },
  { key: 'saq',        label: 'Short Answer', desc: 'Free-text response',             icon: AlignLeft,  color: '#8B5CF6', bg: 'rgba(139,92,246,0.06)',  border: 'rgba(139,92,246,0.2)',  max: 8,  defaultCount: 2 },
  { key: 'code_debug', label: 'Code Debug',   desc: 'Find & fix the bug',             icon: Bug,        color: '#E11D48', bg: 'rgba(225,29,72,0.06)',   border: 'rgba(225,29,72,0.2)',   max: 5,  defaultCount: 2, needsTech: true },
  { key: 'coding',     label: 'Coding',       desc: 'Write code from scratch',        icon: Code2,      color: '#059669', bg: 'rgba(5,150,105,0.06)',   border: 'rgba(5,150,105,0.2)',   max: 5,  defaultCount: 2, needsTech: true },
];

const ASSIGN_MODES = [
  { value: 'all',        label: 'All Trainees',   icon: Users,     desc: 'Assign to every active trainee' },
  { value: 'department', label: 'By Department',  icon: Target,    desc: 'Filter by department' },
  { value: 'users',      label: 'Specific Users', icon: UserCheck, desc: 'Search and pick individuals' },
];

/* ── Exam analytics row ── */
function ExamAnalyticsRow({ exam, onDelete, deleting }) {
  const [expanded,     setExpanded]     = useState(false);
  const [stats,        setStats]        = useState(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [notifying,    setNotifying]    = useState(false);
  const [assigning,    setAssigning]    = useState(false);
  const [deadline,     setDeadline]     = useState('');
  const [activeTab,    setActiveTab]    = useState('assign');

  const [assignMode,   setAssignMode]   = useState('all');
  const [deptFilter,   setDeptFilter]   = useState([]);
  const [pickedUsers,  setPickedUsers]  = useState([]);
  const [allUsers,     setAllUsers]     = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch,   setUserSearch]   = useState('');
  const [departments,  setDepartments]  = useState([]);

  const examId = exam._id || exam.id;

  const loadStats = async () => {
    if (stats) { setExpanded(o => !o); return; }
    setLoadingStats(true);
    setExpanded(true);
    try {
      const res = await axios.get(`/api/admin-exams/assigned-exams/by-exam/${examId}`);
      setStats(res.data);
    } catch { toast.error('Failed to load exam analytics'); setExpanded(false); }
    finally { setLoadingStats(false); }
  };

  const handleModeChange = async (m) => {
    setAssignMode(m);
    if (m === 'users' && !allUsers && !loadingUsers) {
      setLoadingUsers(true);
      try {
        const r = await axios.get('/api/admin/users?role=candidate&limit=100');
        const raw = r.data?.data || r.data || [];
        setAllUsers(Array.isArray(raw) ? raw : raw.users || []);
      } catch { setAllUsers([]); }
      finally { setLoadingUsers(false); }
    }
    if (m === 'department' && departments.length === 0) {
      try {
        const r = await axios.get('/api/departments?is_active=true');
        setDepartments(r.data?.departments || []);
      } catch { setDepartments([]); }
    }
  };

  const handleAssign = async () => {
    if (assignMode === 'department' && !deptFilter.length) { toast.warning('Select at least one department'); return; }
    if (assignMode === 'users'      && !pickedUsers.length)  { toast.warning('Select at least one trainee'); return; }

    setAssigning(true);
    try {
      const fd = new FormData();
      fd.append('mode', assignMode);
      if (deadline) fd.append('deadline', deadline);
      if (assignMode === 'department') fd.append('department', deptFilter.join(','));
      if (assignMode === 'users')      fd.append('user_ids', pickedUsers.join(','));
      const res = await axios.post(`/api/admin-exams/exams/${examId}/assign`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const { assigned, skipped } = res.data;
      toast.success(`Assigned to ${assigned} candidate(s)${skipped ? ` · ${skipped} already assigned` : ''}`);
      setStats(null);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Assignment failed');
    } finally { setAssigning(false); }
  };

  const handleNotifyPending = async () => {
    if (!stats?.assignments) return;
    const pending = stats.assignments.filter(a => a.status === 'pending');
    if (!pending.length) { toast.info('No pending candidates to notify'); return; }
    setNotifying(true);
    try {
      await axios.post('/api/notifications', {
        user_ids: pending.map(a => a.user_id),
        type: 'exam_reminder',
        category: 'exams',
        priority: 'high',
        title: 'Exam Reminder',
        message: `Reminder: You have a pending exam — "${exam.title}". Please complete it soon.`,
        action_url: '/exams',
        metadata: { exam_id: examId, exam_title: exam.title },
      });
      toast.success(`Notified ${pending.length} candidate(s)`);
    } catch { toast.error('Failed to send notifications'); }
    finally { setNotifying(false); }
  };

  const toggleUser = (uid) => setPickedUsers(prev => prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]);

  const diff = DIFFICULTY_OPTIONS.find(o => o.value === exam.difficulty) ?? DIFFICULTY_OPTIONS[1];
  const pct = stats ? Math.round((stats.attempted / Math.max(stats.total_assigned, 1)) * 100) : null;
  const avgScore = stats?.assignments?.filter(a => a.score != null).length
    ? Math.round(stats.assignments.filter(a => a.score != null).reduce((s, a) => s + a.score, 0) / stats.assignments.filter(a => a.score != null).length)
    : null;

  return (
    <div style={{
      background: '#fff',
      border: '1px solid rgba(99,102,241,0.08)',
      borderRadius: 14,
      overflow: 'hidden',
      boxShadow: '0 1px 3px rgba(99,102,241,0.06), 0 1px 2px rgba(0,0,0,0.04)',
      transition: 'box-shadow 0.2s ease, border-color 0.2s ease',
    }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(99,102,241,0.10), 0 1px 3px rgba(0,0,0,0.04)'; e.currentTarget.style.borderColor = 'rgba(99,102,241,0.15)'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 3px rgba(99,102,241,0.06), 0 1px 2px rgba(0,0,0,0.04)'; e.currentTarget.style.borderColor = 'rgba(99,102,241,0.08)'; }}
    >
      {/* ─── Collapsed header ─── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', cursor: 'pointer' }} onClick={loadStats}>
        <div style={{
          width: 38, height: 38, borderRadius: 10,
          background: 'linear-gradient(135deg, rgba(99,102,241,0.1) 0%, rgba(139,92,246,0.1) 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <ClipboardList size={17} style={{ color: '#6366F1' }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 3 }}>{exam.title}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: '#64748B' }}>Topic: <b>{exam.topic}</b></span>
            <span style={{ fontSize: 11, fontWeight: 600, background: diff.bg, color: diff.color, padding: '1px 8px', borderRadius: 99, border: `1px solid ${diff.border}` }}>{diff.label}</span>
            {pct !== null && (
              <span style={{ fontSize: 11, color: '#64748B' }}>
                Completion: <b style={{ color: pct >= 75 ? '#059669' : pct >= 40 ? '#6366F1' : '#E11D48' }}>{pct}%</b>
              </span>
            )}
            <span style={{ fontSize: 11, color: '#94A3B8' }}>{fmtDate(exam.created_at)}</span>
          </div>
        </div>
        {stats && (
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#059669', background: 'rgba(5,150,105,0.08)', padding: '2px 9px', borderRadius: 99 }}>{stats.attempted} done</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#6366F1', background: 'rgba(99,102,241,0.08)', padding: '2px 9px', borderRadius: 99 }}>{stats.missed} pending</span>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {loadingStats
            ? <Loader2 size={14} style={{ color: '#94A3B8', animation: 'spin 0.8s linear infinite' }} />
            : expanded ? <ChevronUp size={14} style={{ color: '#94A3B8' }} /> : <ChevronDown size={14} style={{ color: '#94A3B8' }} />
          }
          <button onClick={e => { e.stopPropagation(); onDelete(exam._id || exam.id, exam.title); }} disabled={deleting}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#CBD5E1', padding: '6px 8px', borderRadius: 7, transition: 'all 0.15s ease', display: 'flex' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(225,29,72,0.06)'; e.currentTarget.style.color = '#E11D48'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#CBD5E1'; }}
          >
            {deleting ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Trash2 size={14} />}
          </button>
        </div>
      </div>

      {/* ─── Expanded panel ─── */}
      {expanded && stats && (
        <div style={{ borderTop: '1px solid rgba(99,102,241,0.06)' }}>

          {/* ── Compact stats bar ── */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 0,
            background: 'linear-gradient(135deg, #F8FAFC 0%, rgba(99,102,241,0.03) 100%)',
            borderBottom: '1px solid rgba(99,102,241,0.06)',
          }}>
            {[
              { label: 'Assigned',  value: stats.total_assigned, color: '#3B82F6' },
              { label: 'Completed', value: stats.attempted,      color: '#059669' },
              { label: 'Pending',   value: stats.missed,         color: '#6366F1' },
              { label: 'Avg Score', value: avgScore != null ? `${avgScore}%` : '—', color: '#8B5CF6' },
            ].map(({ label, value, color }, idx) => (
              <div key={label} style={{
                flex: 1, padding: '10px 12px', textAlign: 'center',
                borderRight: idx < 3 ? '1px solid rgba(99,102,241,0.06)' : 'none',
              }}>
                <div style={{ fontSize: 16, fontWeight: 800, color, fontFamily: 'var(--font-display)', lineHeight: 1 }}>{value}</div>
                <div style={{ fontSize: 9, color: '#94A3B8', fontWeight: 500, marginTop: 3, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
              </div>
            ))}
          </div>

          {/* ── Tab bar ── */}
          <div style={{
            display: 'flex', gap: 0,
            borderBottom: '1px solid rgba(99,102,241,0.06)',
            background: '#fff',
          }}>
            {[
              { key: 'assign',  label: 'Assign Exam',    icon: Send },
              { key: 'results', label: 'Trainee Results', icon: BarChart2, count: stats.assignments?.length || 0 },
            ].map(tab => {
              const active = activeTab === tab.key;
              return (
                <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
                  flex: 1, padding: '9px 12px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 12, fontWeight: active ? 700 : 500, fontFamily: 'var(--font-body)',
                  color: active ? '#4F46E5' : '#94A3B8',
                  borderBottom: active ? '2px solid #4F46E5' : '2px solid transparent',
                  transition: 'all 0.15s ease',
                }}>
                  <tab.icon size={13} />
                  {tab.label}
                  {tab.count != null && tab.count > 0 && (
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 99,
                      background: active ? 'rgba(79,70,229,0.1)' : 'rgba(148,163,184,0.15)',
                      color: active ? '#4F46E5' : '#94A3B8',
                    }}>{tab.count}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* ── Tab content ── */}
          <div style={{ padding: '14px 16px 16px' }}>

            {/* ──── ASSIGN TAB ──── */}
            {activeTab === 'assign' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

                {/* Mode selector */}
                <div>
                  <p style={{ fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Target Audience</p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {ASSIGN_MODES.map(m => {
                      const active = assignMode === m.value;
                      const MIcon = m.icon;
                      return (
                        <button key={m.value} onClick={() => handleModeChange(m.value)}
                          style={{
                            flex: 1, padding: '8px 10px', borderRadius: 8, border: 'none', fontSize: 11, fontWeight: 600,
                            cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'var(--font-body)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                            background: active ? 'linear-gradient(135deg, #4F46E5, #6366F1)' : '#F8FAFC',
                            color: active ? '#fff' : '#64748B',
                            boxShadow: active ? '0 2px 8px rgba(79,70,229,0.25)' : 'inset 0 0 0 1px rgba(0,0,0,0.06)',
                          }}>
                          <MIcon size={13} />
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Department multi-select */}
                {assignMode === 'department' && (
                  <div>
                    <p style={{ fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Select Departments</p>

                    {deptFilter.length > 0 && (
                      <p style={{ fontSize: 11, color: '#6366F1', fontWeight: 600, marginBottom: 8 }}>
                        {deptFilter.length} selected
                        <button onClick={() => setDeptFilter([])} style={{ background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', fontSize: 11, marginLeft: 8, fontFamily: 'var(--font-body)' }}>Clear</button>
                      </p>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 180, overflowY: 'auto' }}>
                      {departments.map(d => {
                        const checked = deptFilter.includes(d.name);
                        return (
                          <label key={d.id}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
                              borderRadius: 8, cursor: 'pointer', transition: 'all 0.12s',
                              background: checked ? 'rgba(99,102,241,0.06)' : 'transparent',
                              border: checked ? '1px solid rgba(99,102,241,0.2)' : '1px solid #F1F5F9',
                            }}>
                            <input type="checkbox" checked={checked}
                              onChange={() => setDeptFilter(prev =>
                                checked ? prev.filter(n => n !== d.name) : [...prev, d.name]
                              )}
                              style={{ accentColor: '#6366F1', width: 15, height: 15 }}
                            />
                            <span style={{ fontSize: 13, fontWeight: checked ? 600 : 400, color: checked ? '#4338CA' : '#334155' }}>{d.name}</span>
                          </label>
                        );
                      })}
                      {departments.length === 0 && (
                        <p style={{ fontSize: 12, color: '#94A3B8', padding: '12px 0', textAlign: 'center' }}>No departments found.</p>
                      )}
                    </div>
                  </div>
                )}

                {/* User search + pick */}
                {assignMode === 'users' && (
                  <div>
                    <p style={{ fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Select Trainees</p>
                    {loadingUsers ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 0', color: '#94A3B8', fontSize: 13 }}>
                        <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> Loading trainees…
                      </div>
                    ) : (
                      <>
                        <div style={{ marginBottom: 10 }}>
                          <SearchInput value={userSearch} onChange={setUserSearch} placeholder="Search by name or email…" />
                        </div>

                        {pickedUsers.length > 0 && (
                          <p style={{ fontSize: 11, color: '#6366F1', fontWeight: 600, marginBottom: 8 }}>
                            {pickedUsers.length} selected
                            <button onClick={() => setPickedUsers([])} style={{ background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', fontSize: 11, marginLeft: 8, fontFamily: 'var(--font-body)' }}>Clear</button>
                          </p>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 180, overflowY: 'auto' }}>
                          {(allUsers || [])
                            .filter(u => {
                              if (!userSearch.trim()) return true;
                              const q = userSearch.toLowerCase();
                              return u.full_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
                            })
                            .map(u => {
                              const uid = u._id || u.id;
                              const checked = pickedUsers.includes(uid);
                              return (
                                <label key={uid}
                                  style={{
                                    display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
                                    borderRadius: 8, cursor: 'pointer', transition: 'all 0.12s',
                                    background: checked ? 'rgba(99,102,241,0.06)' : 'transparent',
                                    border: checked ? '1px solid rgba(99,102,241,0.2)' : '1px solid #F1F5F9',
                                  }}>
                                  <input type="checkbox" checked={checked} onChange={() => toggleUser(uid)} style={{ accentColor: '#6366F1', width: 15, height: 15 }} />
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <p style={{ fontSize: 13, fontWeight: checked ? 600 : 400, color: checked ? '#4338CA' : '#334155' }}>{u.full_name}</p>
                                    <p style={{ fontSize: 11, color: '#94A3B8' }}>{u.email}</p>
                                  </div>
                                </label>
                              );
                            })}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Deadline */}
                <div>
                  <p style={{ fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Deadline</p>
                  <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)}
                    className="pf-input" style={{ fontSize: 13, padding: '8px 12px', width: '100%' }} />
                </div>

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: 8, paddingTop: 2 }}>
                  <button onClick={handleAssign} disabled={assigning}
                    style={{
                      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                      padding: '9px 16px', borderRadius: 8,
                      background: assigning ? '#94A3B8' : 'linear-gradient(135deg, #4F46E5, #6366F1)',
                      color: '#fff', border: 'none', fontSize: 13, fontWeight: 600,
                      cursor: assigning ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)',
                      transition: 'all 0.15s',
                      boxShadow: assigning ? 'none' : '0 2px 8px rgba(79,70,229,0.25)',
                    }}>
                    {assigning ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Send size={14} />}
                    {assigning ? 'Assigning…' : 'Assign Exam'}
                  </button>
                  {stats.missed > 0 && (
                    <button onClick={handleNotifyPending} disabled={notifying}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                        padding: '9px 14px', borderRadius: 8,
                        background: notifying ? '#94A3B8' : 'linear-gradient(135deg, #8B5CF6, #A78BFA)',
                        color: '#fff', border: 'none', fontSize: 13, fontWeight: 600,
                        cursor: notifying ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)',
                        transition: 'all 0.15s',
                        boxShadow: notifying ? 'none' : '0 2px 8px rgba(139,92,246,0.25)',
                        whiteSpace: 'nowrap',
                      }}>
                      {notifying ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Bell size={14} />}
                      Notify {stats.missed}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ──── RESULTS TAB ──── */}
            {activeTab === 'results' && (
              <div>
                {stats.assignments?.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
                    {stats.assignments.map((a, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px',
                        background: '#FAFBFC', borderRadius: 10,
                        border: `1px solid ${a.status === 'completed' ? 'rgba(5,150,105,0.1)' : 'rgba(99,102,241,0.08)'}`,
                        transition: 'background 0.12s',
                      }}
                        onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                        onMouseLeave={e => e.currentTarget.style.background = '#FAFBFC'}
                      >
                        <div style={{
                          width: 30, height: 30, borderRadius: '50%',
                          background: a.status === 'completed'
                            ? 'linear-gradient(135deg, rgba(5,150,105,0.12), rgba(16,185,129,0.08))'
                            : 'linear-gradient(135deg, rgba(99,102,241,0.12), rgba(139,92,246,0.08))',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>
                          {a.status === 'completed'
                            ? <CheckCircle2 size={14} style={{ color: '#059669' }} />
                            : <Clock size={14} style={{ color: '#6366F1' }} />}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 13, fontWeight: 600, color: '#0F172A' }}>{a.user_name || 'Unknown'}</p>
                          <p style={{ fontSize: 11, color: '#94A3B8' }}>{a.user_email}</p>
                        </div>
                        {a.status === 'completed' && a.score != null ? (
                          <span style={{
                            fontSize: 13, fontWeight: 800, color: scoreColor(a.score), background: scoreBg(a.score),
                            padding: '4px 12px', borderRadius: 99,
                          }}>
                            {Math.round(a.score)}%
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, fontWeight: 600, color: '#6366F1', background: 'rgba(99,102,241,0.08)', padding: '3px 10px', borderRadius: 99 }}>Pending</span>
                        )}
                        {a.submitted_at && <span style={{ fontSize: 10, color: '#94A3B8', flexShrink: 0 }}>{fmtDate(a.submitted_at)}</span>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '32px 16px' }}>
                    <BarChart2 size={24} style={{ color: '#CBD5E1', marginBottom: 8 }} />
                    <p style={{ fontSize: 13, color: '#94A3B8' }}>No trainees assigned yet</p>
                    <p style={{ fontSize: 12, color: '#CBD5E1', marginTop: 4 }}>Switch to "Assign Exam" to get started</p>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
}

export default function ManagerExamCreator() {
  const [view,        setView]        = useState('list');
  const [step,        setStep]        = useState(1);
  const [exams,       setExams]       = useState([]);
  const [loadingExams,setLoadingExams]= useState(true);
  const [generating,  setGenerating]  = useState(false);
  const [deleting,    setDeleting]    = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const [title,       setTitle]       = useState('');
  const [difficulty,  setDifficulty]  = useState('intermediate');
  const [qTypes,      setQTypes]      = useState({
    mcq:        { on: true,  count: 5 },
    saq:        { on: false, count: 2 },
    code_debug: { on: false, count: 2 },
    coding:     { on: false, count: 2 },
  });
  const [technology,  setTechnology]  = useState('');
  const [showRef,     setShowRef]     = useState(false);
  const [refMode,     setRefMode]     = useState('upload');
  const [file,        setFile]        = useState(null);
  const [rawText,     setRawText]     = useState('');
  const [dragOver,    setDragOver]    = useState(false);

  const toggleType = key => setQTypes(prev => ({ ...prev, [key]: { ...prev[key], on: !prev[key].on } }));
  const setTypeCount = (key, delta) => {
    const cfg = Q_TYPES.find(t => t.key === key);
    setQTypes(prev => ({ ...prev, [key]: { ...prev[key], count: Math.max(1, Math.min(cfg.max, prev[key].count + delta)) } }));
  };

  const needsTech = Q_TYPES.some(t => t.needsTech && qTypes[t.key].on);
  const anyEnabled = Q_TYPES.some(t => qTypes[t.key].on);
  const totalQuestions = Q_TYPES.reduce((sum, t) => sum + (qTypes[t.key].on ? qTypes[t.key].count : 0), 0);

  const loadExams = async () => {
    setLoadingExams(true);
    try { const res = await axios.get('/api/admin-exams/exams'); setExams(res.data || []); }
    catch { setExams([]); }
    finally { setLoadingExams(false); }
  };
  useEffect(() => { loadExams(); }, []);

  const resetForm = () => {
    setTitle(''); setDifficulty('intermediate'); setTechnology('');
    setQTypes({ mcq: { on: true, count: 5 }, saq: { on: false, count: 2 }, code_debug: { on: false, count: 2 }, coding: { on: false, count: 2 } });
    setShowRef(false); setRefMode('upload'); setFile(null); setRawText(''); setStep(1);
  };
  const startCreate = () => { resetForm(); setView('create'); };
  const backToList = () => { setView('list'); };

  const handleDrop = e => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); };

  const handleCreate = async () => {
    if (!anyEnabled) { toast.warning('Enable at least one question type'); return; }
    if (needsTech && !technology.trim()) { toast.warning('Please specify the technology'); return; }

    setGenerating(true);
    const toastId = toast.loading('Generating assessment questions…');
    const autoDesc = Q_TYPES.filter(t => qTypes[t.key].on).map(t => `${t.label} (${qTypes[t.key].count})`).join(', ');
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('topic', title.trim());
      fd.append('description', autoDesc);
      fd.append('difficulty', difficulty);
      fd.append('mcq_count',        qTypes.mcq.on        ? qTypes.mcq.count        : 0);
      fd.append('saq_count',        qTypes.saq.on        ? qTypes.saq.count        : 0);
      fd.append('code_debug_count', qTypes.code_debug.on ? qTypes.code_debug.count : 0);
      fd.append('coding_count',     qTypes.coding.on     ? qTypes.coding.count     : 0);
      fd.append('technology', technology.trim());
      if (file) fd.append('document', file);
      if (rawText.trim()) fd.append('raw_text', rawText.trim());
      await axios.post('/api/admin-exams/exams', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Exam created successfully!', { id: toastId });
      resetForm(); setView('list'); loadExams();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to generate exam', { id: toastId });
    } finally { setGenerating(false); }
  };

  const handleDelete = async (examId) => {
    setDeleteConfirm(null); setDeleting(examId);
    try { await axios.delete(`/api/admin-exams/exams/${examId}`); toast.success('Exam deleted'); loadExams(); }
    catch { toast.error('Failed to delete exam'); }
    finally { setDeleting(null); }
  };

  /* ═══════════ CREATOR VIEW ═══════════ */
  if (view === 'create') {
    return (
      <AdminLayout>
        <div style={{ maxWidth: 580, margin: '0 auto', animation: 'pf-fade-up 0.3s ease both' }}>

          {/* Top bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
            <button onClick={backToList} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8,
              border: '1px solid rgba(0,0,0,0.08)', background: '#fff', color: '#64748B',
              fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font-body)', transition: 'all 0.15s',
            }}
              onMouseEnter={e => { e.currentTarget.style.background = '#F8FAFC'; e.currentTarget.style.color = '#0F172A'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#64748B'; }}
            >
              <ArrowLeft size={14} /> Back to Exams
            </button>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#94A3B8' }}>Step {step} of 2</span>
          </div>

          {/* Step indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 28 }}>
            {[
              { n: 1, label: 'Exam Setup', icon: ClipboardList },
              { n: 2, label: 'Questions', icon: Sparkles },
            ].map((s, i) => {
              const done = step > s.n;
              const active = step === s.n;
              const SIcon = s.icon;
              return (
                <div key={s.n} style={{ display: 'flex', alignItems: 'center', flex: i < 1 ? 1 : 'none' }}>
                  <div
                    onClick={() => { if (done) setStep(s.n); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8, cursor: done ? 'pointer' : 'default',
                    }}
                  >
                    <div style={{
                      width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                      background: active ? 'linear-gradient(135deg, #4F46E5, #7C3AED)' : done ? '#059669' : '#E2E8F0',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      boxShadow: active ? '0 2px 8px rgba(79,70,229,0.3)' : 'none',
                      transition: 'all 0.2s',
                    }}>
                      {done ? <CheckCircle size={15} style={{ color: '#fff' }} /> : <SIcon size={14} style={{ color: active ? '#fff' : '#94A3B8' }} />}
                    </div>
                    <span style={{ fontSize: 13, fontWeight: active ? 700 : 500, color: active ? '#0F172A' : done ? '#059669' : '#94A3B8' }}>{s.label}</span>
                  </div>
                  {i < 1 && (
                    <div style={{ flex: 1, height: 2, margin: '0 16px', background: done ? '#059669' : '#E2E8F0', borderRadius: 1, transition: 'background 0.3s' }} />
                  )}
                </div>
              );
            })}
          </div>

          {/* ── STEP 1: Exam Setup ── */}
          {step === 1 && (
            <div style={{
              background: '#fff', borderRadius: 16, padding: '32px 32px 28px',
              border: '1px solid rgba(99,102,241,0.08)',
              boxShadow: '0 4px 20px rgba(99,102,241,0.06), 0 1px 3px rgba(0,0,0,0.03)',
            }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>
                What's this exam about?
              </h2>
              <p style={{ fontSize: 13, color: '#64748B', marginBottom: 24 }}>Give it a clear title — the AI uses this to generate relevant questions.</p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div>
                  <label className="pf-form-label">Exam Title *</label>
                  <input className="pf-input" placeholder="e.g. NestJS API Development, Python Data Structures, Apex Triggers…"
                    value={title} onChange={e => setTitle(e.target.value)}
                    style={{ fontSize: 15, padding: '12px 16px' }}
                    autoFocus />
                </div>

                <div>
                  <label className="pf-form-label">Difficulty Level</label>
                  <div style={{ display: 'flex', gap: 10 }}>
                    {DIFFICULTY_OPTIONS.map(d => (
                      <button key={d.value} onClick={() => setDifficulty(d.value)}
                        style={{
                          flex: 1, padding: '12px 0', borderRadius: 10,
                          border: difficulty === d.value ? `2px solid ${d.color}` : '1.5px solid rgba(0,0,0,0.07)',
                          background: difficulty === d.value ? d.bg : '#fff',
                          color: difficulty === d.value ? d.color : '#94A3B8',
                          fontSize: 13, fontWeight: difficulty === d.value ? 700 : 500,
                          cursor: 'pointer', transition: 'all 0.18s ease', fontFamily: 'var(--font-body)',
                        }}>
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 28 }}>
                <button onClick={() => { if (!title.trim()) { toast.warning('Enter an exam title'); return; } setStep(2); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 7, padding: '11px 28px', borderRadius: 10,
                    background: 'linear-gradient(135deg, #4F46E5, #6366F1)', color: '#fff', border: 'none',
                    fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)',
                    boxShadow: '0 2px 10px rgba(79,70,229,0.3)', transition: 'all 0.15s',
                  }}>
                  Continue <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 2: Questions ── */}
          {step === 2 && (
            <div style={{
              background: '#fff', borderRadius: 16, padding: '32px 32px 28px',
              border: '1px solid rgba(99,102,241,0.08)',
              boxShadow: '0 4px 20px rgba(99,102,241,0.06), 0 1px 3px rgba(0,0,0,0.03)',
            }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>
                Choose question types
              </h2>
              <p style={{ fontSize: 13, color: '#64748B', marginBottom: 24 }}>Select what kinds of questions to include and how many of each.</p>

              {/* Type cards */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
                {Q_TYPES.map(t => {
                  const active = qTypes[t.key].on;
                  const TIcon = t.icon;
                  return (
                    <div key={t.key}
                      onClick={() => toggleType(t.key)}
                      style={{
                        padding: '14px 16px', borderRadius: 12, cursor: 'pointer',
                        border: active ? `2px solid ${t.color}` : '2px solid rgba(0,0,0,0.05)',
                        background: active ? t.bg : '#FAFBFC',
                        transition: 'all 0.18s ease',
                        opacity: active ? 1 : 0.6,
                      }}
                      onMouseEnter={e => { if (!active) { e.currentTarget.style.opacity = '0.85'; e.currentTarget.style.borderColor = t.border; } }}
                      onMouseLeave={e => { if (!active) { e.currentTarget.style.opacity = '0.6'; e.currentTarget.style.borderColor = 'rgba(0,0,0,0.05)'; } }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: active ? 12 : 0 }}>
                        <div style={{
                          width: 34, height: 34, borderRadius: 9,
                          background: active ? `${t.color}18` : 'rgba(0,0,0,0.04)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>
                          <TIcon size={16} style={{ color: active ? t.color : '#94A3B8' }} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 13, fontWeight: 700, color: active ? t.color : '#64748B', margin: 0 }}>{t.label}</p>
                          <p style={{ fontSize: 11, color: '#94A3B8', margin: 0 }}>{t.desc}</p>
                        </div>
                        <div style={{
                          width: 20, height: 20, borderRadius: 6, flexShrink: 0,
                          border: active ? `2px solid ${t.color}` : '2px solid #CBD5E1',
                          background: active ? t.color : 'transparent',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.15s',
                        }}>
                          {active && <CheckCircle size={13} style={{ color: '#fff' }} />}
                        </div>
                      </div>
                      {active && (
                        <div onClick={e => e.stopPropagation()}
                          style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 44 }}>
                          <button onClick={() => setTypeCount(t.key, -1)}
                            style={{
                              width: 28, height: 28, borderRadius: 7,
                              border: `1px solid ${t.border}`, background: t.bg,
                              cursor: 'pointer', fontSize: 15, fontWeight: 700, color: t.color,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>−</button>
                          <span style={{ minWidth: 24, textAlign: 'center', fontSize: 16, fontWeight: 800, color: t.color }}>{qTypes[t.key].count}</span>
                          <button onClick={() => setTypeCount(t.key, 1)}
                            style={{
                              width: 28, height: 28, borderRadius: 7,
                              border: `1px solid ${t.border}`, background: t.bg,
                              cursor: 'pointer', fontSize: 15, fontWeight: 700, color: t.color,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>+</button>
                          <span style={{ fontSize: 11, color: '#94A3B8' }}>questions</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {anyEnabled && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  padding: '8px 16px', background: 'rgba(99,102,241,0.04)', borderRadius: 8, marginBottom: 16,
                }}>
                  <ClipboardList size={13} style={{ color: '#6366F1' }} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#4F46E5' }}>{totalQuestions} question{totalQuestions !== 1 ? 's' : ''} total</span>
                </div>
              )}

              {/* Technology */}
              {needsTech && (
                <div style={{ marginBottom: 16 }}>
                  <label className="pf-form-label">Technology / Language *</label>
                  <input className="pf-input" placeholder="e.g. NestJS, Angular, Spring Boot, Apex, Python…"
                    value={technology} onChange={e => setTechnology(e.target.value)}
                    style={{ fontSize: 14, padding: '11px 14px' }} />
                  <p style={{ fontSize: 10, color: '#94A3B8', marginTop: 4 }}>Type anything — no restrictions. AI generates code in this technology.</p>
                </div>
              )}

              {/* Optional reference material — collapsible */}
              <div style={{ marginBottom: 20 }}>
                <button onClick={() => setShowRef(p => !p)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                    padding: '10px 14px', borderRadius: 9,
                    border: '1px dashed rgba(99,102,241,0.2)', background: showRef ? 'rgba(99,102,241,0.03)' : 'transparent',
                    cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#6366F1',
                    fontFamily: 'var(--font-body)', transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(99,102,241,0.04)'}
                  onMouseLeave={e => e.currentTarget.style.background = showRef ? 'rgba(99,102,241,0.03)' : 'transparent'}
                >
                  {showRef ? <ChevronUp size={14} /> : <Plus size={14} />}
                  Add reference material
                  <span style={{ fontSize: 10, fontWeight: 400, color: '#94A3B8', marginLeft: 'auto' }}>optional</span>
                </button>

                {showRef && (
                  <div style={{ marginTop: 10, padding: '14px', border: '1px solid rgba(99,102,241,0.08)', borderRadius: 10, background: '#FAFBFC' }}>
                    {/* Tab toggle */}
                    <div style={{ display: 'flex', gap: 4, marginBottom: 12, background: '#F1F5F9', padding: 3, borderRadius: 7 }}>
                      {[
                        { key: 'upload', label: 'Upload File', icon: Upload },
                        { key: 'paste',  label: 'Paste Text',  icon: Type },
                      ].map(m => {
                        const active = refMode === m.key;
                        const MIcon = m.icon;
                        return (
                          <button key={m.key} onClick={() => setRefMode(m.key)}
                            style={{
                              flex: 1, padding: '6px 10px', borderRadius: 5, border: 'none',
                              background: active ? '#fff' : 'transparent',
                              color: active ? '#0F172A' : '#94A3B8',
                              fontSize: 11, fontWeight: active ? 700 : 500, cursor: 'pointer',
                              fontFamily: 'var(--font-body)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                              boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none', transition: 'all 0.15s',
                            }}>
                            <MIcon size={12} /> {m.label}
                          </button>
                        );
                      })}
                    </div>

                    {refMode === 'upload' ? (
                      <div
                        className={`pf-upload-zone${dragOver ? ' drag-over' : ''}${file ? ' has-file' : ''}`}
                        style={{ padding: '16px', minHeight: 60, cursor: 'pointer' }}
                        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={handleDrop}
                        onClick={() => document.getElementById('exam-file-input').click()}
                      >
                        <input id="exam-file-input" type="file" accept=".pdf,.docx,.pptx,.txt" style={{ display: 'none' }}
                          onChange={e => { if (e.target.files[0]) setFile(e.target.files[0]); }} />
                        {file ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <FileText size={16} style={{ color: '#059669' }} />
                            <span style={{ fontSize: 12, color: '#059669', fontWeight: 500, flex: 1 }}>{file.name}</span>
                            <button onClick={e => { e.stopPropagation(); setFile(null); }}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8', display: 'flex', padding: 2 }}>
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ textAlign: 'center' }}>
                            <Upload size={16} style={{ color: '#94A3B8', marginBottom: 4 }} />
                            <p style={{ fontSize: 11, color: '#64748B', margin: 0 }}>Drag & drop or click</p>
                            <p style={{ fontSize: 10, color: '#CBD5E1', margin: '2px 0 0' }}>PDF, DOCX, PPTX, TXT</p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <textarea className="pf-textarea" rows={3}
                        placeholder="Paste notes, syllabus, or topic description…"
                        value={rawText} onChange={e => setRawText(e.target.value)}
                        style={{ fontSize: 12 }} />
                    )}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={() => setStep(1)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '11px 20px', borderRadius: 10,
                    border: '1px solid rgba(0,0,0,0.08)', background: '#fff', color: '#64748B',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)',
                  }}>
                  <ArrowLeft size={14} /> Back
                </button>
                <button onClick={handleCreate} disabled={generating}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    padding: '11px 0', borderRadius: 10, border: 'none',
                    background: generating ? '#94A3B8' : 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)',
                    color: '#fff', fontFamily: 'var(--font-body)',
                    fontSize: 14, fontWeight: 700, cursor: generating ? 'not-allowed' : 'pointer',
                    boxShadow: generating ? 'none' : '0 4px 14px rgba(79,70,229,0.35)',
                    transition: 'all 0.2s',
                  }}>
                  {generating
                    ? <><Loader2 size={16} style={{ animation: 'spin 0.8s linear infinite' }} /> Generating…</>
                    : <><Sparkles size={16} /> Generate Exam</>}
                </button>
              </div>

              {generating && (
                <p style={{ textAlign: 'center', fontSize: 11, color: '#94A3B8', marginTop: 8 }}>
                  This may take 15–30 seconds depending on question count…
                </p>
              )}
            </div>
          )}
        </div>
      </AdminLayout>
    );
  }

  /* ═══════════ DASHBOARD VIEW ═══════════ */
  return (
    <AdminLayout>
      <div style={{ maxWidth: 900, animation: 'pf-fade-up 0.4s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 42, height: 42, borderRadius: 12,
              background: 'linear-gradient(135deg, #4F46E5, #7C3AED)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 3px 12px rgba(79,70,229,0.3)',
            }}>
              <ClipboardList size={20} style={{ color: '#fff' }} />
            </div>
            <div>
              <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em' }}>
                AI Exam Creator
              </h1>
              <p style={{ fontSize: 13, color: '#64748B', marginTop: 2 }}>Create and manage AI-powered assessments.</p>
            </div>
          </div>
          <button onClick={startCreate}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '11px 22px', borderRadius: 10,
              background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', color: '#fff', border: 'none',
              fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)',
              boxShadow: '0 3px 14px rgba(79,70,229,0.35)', transition: 'all 0.15s',
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'none'}
          >
            <Plus size={16} /> Create New Exam
          </button>
        </div>

        {/* Exam list */}
        {loadingExams ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, background: '#fff', borderRadius: 14, border: '1px solid rgba(99,102,241,0.08)' }}>
            <div className="pf-spinner" />
          </div>
        ) : exams.length === 0 ? (
          <div style={{
            background: '#fff', borderRadius: 16, border: '1px solid rgba(99,102,241,0.08)',
            padding: '60px 40px', textAlign: 'center',
            boxShadow: '0 1px 3px rgba(99,102,241,0.06)',
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%', margin: '0 auto 16px',
              background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(139,92,246,0.1))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <ClipboardList size={24} style={{ color: '#6366F1' }} />
            </div>
            <p style={{ fontSize: 16, fontWeight: 600, color: '#0F172A', marginBottom: 6 }}>No exams created yet</p>
            <p style={{ fontSize: 13, color: '#94A3B8', marginBottom: 20 }}>Create your first AI-powered assessment in under a minute.</p>
            <button onClick={startCreate}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 24px', borderRadius: 9,
                background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', color: '#fff', border: 'none',
                fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)',
                boxShadow: '0 2px 10px rgba(79,70,229,0.3)',
              }}>
              <Plus size={15} /> Create First Exam
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {exams.map(ex => (
              <ExamAnalyticsRow
                key={ex._id || ex.id}
                exam={ex}
                onDelete={(id, t) => setDeleteConfirm({ id, title: t })}
                deleting={deleting === (ex._id || ex.id)}
              />
            ))}
          </div>
        )}
      </div>

      {deleteConfirm && (
        <ConfirmModal
          open
          title="Delete Exam?"
          message={`"${deleteConfirm.title}" and all its questions will be permanently removed.`}
          variant="danger"
          confirmLabel="Delete"
          onClose={() => setDeleteConfirm(null)}
          onConfirm={() => handleDelete(deleteConfirm.id)}
        />
      )}
    </AdminLayout>
  );
}
