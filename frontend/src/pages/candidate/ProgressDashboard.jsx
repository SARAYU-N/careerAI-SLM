import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Clock, CheckCircle, Award, BookOpen, Zap, Target,
  Send, Loader2, Info, ClipboardList, TrendingUp,
  Flame, Calendar, BarChart3, ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';

const scoreColor = s => s >= 75 ? 'var(--green)' : s >= 50 ? 'var(--amber)' : 'var(--red)';
const scoreBg = s => s >= 75 ? 'var(--green-light)' : s >= 50 ? 'var(--amber-light)' : 'var(--red-light)';
const fmtDate = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; } catch { return '—'; } };

/* ── Readiness Ring ── */
function ReadinessRing({ score, size = 110 }) {
  const stroke = 9;
  const R = (size - stroke) / 2;
  const CIRC = 2 * Math.PI * R;
  const offset = CIRC * (1 - (score || 0) / 100);
  const center = size / 2;
  const color = score >= 75 ? 'var(--green)' : score >= 50 ? 'var(--accent)' : score > 0 ? 'var(--amber)' : 'var(--text-muted)';

  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={center} cy={center} r={R} fill="none" stroke="var(--bg-surface-3)" strokeWidth={stroke} />
        <circle
          cx={center} cy={center} r={R}
          fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={CIRC} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.4,0,0.2,1)' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: size * 0.26, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{score || 0}</span>
        <span style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>/ 100</span>
      </div>
    </div>
  );
}

/* ── Mini bar chart for exam scores ── */
function ScoreBars({ history }) {
  const recent = (history || []).slice(0, 8).reverse();
  if (recent.length === 0) return null;
  const max = Math.max(...recent.map(h => h.score || 0), 100);

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 64 }}>
      {recent.map((h, i) => {
        const pct = ((h.score || 0) / max) * 100;
        return (
          <div key={i} title={`${h.title}: ${Math.round(h.score)}%`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
            <div style={{
              width: '100%', maxWidth: 28, borderRadius: 4,
              height: `${Math.max(pct, 8)}%`,
              background: `linear-gradient(180deg, ${scoreColor(h.score)} 0%, ${scoreColor(h.score)}88 100%)`,
              transition: 'height 0.6s cubic-bezier(0.4,0,0.2,1)',
              minHeight: 4,
            }} />
          </div>
        );
      })}
    </div>
  );
}

/* ── Streak dots (last 14 days) ── */
function StreakDots({ streak, completedTasks }) {
  const days = [];
  const today = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dayStr = d.toLocaleDateString('en-US', { weekday: 'narrow' });
    const hasActivity = i < (streak || 0);
    days.push({ dayStr, hasActivity, isToday: i === 0 });
  }

  return (
    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
      {days.map((d, i) => (
        <div key={i} title={d.dayStr} style={{
          width: 12, height: 12, borderRadius: 3,
          background: d.hasActivity ? 'var(--green)' : 'var(--bg-surface-3)',
          border: d.isToday ? '2px solid var(--accent)' : 'none',
          transition: 'background 0.2s',
        }} />
      ))}
    </div>
  );
}

function TaskTypeChip({ type }) {
  const map = {
    exam: { color: 'var(--red)', bg: 'var(--red-light)' },
    course: { color: 'var(--purple)', bg: 'var(--purple-light)' },
    task: { color: 'var(--amber)', bg: 'var(--amber-light)' },
  };
  const { color, bg } = map[type] || map.task;
  return (
    <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color, background: bg, padding: '2px 7px', borderRadius: 5 }}>
      {type}
    </span>
  );
}

function CompletionModal({ task, onClose, onSubmit, submitting }) {
  const [notes, setNotes] = useState('');
  const handleSubmit = (e) => { e.preventDefault(); onSubmit(task, notes); };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div className="pf-scale-in" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 18, maxWidth: 440, width: '100%', padding: '28px 28px 24px', boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Mark Goal as Completed</h3>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 18 }}>"{task.title}"</p>
        <form onSubmit={handleSubmit}>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
            Completion Notes / Evidence Link
          </label>
          <textarea
            required rows={4} value={notes} onChange={e => setNotes(e.target.value)}
            placeholder="Share a short note on what you learned, or paste a repository URL or certificate link."
            className="pf-textarea"
          />
          <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
            <button type="button" onClick={onClose} className="pf-btn-secondary" style={{ flex: 1 }}>Cancel</button>
            <button type="submit" disabled={submitting} className="pf-btn-primary" style={{ flex: 2, justifyContent: 'center' }}>
              {submitting ? <><Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />Submitting…</> : <><Send size={13} />Submit Completion</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


export default function ProgressDashboard() {
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get('/api/admin-exams/candidate/progress');
      setProgress(res.data);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to load progress');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCompleteTask = async (task, notes) => {
    setSubmitting(true);
    try {
      const res = await axios.post(
        `/api/admin-exams/candidate/assignments/${task.id}/complete`,
        { notes: notes || 'Completed the assigned learning target.' }
      );
      toast.success(res.data.message || 'Task completed!');
      setCompleting(null);
      load();
    } catch {
      toast.error('Failed to submit task completion.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ marginBottom: 24 }}>
          <div className="pf-skeleton" style={{ height: 28, width: 260, marginBottom: 10 }} />
          <div className="pf-skeleton" style={{ height: 14, width: 420 }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 20 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24 }}>
              <div className="pf-skeleton" style={{ height: 40, width: 40, borderRadius: 10, marginBottom: 14 }} />
              <div className="pf-skeleton" style={{ height: 20, width: '50%', marginBottom: 8 }} />
              <div className="pf-skeleton" style={{ height: 12, width: '70%' }} />
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24 }}>
            <div className="pf-skeleton" style={{ height: 16, width: 200, marginBottom: 16 }} />
            {[1, 2, 3].map(i => <div key={i} className="pf-skeleton" style={{ height: 56, borderRadius: 10, marginBottom: 10 }} />)}
          </div>
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24 }}>
            <div className="pf-skeleton" style={{ height: 16, width: 160, marginBottom: 16 }} />
            {[1, 2].map(i => <div key={i} className="pf-skeleton" style={{ height: 44, borderRadius: 10, marginBottom: 10 }} />)}
          </div>
        </div>
      </div>
    );
  }

  const stats = progress?.stats || {
    xp: 0, level: 1, streak: 0, average_exam_score: 0,
    total_exams_taken: 0, readiness_score: 0, pending_tasks_count: 0, completed_tasks_count: 0,
  };
  const pending = progress?.pending_assignments || [];
  const completed = progress?.completed_assignments || [];
  const history = progress?.exam_history || [];

  return (
    <>
      {completing && (
        <CompletionModal task={completing} onClose={() => setCompleting(null)} onSubmit={handleCompleteTask} submitting={submitting} />
      )}

      <div style={{ maxWidth: 1100, margin: '0 auto' }}>

        {/* ── Header ── */}
        <div className="pf-fade-up" style={{ marginBottom: 24 }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4, letterSpacing: '-0.02em' }}>
            Learning Progress
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Complete assigned tasks, courses, and exams to boost your readiness and project eligibility.
          </p>
        </div>

        {/* ── Hero row: Readiness ring + Stats + Streak ── */}
        <div className="pf-fade-up pf-fade-up-delay-1" style={{
          display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 28,
          background: 'var(--bg-surface)', border: '1px solid var(--border)',
          borderRadius: 16, padding: '28px 32px', marginBottom: 20,
          alignItems: 'center',
        }}>
          {/* Readiness ring */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <ReadinessRing score={stats.readiness_score} />
            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>Readiness Score</p>
          </div>

          {/* Key metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { icon: Award, label: 'Avg Exam Score', value: stats.average_exam_score ? `${stats.average_exam_score}%` : '—', color: 'var(--green)', bg: 'var(--green-light)' },
              { icon: BookOpen, label: 'Assessments Taken', value: stats.total_exams_taken, color: 'var(--purple)', bg: 'var(--purple-light)' },
              { icon: Zap, label: 'Pending Targets', value: stats.pending_tasks_count, color: 'var(--amber)', bg: 'var(--amber-light)' },
              { icon: CheckCircle, label: 'Completed', value: stats.completed_tasks_count, color: 'var(--green)', bg: 'var(--green-light)' },
            ].map(s => {
              const Icon = s.icon;
              return (
                <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--bg-surface-2)', borderRadius: 10 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 8, background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={16} color={s.color} />
                  </div>
                  <div>
                    <p style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{s.value}</p>
                    <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{s.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Streak + XP */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', minWidth: 160 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', marginBottom: 4 }}>
                <Flame size={16} color="var(--amber)" />
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>{stats.streak || 0}</span>
              </div>
              <p style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Day Streak</p>
            </div>
            <StreakDots streak={stats.streak} />
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 14px', borderRadius: 99,
              background: 'linear-gradient(135deg, var(--accent-light), var(--purple-light))',
              border: '1px solid rgba(37,99,235,0.1)',
            }}>
              <Zap size={12} color="var(--accent)" />
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>Level {stats.level}</span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>· {stats.xp} XP</span>
            </div>
          </div>
        </div>

        {/* ── Exam score trend ── */}
        {history.length > 0 && (
          <div className="pf-fade-up pf-fade-up-delay-2" style={{
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 14, padding: '20px 24px', marginBottom: 20,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <BarChart3 size={15} color="var(--accent)" />
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Exam Score Trend</span>
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Last {Math.min(history.length, 8)} exams</span>
            </div>
            <ScoreBars history={history} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
              {(history || []).slice(0, 8).reverse().map((h, i) => (
                <span key={i} style={{ flex: 1, textAlign: 'center', fontSize: 9, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 1px' }}>
                  {Math.round(h.score)}%
                </span>
              ))}
            </div>
          </div>
        )}

        {/* ── Main content: Tasks + Sidebar ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20, alignItems: 'start' }}>

          {/* ── Main column ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* Pending tasks */}
            <div className="pf-fade-up pf-fade-up-delay-3" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '20px 24px', boxShadow: 'var(--shadow-xs)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18, paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                <Clock size={15} style={{ color: 'var(--amber)' }} />
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Assigned Learning Tracks ({pending.length})
                </span>
              </div>

              {pending.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '44px 0' }}>
                  <div style={{
                    width: 56, height: 56, borderRadius: 14, background: 'var(--green-light)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    margin: '0 auto 14px',
                  }}>
                    <CheckCircle size={26} color="var(--green)" />
                  </div>
                  <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>All caught up!</p>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>No pending tracks assigned by your manager.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {pending.map(task => (
                    <div key={task.id} style={{
                      display: 'flex', alignItems: 'center', gap: 14,
                      padding: '14px 16px', background: 'var(--bg-surface-2)',
                      border: '1px solid var(--border)', borderRadius: 11,
                      transition: 'border-color 0.15s',
                    }}
                      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border-md)'}
                      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <TaskTypeChip type={task.type} />
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>by {task.admin_name}</span>
                        </div>
                        <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>{task.title}</p>
                        {task.description && <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{task.description}</p>}
                      </div>
                      <div style={{ flexShrink: 0 }}>
                        {task.type === 'exam' ? (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-surface)', padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)' }}>
                            <Info size={11} style={{ color: 'var(--red)' }} />Launch via Exam Hub
                          </span>
                        ) : (
                          <button onClick={() => setCompleting(task)} className="pf-btn-primary" style={{ fontSize: 12, padding: '8px 14px' }}>
                            <CheckCircle size={12} />Complete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Completed tasks */}
            {completed.length > 0 && (
              <div className="pf-fade-up pf-fade-up-delay-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '20px 24px', boxShadow: 'var(--shadow-xs)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                  <CheckCircle size={15} style={{ color: 'var(--green)' }} />
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                    Completed ({completed.length})
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                  {completed.map(task => (
                    <div key={task.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 10 }}>
                      <CheckCircle size={14} style={{ color: 'var(--green)', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                          <TaskTypeChip type={task.type} />
                          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{task.title}</p>
                        </div>
                        {task.notes && <p style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>"{task.notes}"</p>}
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>{fmtDate(task.completed_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ── Sidebar: Assessment History ── */}
          <div className="pf-fade-up pf-fade-up-delay-3" style={{
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 14, padding: '20px 20px', boxShadow: 'var(--shadow-xs)',
            position: 'sticky', top: 80,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
              <TrendingUp size={15} style={{ color: 'var(--purple)' }} />
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                Assessment History
              </span>
              {history.length > 0 && (
                <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 'auto' }}>{history.length}</span>
              )}
            </div>

            {history.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 0' }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12, background: 'var(--bg-surface-2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 12px',
                }}>
                  <ClipboardList size={22} color="var(--text-muted)" />
                </div>
                <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>No assessments yet</p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Complete exams to see your history here.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 440, overflowY: 'auto' }}>
                {history.map((exam, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 12px', background: 'var(--bg-surface-2)',
                    border: '1px solid var(--border)', borderRadius: 10,
                    transition: 'border-color 0.15s',
                  }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border-md)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{exam.title}</p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{exam.mode}</span>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(exam.completed_at)}</span>
                      </div>
                    </div>
                    <span style={{ fontWeight: 700, fontSize: 12, color: scoreColor(exam.score), background: scoreBg(exam.score), padding: '2px 8px', borderRadius: 99, flexShrink: 0 }}>
                      {Math.round(exam.score)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
