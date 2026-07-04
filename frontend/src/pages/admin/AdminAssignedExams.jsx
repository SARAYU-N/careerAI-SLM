import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  ClipboardList, CheckCircle, Clock, AlertCircle,
  ChevronRight, ChevronDown, Users, Search, RefreshCw, X,
  BarChart2, Target, BookOpen, ThumbsUp, ThumbsDown, Award, TrendingUp,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import SearchInput from '../../components/shared/SearchInput';
import { useNavigate } from 'react-router-dom';

const scoreColor = s => s >= 75 ? '#059669' : s >= 50 ? '#6366F1' : '#E11D48';
const scoreBg    = s => s >= 75 ? 'rgba(5,150,105,0.08)' : s >= 50 ? 'rgba(99,102,241,0.08)' : 'rgba(225,29,72,0.08)';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; } catch { return '—'; } };

/* ── Result Detail Modal ── */
function ResultModal({ assignment, onClose }) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`/api/admin-exams/assigned-exams/${assignment.id}/result`)
      .then(r => setData(r.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [assignment.id]);

  const rs = data?.result_summary;

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(3px)' }} />
      <div style={{ position: 'relative', background: '#fff', borderRadius: 18, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.18)', padding: '28px 32px' }}
        onClick={e => e.stopPropagation()}>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800, color: '#0F172A', marginBottom: 3 }}>Exam Result</h2>
            <p style={{ fontSize: 13, color: '#64748B' }}>{assignment.user_name} · {assignment.exam_title}</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8', padding: 4 }}><X size={18} /></button>
        </div>

        {loading ? (
          <div style={{ padding: '40px 0', textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
        ) : !rs ? (
          <div style={{ padding: '32px 0', textAlign: 'center' }}>
            <BarChart2 size={32} style={{ color: '#CBD5E1', marginBottom: 10 }} />
            <p style={{ fontSize: 14, color: '#64748B', fontWeight: 600 }}>Detailed breakdown not available</p>
            <p style={{ fontSize: 12, color: '#94A3B8', marginTop: 4 }}>This exam was submitted before detailed tracking was added.</p>
            {data?.score != null && (
              <div style={{ marginTop: 16, fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 800, color: scoreColor(data.score) }}>{Math.round(data.score)}%</div>
            )}
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 20 }}>
              {[
                { label: 'Score',   value: `${Math.round(data.score)}%`, color: scoreColor(data.score), bg: scoreBg(data.score), icon: BarChart2 },
                { label: 'Correct', value: rs.correct,                    color: '#059669', bg: '#ECFDF5', icon: ThumbsUp },
                { label: 'Wrong',   value: rs.wrong,                      color: '#DC2626', bg: '#FEF2F2', icon: ThumbsDown },
                { label: 'Time',    value: `${rs.time_minutes}m`,          color: '#0EA5E9', bg: '#E0F2FE', icon: Clock },
              ].map(({ label, value, color, bg, icon: Icon }) => (
                <div key={label} style={{ background: bg, borderRadius: 12, padding: '14px 12px', textAlign: 'center' }}>
                  <Icon size={16} style={{ color, marginBottom: 6 }} />
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color }}>{value}</div>
                  <div style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>{label}</div>
                </div>
              ))}
            </div>

            {rs.topics?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                  <Target size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />Topic Breakdown
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {rs.topics.map(t => (
                    <div key={t.name}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 12, color: '#334155', fontWeight: 500, maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: t.pct >= 70 ? '#059669' : t.pct >= 50 ? '#D97706' : '#DC2626' }}>{t.correct}/{t.total} · {t.pct}%</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 99, background: '#F1F5F9', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${t.pct}%`, borderRadius: 99, background: t.pct >= 70 ? '#059669' : t.pct >= 50 ? '#D97706' : '#DC2626', transition: 'width 0.4s ease' }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rs.topics?.filter(t => t.pct >= 70).length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  <ThumbsUp size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />Strengths
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {rs.topics.filter(t => t.pct >= 70).map(t => (
                    <span key={t.name} style={{ background: '#ECFDF5', color: '#059669', fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 99 }}>{t.name}</span>
                  ))}
                </div>
              </div>
            )}

            {rs.focus_areas?.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  <ThumbsDown size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />Needs Improvement
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {rs.focus_areas.map(f => <span key={f} style={{ background: '#FEF2F2', color: '#DC2626', fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 99 }}>{f}</span>)}
                </div>
              </div>
            )}

            {rs.study_suggestions?.length > 0 && (
              <div style={{ background: '#F8FAFC', borderRadius: 10, padding: '12px 14px' }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 8 }}>
                  <BookOpen size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />Suggestions
                </p>
                <ul style={{ margin: 0, paddingLeft: 16 }}>
                  {rs.study_suggestions.map((s, i) => <li key={i} style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>{s}</li>)}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function AdminAssignedExams() {
  const navigate = useNavigate();
  const [assignments, setAssignments] = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState('');
  const [selectedExam, setSelectedExam] = useState(null);
  const [empFilter,   setEmpFilter]   = useState('all');
  const [resultFor,   setResultFor]   = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin-exams/assigned-exams');
      setAssignments(res.data ?? []);
    } catch { setAssignments([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  // Group assignments by exam
  const examGroups = useMemo(() => {
    const map = {};
    assignments.forEach(a => {
      const key = a.exam_id || a.exam_title || 'Unknown';
      if (!map[key]) map[key] = { exam_id: a.exam_id, exam_title: a.exam_title || 'Untitled Exam', assignments: [] };
      map[key].assignments.push(a);
    });
    return Object.values(map).map(g => {
      const completed = g.assignments.filter(a => a.status === 'completed');
      const scores = completed.filter(a => a.score != null).map(a => a.score);
      return {
        ...g,
        total: g.assignments.length,
        completed: completed.length,
        pending: g.assignments.length - completed.length,
        avgScore: scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : null,
        topScore: scores.length ? Math.round(Math.max(...scores)) : null,
      };
    });
  }, [assignments]);

  // Filter exam cards by search
  const filteredExams = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return examGroups;
    return examGroups.filter(g =>
      g.exam_title.toLowerCase().includes(q) ||
      g.assignments.some(a => a.user_name?.toLowerCase().includes(q) || a.user_email?.toLowerCase().includes(q))
    );
  }, [examGroups, search]);

  // Selected exam's employees
  const selectedGroup = selectedExam ? examGroups.find(g => g.exam_id === selectedExam) : null;
  const selectedEmployees = useMemo(() => {
    if (!selectedGroup) return [];
    return selectedGroup.assignments.filter(a => empFilter === 'all' || a.status === empFilter);
  }, [selectedGroup, empFilter]);

  // Top performers for selected exam
  const topPerformers = useMemo(() => {
    if (!selectedGroup) return [];
    return selectedGroup.assignments
      .filter(a => a.status === 'completed' && a.score != null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [selectedGroup]);

  const globalStats = useMemo(() => {
    const completed = assignments.filter(a => a.status === 'completed');
    const withScore = completed.filter(a => a.score != null);
    const scores = withScore.map(a => a.score);
    return {
      totalExams:      examGroups.length,
      avgCompletion:   examGroups.length > 0 ? Math.round(examGroups.reduce((sum, g) => sum + (g.total > 0 ? (g.completed / g.total) * 100 : 0), 0) / examGroups.length) : 0,
      avgScore:        scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : null,
      passRate:        withScore.length ? Math.round((withScore.filter(a => a.score >= 50).length / withScore.length) * 100) : null,
      topScore:        scores.length ? Math.round(Math.max(...scores)) : null,
      activeTrainees:  new Set(assignments.map(a => a.user_id)).size,
    };
  }, [assignments, examGroups]);

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1200, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 11,
              background: 'linear-gradient(135deg, #4F46E5, #7C3AED)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 3px 12px rgba(79,70,229,0.3)',
            }}>
              <ClipboardList size={19} style={{ color: '#fff' }} />
            </div>
            <div>
              <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em' }}>Assigned Exams</h1>
              <p style={{ fontSize: 13, color: '#64748B' }}>Click an exam to view employee details, scores, and performance.</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="pf-btn-secondary" style={{ fontSize: 13 }} onClick={load}><RefreshCw size={13} /> Refresh</button>
            <button className="pf-btn-primary" style={{
              fontSize: 13,
              background: 'linear-gradient(135deg, #4F46E5, #6366F1)',
              boxShadow: '0 2px 8px rgba(79,70,229,0.25)',
            }} onClick={() => navigate('/admin/exams')}>
              <ClipboardList size={13} /> Create Exam
            </button>
          </div>
        </div>

        {/* Global summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12, marginBottom: 24 }}>
          {[
            { label: 'Total Exams',      value: globalStats.totalExams,                                              color: '#3B82F6', bg: 'rgba(59,130,246,0.08)',  border: 'rgba(59,130,246,0.12)', icon: ClipboardList },
            { label: 'Avg Completion',   value: `${globalStats.avgCompletion}%`,                                     color: '#0EA5E9', bg: 'rgba(14,165,233,0.08)',  border: 'rgba(14,165,233,0.12)', icon: TrendingUp },
            { label: 'Avg Score',        value: globalStats.avgScore != null ? `${globalStats.avgScore}%` : '—',     color: '#8B5CF6', bg: 'rgba(139,92,246,0.08)',  border: 'rgba(139,92,246,0.12)', icon: Award },
            { label: 'Pass Rate',        value: globalStats.passRate != null ? `${globalStats.passRate}%` : '—',     color: '#059669', bg: 'rgba(5,150,105,0.08)',   border: 'rgba(5,150,105,0.12)', icon: Target },
            { label: 'Top Score',        value: globalStats.topScore != null ? `${globalStats.topScore}%` : '—',     color: '#6366F1', bg: 'rgba(99,102,241,0.08)',  border: 'rgba(99,102,241,0.12)', icon: BarChart2 },
            { label: 'Active Trainees',  value: globalStats.activeTrainees,                                          color: '#E11D48', bg: 'rgba(225,29,72,0.08)',   border: 'rgba(225,29,72,0.12)', icon: Users },
          ].map(card => (
            <div key={card.label} style={{
              background: '#fff',
              border: `1px solid ${card.border}`,
              borderRadius: 14, padding: '16px 16px',
              boxShadow: '0 1px 3px rgba(99,102,241,0.04)',
              display: 'flex', alignItems: 'center', gap: 12,
              transition: 'box-shadow 0.2s, border-color 0.2s',
            }}
              onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 14px rgba(99,102,241,0.08)'; }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 3px rgba(99,102,241,0.04)'; }}
            >
              <div style={{ width: 36, height: 36, borderRadius: 9, background: card.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <card.icon size={16} style={{ color: card.color }} />
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: card.color, lineHeight: 1 }}>{card.value}</div>
                <div style={{ fontSize: 10, color: '#94A3B8', fontWeight: 500, marginTop: 3 }}>{card.label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Search */}
        <SearchInput value={search} onChange={v => { setSearch(v); setSelectedExam(null); }} placeholder="Search exams or employees…" style={{ maxWidth: 380, marginBottom: 16 }} />

        {/* Exam Cards Grid */}
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
        ) : filteredExams.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center', background: '#fff', borderRadius: 14, border: '1px solid rgba(99,102,241,0.08)' }}>
            <ClipboardList size={36} style={{ color: '#CBD5E1', marginBottom: 12 }} />
            <p style={{ fontSize: 14, fontWeight: 600, color: '#475569', marginBottom: 4 }}>No exams found</p>
            <p style={{ fontSize: 12, color: '#94A3B8' }}>{assignments.length === 0 ? 'No exams have been assigned yet.' : 'Try adjusting your search.'}</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14, marginBottom: 20 }}>
            {filteredExams.map(g => {
              const isActive = selectedExam === g.exam_id;
              const completionPct = g.total > 0 ? Math.round((g.completed / g.total) * 100) : 0;
              return (
                <div key={g.exam_id} onClick={() => { setSelectedExam(isActive ? null : g.exam_id); setEmpFilter('all'); }}
                  style={{
                    background: '#fff', borderRadius: 14, padding: '20px 22px', cursor: 'pointer',
                    border: isActive ? '2px solid #6366F1' : '1px solid rgba(99,102,241,0.08)',
                    boxShadow: isActive ? '0 0 0 3px rgba(99,102,241,0.12), 0 4px 14px rgba(99,102,241,0.1)' : '0 1px 3px rgba(99,102,241,0.06)',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => { if (!isActive) { e.currentTarget.style.borderColor = 'rgba(99,102,241,0.2)'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(99,102,241,0.08)'; } }}
                  onMouseLeave={e => { if (!isActive) { e.currentTarget.style.borderColor = 'rgba(99,102,241,0.08)'; e.currentTarget.style.boxShadow = '0 1px 3px rgba(99,102,241,0.06)'; } }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700, color: '#0F172A', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {g.exam_title}
                      </h4>
                      <p style={{ fontSize: 11, color: '#94A3B8' }}>{g.total} assigned</p>
                    </div>
                    {isActive ? <ChevronDown size={16} style={{ color: '#6366F1', flexShrink: 0 }} /> : <ChevronRight size={16} style={{ color: '#94A3B8', flexShrink: 0 }} />}
                  </div>

                  {/* Completion bar */}
                  <div style={{ height: 5, background: 'rgba(99,102,241,0.06)', borderRadius: 99, overflow: 'hidden', marginBottom: 14 }}>
                    <div style={{ height: '100%', width: `${completionPct}%`, background: completionPct === 100 ? '#059669' : 'linear-gradient(90deg, #6366F1, #8B5CF6)', borderRadius: 99, transition: 'width 0.3s' }} />
                  </div>

                  <div style={{ display: 'flex', gap: 16 }}>
                    <div>
                      <p style={{ fontSize: 18, fontWeight: 800, color: '#059669', fontFamily: 'var(--font-display)', lineHeight: 1 }}>{g.completed}</p>
                      <p style={{ fontSize: 10, color: '#64748B' }}>Completed</p>
                    </div>
                    <div>
                      <p style={{ fontSize: 18, fontWeight: 800, color: '#6366F1', fontFamily: 'var(--font-display)', lineHeight: 1 }}>{g.pending}</p>
                      <p style={{ fontSize: 10, color: '#64748B' }}>Pending</p>
                    </div>
                    <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                      <p style={{ fontSize: 18, fontWeight: 800, color: g.avgScore != null ? scoreColor(g.avgScore) : '#94A3B8', fontFamily: 'var(--font-display)', lineHeight: 1 }}>
                        {g.avgScore != null ? `${g.avgScore}%` : '—'}
                      </p>
                      <p style={{ fontSize: 10, color: '#64748B' }}>Avg Score</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Selected Exam Detail Panel */}
        {selectedGroup && (
          <div style={{
            background: '#fff',
            border: '1px solid rgba(99,102,241,0.1)',
            borderRadius: 14,
            boxShadow: '0 4px 20px rgba(99,102,241,0.08), 0 1px 3px rgba(0,0,0,0.04)',
            overflow: 'hidden', animation: 'pf-fade-up 0.25s ease both',
          }}>

            {/* Detail header */}
            <div style={{
              padding: '20px 24px', borderBottom: '1px solid rgba(99,102,241,0.06)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12,
              background: 'linear-gradient(135deg, rgba(99,102,241,0.03) 0%, rgba(139,92,246,0.02) 100%)',
            }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 800, color: '#0F172A', marginBottom: 3 }}>{selectedGroup.exam_title}</h3>
                <p style={{ fontSize: 12, color: '#64748B' }}>
                  {selectedGroup.completed}/{selectedGroup.total} completed · Avg: {selectedGroup.avgScore ?? '—'}%
                  {selectedGroup.topScore != null && ` · Top: ${selectedGroup.topScore}%`}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {['all', 'pending', 'completed'].map(f => (
                  <button key={f} onClick={() => setEmpFilter(f)}
                    style={{
                      padding: '6px 14px', borderRadius: 8, border: 'none', fontSize: 11, fontWeight: 600,
                      cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'var(--font-body)',
                      background: empFilter === f ? 'linear-gradient(135deg, #4F46E5, #6366F1)' : '#F1F5F9',
                      color: empFilter === f ? '#fff' : '#64748B',
                      boxShadow: empFilter === f ? '0 2px 6px rgba(79,70,229,0.2)' : 'none',
                    }}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Top Performers strip */}
            {topPerformers.length > 0 && (
              <div style={{ padding: '14px 24px', background: 'rgba(99,102,241,0.02)', borderBottom: '1px solid rgba(99,102,241,0.06)', display: 'flex', alignItems: 'center', gap: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <Award size={14} style={{ color: '#8B5CF6' }} />
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>Top Performers</span>
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                  {topPerformers.map((a, i) => {
                    const initials = (a.user_name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                    const medals = ['linear-gradient(135deg, #4F46E5, #7C3AED)', 'linear-gradient(135deg, #94A3B8, #64748B)', 'linear-gradient(135deg, #B45309, #D97706)'];
                    return (
                      <div key={a.id || i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ width: 24, height: 24, borderRadius: '50%', background: medals[i] || '#94A3B8', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700 }}>{initials}</div>
                        <span style={{ fontSize: 12, color: '#334155', fontWeight: 500 }}>{a.user_name}</span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(a.score), background: scoreBg(a.score), padding: '2px 7px', borderRadius: 99 }}>{Math.round(a.score)}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Employee table */}
            {selectedEmployees.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center' }}>
                <p style={{ fontSize: 13, color: '#94A3B8' }}>No {empFilter !== 'all' ? empFilter : ''} assignments</p>
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'rgba(99,102,241,0.02)', borderBottom: '1px solid rgba(99,102,241,0.06)' }}>
                    {['Employee', 'Status', 'Score', 'Assigned', 'Submitted', ''].map(h => (
                      <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {selectedEmployees.map((a, i) => {
                    const initials = (a.user_name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                    const isCompleted = a.status === 'completed';
                    return (
                      <tr key={a.id || i} style={{ borderBottom: '1px solid rgba(99,102,241,0.04)', transition: 'background 0.12s' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(99,102,241,0.02)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{
                              width: 32, height: 32, borderRadius: '50%',
                              background: 'linear-gradient(135deg, rgba(99,102,241,0.12), rgba(139,92,246,0.08))',
                              color: '#6366F1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0,
                            }}>{initials}</div>
                            <div>
                              <p style={{ fontSize: 13, fontWeight: 600, color: '#0F172A' }}>{a.user_name || '—'}</p>
                              <p style={{ fontSize: 11, color: '#94A3B8' }}>{a.user_email}</p>
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600,
                            color: isCompleted ? '#059669' : '#6366F1',
                            background: isCompleted ? 'rgba(5,150,105,0.08)' : 'rgba(99,102,241,0.08)',
                            padding: '4px 10px', borderRadius: 99,
                          }}>
                            {isCompleted ? <CheckCircle size={11} /> : <Clock size={11} />}
                            {isCompleted ? 'Completed' : 'Pending'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {a.score != null ? (
                            <span style={{ fontWeight: 700, fontSize: 13, color: scoreColor(a.score), background: scoreBg(a.score), padding: '3px 10px', borderRadius: 99 }}>{Math.round(a.score)}%</span>
                          ) : <span style={{ color: '#94A3B8', fontSize: 12 }}>—</span>}
                        </td>
                        <td style={{ padding: '12px 16px', color: '#64748B', fontSize: 12 }}>{fmtDate(a.assigned_at)}</td>
                        <td style={{ padding: '12px 16px', color: '#64748B', fontSize: 12 }}>{fmtDate(a.submitted_at)}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {isCompleted && (
                              <button style={{
                                display: 'flex', alignItems: 'center', gap: 3, color: '#059669', fontSize: 12, fontWeight: 600,
                                background: 'none', border: '1px solid rgba(5,150,105,0.2)', cursor: 'pointer', padding: '4px 8px', borderRadius: 6,
                                transition: 'background 0.12s',
                              }}
                                onMouseEnter={e => e.currentTarget.style.background = 'rgba(5,150,105,0.06)'}
                                onMouseLeave={e => e.currentTarget.style.background = 'none'}
                                onClick={() => setResultFor(a)}>
                                <BarChart2 size={12} /> Results
                              </button>
                            )}
                            {a.user_id && (
                              <button style={{
                                display: 'flex', alignItems: 'center', gap: 3, color: '#6366F1', fontSize: 12, fontWeight: 600,
                                background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px', borderRadius: 6,
                                transition: 'background 0.12s',
                              }}
                                onMouseEnter={e => e.currentTarget.style.background = 'rgba(99,102,241,0.06)'}
                                onMouseLeave={e => e.currentTarget.style.background = 'none'}
                                onClick={() => navigate(`/admin/users/${a.user_id}`)}>
                                <Users size={12} /> Profile
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            <div style={{ padding: '10px 24px', borderTop: '1px solid rgba(99,102,241,0.06)', fontSize: 12, color: '#94A3B8', textAlign: 'right' }}>
              Showing {selectedEmployees.length} of {selectedGroup.total} assignments for this exam
            </div>
          </div>
        )}

      </div>

      {resultFor && <ResultModal assignment={resultFor} onClose={() => setResultFor(null)} />}
    </AdminLayout>
  );
}
