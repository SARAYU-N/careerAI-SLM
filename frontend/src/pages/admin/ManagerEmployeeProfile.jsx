import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import {
  ArrowLeft, User, FileText, Activity, BookOpen,
  Award, Clock, AlertCircle,
  TrendingUp, Target, BarChart2,
  ChevronDown, ChevronUp, Zap, Brain, Shield,
  AlertTriangle, Star, Layers, Calendar,
  Cpu, Send, X, Download, Eye,
  ThumbsUp, ThumbsDown, MessageSquare,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';

/* ── helpers ── */
const scoreColor = s => s >= 75 ? 'var(--green)' : s >= 50 ? 'var(--amber)' : 'var(--red)';
const scoreBg    = s => s >= 75 ? 'var(--green-light)' : s >= 50 ? 'var(--amber-light)' : 'var(--red-light)';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; } catch { return '—'; } };

/* skill_status is keyed by a normalized skill name — mirrors backend skill_key() in skill_taxonomy.py */
const skillKey = s => (s || '').toLowerCase().replace(/[()]/g, '').trim();
const SKILL_STATUS_META = {
  verified: { dot: 'var(--green)', title: 'Verified via exam' },
  claimed:  { dot: 'var(--amber)', title: 'Claimed, not yet tested' },
  assessed: { dot: 'var(--red)',   title: 'Tested, below passing score' },
};

function nameInitials(name) {
  return (name || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').toUpperCase().slice(0, 2) || 'U';
}

/* ── primitives ── */
function ScoreBadge({ score, size = 'md' }) {
  if (score == null) return <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>;
  const s  = Math.round(score);
  const fs = size === 'lg' ? 22 : size === 'sm' ? 11 : 14;
  return (
    <span style={{ fontWeight: 700, fontSize: fs, color: scoreColor(s), background: scoreBg(s), padding: size === 'sm' ? '2px 8px' : '3px 10px', borderRadius: 99 }}>
      {s}%
    </span>
  );
}

function Chip({ label, color = 'var(--accent)', bg = 'var(--accent-light)', size = 'md', status }) {
  const meta = SKILL_STATUS_META[status];
  return (
    <span title={meta?.title} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: size === 'sm' ? 10 : 12, fontWeight: 500, color, background: bg, padding: size === 'sm' ? '2px 8px' : '4px 10px', borderRadius: 99, margin: size === 'sm' ? 2 : 3 }}>
      {meta && <span style={{ width: 6, height: 6, borderRadius: '50%', background: meta.dot, flexShrink: 0 }} />}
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
      <button style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-surface-2)', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }} onClick={() => setOpen(o => !o)}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', textAlign: 'left' }}>{title}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>{badge}{open ? <ChevronUp size={13} style={{ color: 'var(--text-muted)' }} /> : <ChevronDown size={13} style={{ color: 'var(--text-muted)' }} />}</div>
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

function TabNav({ tabs, active, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 2, background: 'var(--bg-surface-2)', borderRadius: 10, padding: 4, marginBottom: 20, flexWrap: 'wrap', border: '1px solid var(--border)' }}>
      {tabs.map(t => (
        <button key={t.id} onClick={() => onChange(t.id)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: active === t.id ? 700 : 500, fontFamily: 'var(--font-body)', background: active === t.id ? 'var(--bg-surface)' : 'transparent', color: active === t.id ? 'var(--text-primary)' : 'var(--text-muted)', boxShadow: active === t.id ? '0 1px 4px rgba(0,0,0,0.08)' : 'none', transition: 'all 0.15s ease' }}>
          <t.icon size={13} />
          {t.label}
          {t.count != null && t.count > 0 && (
            <span style={{ background: active === t.id ? 'var(--accent)' : 'var(--border)', color: active === t.id ? '#fff' : 'var(--text-muted)', borderRadius: 99, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>{t.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ── Assign Learning Modal (manager endpoints) ── */
function AssignLearningModal({ userId, userName, missingSkills = [], readinessScore, empRole, onClose }) {
  const hasSkillGaps = missingSkills.length > 0;
  const defaultMode  = hasSkillGaps ? 'suggestion' : 'path';

  const [mode,          setMode]          = useState(defaultMode);
  const [paths,         setPaths]         = useState([]);
  const [pathsLoaded,   setPathsLoaded]   = useState(false);
  const [selPath,       setSelPath]       = useState('');
  const [deadline,      setDeadline]      = useState('');
  const [courseTitle,   setCourseTitle]   = useState('');
  const [courseCategory,setCourseCategory]= useState('upskilling');
  const [submitting,    setSubmitting]    = useState(false);
  const [result,        setResult]        = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get('/api/manager/learning-paths');
        setPaths(res.data?.data ?? []);
      } catch { /* empty */ }
      finally { setPathsLoaded(true); }
    })();
  }, []);

  const COURSE_TEMPLATES = [
    { suffix: 'Essentials',        category: 'upskilling'    },
    { suffix: 'Fundamentals',       category: 'course'        },
    { suffix: 'Certification Prep', category: 'certification' },
  ];

  const skillSuggestions = hasSkillGaps
    ? missingSkills.flatMap(skill =>
        COURSE_TEMPLATES.slice(0, missingSkills.length <= 3 ? 3 : 1).map(t => ({
          title: `${skill} ${t.suffix}`, category: t.category, skill,
        }))
      ).slice(0, 9)
    : [];

  const tabs = [
    ...(hasSkillGaps ? [{ id: 'suggestion', label: 'Skill Gap Courses' }] : []),
    { id: 'path',   label: 'Learning Path'  },
    { id: 'course', label: 'Custom Course'  },
  ];

  const handleSubmit = async () => {
    if (mode === 'path' && !selPath) { toast.error('Select a learning path'); return; }
    if ((mode === 'course' || mode === 'suggestion') && !courseTitle.trim()) { toast.error('Select or enter a course title'); return; }
    setSubmitting(true); setResult(null);
    try {
      let res;
      if (mode === 'path') {
        res = await axios.post(`/api/manager/learning-paths/${selPath}/assign`, { user_ids: [userId], mode: 'specific', deadline: deadline || null });
        const d = res.data?.data || {};
        setResult({ success: res.data?.success, message: `${d.assigned ?? 0} assigned, ${d.skipped ?? 0} already had this path.` });
      } else {
        res = await axios.post('/api/manager/assign-learning', { title: courseTitle.trim(), category: courseCategory, mode: 'specific', user_ids: [userId], deadline: deadline || null });
        const d = res.data?.data || {};
        setResult({ success: res.data?.success, message: `${d.assigned ?? 0} assigned, ${d.skipped ?? 0} skipped.` });
      }
    } catch (err) {
      setResult({ success: false, message: err?.response?.data?.message || 'Assignment failed.' });
    } finally { setSubmitting(false); }
  };

  const empInitials = (userName || 'U').split(' ').filter(Boolean).map(n => n[0] || '').join('').toUpperCase().slice(0, 2) || 'U';

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(5px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pf-scale-in" style={{ background: 'var(--bg-surface)', borderRadius: 18, border: '1px solid var(--border)', boxShadow: '0 24px 64px rgba(0,0,0,0.22)', width: '100%', maxWidth: 540, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}>

        {/* Header */}
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent), var(--purple))', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15, flexShrink: 0 }}>
                {empInitials}
              </div>
              <div>
                <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>Assign Learning</p>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{userName}{empRole ? ` · ${empRole}` : ''}</p>
              </div>
            </div>
            <button onClick={onClose} style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', cursor: 'pointer', color: 'var(--text-muted)', padding: '4px 8px', borderRadius: 7, fontSize: 13, lineHeight: 1 }}>✕</button>
          </div>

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
                  {missingSkills.length > 6 && <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', padding: '2px 8px' }}>+{missingSkills.length - 6} more</span>}
                </div>
              </div>
              {readinessScore != null && (
                <div style={{ textAlign: 'center', flexShrink: 0, padding: '4px 12px', background: 'var(--bg-surface)', borderRadius: 10, border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: scoreColor(readinessScore), fontFamily: 'var(--font-display)', lineHeight: 1 }}>{Math.round(readinessScore)}%</div>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>Readiness</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mode tabs */}
        <div style={{ display: 'flex', gap: 0, padding: '0 24px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => { setMode(tab.id); setResult(null); }} style={{ padding: '11px 16px', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-body)', borderBottom: mode === tab.id ? '2px solid var(--accent)' : '2px solid transparent', color: mode === tab.id ? 'var(--accent)' : 'var(--text-muted)', background: 'none', transition: 'color 0.15s' }}>{tab.label}</button>
          ))}
        </div>

        {/* Scrollable body */}
        <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', flex: 1 }}>

          {mode === 'suggestion' && (
            <>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2 }}>
                Select a course to assign to <strong>{userName}</strong>, then set a deadline.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {skillSuggestions.map((s, i) => {
                  const isSelected = courseTitle === s.title && courseCategory === s.category;
                  return (
                    <button key={i} onClick={() => { setCourseTitle(s.title); setCourseCategory(s.category); setResult(null); }} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', borderRadius: 10, textAlign: 'left', cursor: 'pointer', background: isSelected ? 'var(--accent-light)' : 'var(--bg-surface)', border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border)', transition: 'all 0.12s' }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: isSelected ? 'var(--accent)' : 'var(--border-md)', boxShadow: isSelected ? '0 0 0 3px var(--accent-light)' : 'none', transition: 'all 0.15s' }} />
                      <p style={{ flex: 1, fontSize: 13, fontWeight: 600, color: isSelected ? 'var(--accent)' : 'var(--text-primary)', lineHeight: 1.3 }}>{s.title}</p>
                      <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-light)', padding: '2px 8px', borderRadius: 99, flexShrink: 0, border: '1px solid rgba(37,99,235,0.1)' }}>{s.skill}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {mode === 'path' && (
            <div>
              <label className="pf-form-label">Learning Path *</label>
              {!pathsLoaded ? (
                <div className="pf-skeleton" style={{ height: 38, borderRadius: 8 }} />
              ) : paths.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--bg-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                    <BookOpen size={20} color="var(--text-muted)" />
                  </div>
                  <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)', marginBottom: 4 }}>No active learning paths</p>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Use <strong>Skill Gap Courses</strong> or <strong>Custom Course</strong> tab instead.</p>
                </div>
              ) : (
                <select value={selPath} onChange={e => setSelPath(e.target.value)} className="pf-input">
                  <option value="">— Select a learning path —</option>
                  {paths.map(p => <option key={p._id} value={p._id}>{p.title}{p.priority ? ` [${p.priority}]` : ''}</option>)}
                </select>
              )}
            </div>
          )}

          {mode === 'course' && (
            <>
              <div>
                <label className="pf-form-label">Course Title *</label>
                <input type="text" className="pf-input" placeholder="e.g. Python for Data Science" value={courseTitle} onChange={e => setCourseTitle(e.target.value)} />
                {hasSkillGaps && (
                  <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)', marginRight: 2 }}>Quick-fill:</span>
                    {missingSkills.slice(0, 4).map(s => (
                      <button key={s} onClick={() => { setCourseTitle(`${s} Essentials`); setCourseCategory('upskilling'); }} style={{ fontSize: 10, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-light)', border: '1px solid rgba(37,99,235,0.15)', padding: '2px 8px', borderRadius: 99, cursor: 'pointer' }}>{s}</button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="pf-form-label">Category</label>
                <select value={courseCategory} onChange={e => setCourseCategory(e.target.value)} className="pf-input">
                  <option value="upskilling">Upskilling</option>
                  <option value="certification">Certification</option>
                  <option value="course">Course</option>
                  <option value="learning_path">Learning Path</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="pf-form-label">Due Date <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span></label>
            <input type="date" className="pf-input" value={deadline} onChange={e => setDeadline(e.target.value)} />
          </div>

          {result && (
            <div style={{ padding: '10px 14px', borderRadius: 9, background: result.success ? 'var(--green-light)' : 'var(--red-light)', border: `1px solid ${result.success ? 'rgba(22,163,74,0.2)' : 'rgba(220,38,38,0.2)'}`, fontSize: 12, fontWeight: 600, color: result.success ? 'var(--green)' : 'var(--red)', display: 'flex', alignItems: 'center', gap: 6 }}>
              {result.success ? <CheckCircle size={13} /> : <AlertTriangle size={13} />}
              {result.message}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', alignItems: 'center', padding: '14px 24px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
          <button onClick={onClose} className="pf-btn-secondary" style={{ fontSize: 12 }}>Close</button>
          <button onClick={handleSubmit} disabled={submitting} className="pf-btn-primary" style={{ fontSize: 12, padding: '9px 22px', opacity: submitting ? 0.7 : 1 }}>
            {submitting ? 'Assigning…' : 'Assign'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Intervention Modal ── */
function InterventionModal({ userId, onClose }) {
  const [actionType, setActionType] = useState('note');
  const [note,       setNote]       = useState('');
  const [saving,     setSaving]     = useState(false);

  const handleSubmit = async () => {
    if (!note.trim()) { toast.error('Please enter a note.'); return; }
    setSaving(true);
    try {
      await axios.post('/api/manager/interventions', { user_id: userId, action_type: actionType, note: note.trim() });
      toast.success('Intervention logged.');
      onClose();
    } catch { toast.error('Failed to log intervention.'); }
    finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1001, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 440, boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>Log Intervention</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', borderRadius: 6, padding: 4 }}><X size={16} /></button>
        </div>
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Action Type</label>
            <select value={actionType} onChange={e => setActionType(e.target.value)} style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg-surface-2)', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'var(--font-body)', outline: 'none' }}>
              {[['note','General Note'],['assign_learning','Assign Learning'],['flag_risk','Flag as At-Risk'],['send_reminder','Send Reminder']].map(([v,l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Notes</label>
            <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Describe the intervention or action taken…" rows={4} style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg-surface-2)', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'var(--font-body)', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }} />
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button onClick={onClose} style={{ padding: '8px 18px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg-surface-2)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Cancel</button>
            <button onClick={handleSubmit} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 9, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)', opacity: saving ? 0.7 : 1 }}>
              {saving ? '…' : <Send size={13} />} Log
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════ MAIN ══════════════════════════════════ */
export default function ManagerEmployeeProfile() {
  const { userId } = useParams();
  const navigate   = useNavigate();
  const location   = useLocation();
  const empState   = location.state?.emp || {};

  const [insights,       setInsights]       = useState(null);
  const [resume,         setResume]         = useState(null);
  const [learningOverview, setLearningOverview] = useState(null);
  const [learningIntel,  setLearningIntel]  = useState(null);
  const [loading,        setLoading]        = useState(true);
  const [error,          setError]          = useState(null);
  const [activeTab,      setActiveTab]      = useState('overview');
  const [showAssign,     setShowAssign]     = useState(false);
  const [showIntervention, setShowIntervention] = useState(false);
  const [certs,          setCerts]          = useState([]);
  const [interviews,     setInterviews]     = useState(null);
  const [examAssignments,setExamAssignments]= useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [insRes, resRes, learnRes] = await Promise.allSettled([
          axios.get(`/api/manager/employees/${userId}/insights`),
          axios.get(`/api/manager/employees/${userId}/resume`),
          axios.get(`/api/manager/employees/${userId}/learning`),
        ]);
        if (insRes.status === 'fulfilled')   setInsights(insRes.value.data?.data ?? insRes.value.data);
        if (resRes.status === 'fulfilled')   setResume(resRes.value.data?.data ?? null);
        if (learnRes.status === 'fulfilled') setLearningOverview(learnRes.value.data?.data ?? null);
      } catch (err) {
        setError(err?.response?.data?.detail || 'Failed to load employee profile');
      } finally {
        setLoading(false);
      }
    })();
  }, [userId]);

  const handleTabChange = useCallback(async (tab) => {
    setActiveTab(tab);
    // Always re-fetch certificates when Resume tab is opened (ensures fresh data)
    if (tab === 'resume') {
      try {
        const res = await axios.get(`/api/manager/employees/${userId}/certificates`);
        setCerts(res.data?.data ?? []);
      } catch { /* leave certs as-is */ }
    }
    if (tab === 'interviews' && interviews === null) {
      try {
        const res = await axios.get(`/api/manager/employees/${userId}/interviews`);
        setInterviews(res.data?.data ?? []);
      } catch { setInterviews([]); }
    }
    if (tab === 'assessments' && examAssignments === null) {
      try {
        const res = await axios.get(`/api/manager/employees/${userId}/exam-assignments`);
        setExamAssignments(res.data?.data ?? []);
      } catch { setExamAssignments([]); }
    }
    if (tab === 'learning' && !learningIntel) {
      try {
        const [consRes, pathsRes, recsRes, assignRes] = await Promise.allSettled([
          axios.get(`/api/manager/employees/${userId}/consistency`),
          axios.get(`/api/manager/employees/${userId}/paths`),
          axios.get(`/api/manager/employees/${userId}/recommendations`),
          axios.get(`/api/manager/employees/${userId}/assignments`),
        ]);
        setLearningIntel({
          consistency:       consRes.status  === 'fulfilled' ? (consRes.value.data?.data   ?? null) : null,
          paths:             pathsRes.status === 'fulfilled' ? (pathsRes.value.data?.data  ?? [])   : [],
          recommendations:   recsRes.status  === 'fulfilled' ? (recsRes.value.data?.data   ?? null) : null,
          courseAssignments: assignRes.status === 'fulfilled' ? (assignRes.value.data?.data ?? [])  : [],
        });
      } catch { /* empty states */ }
    }
  }, [userId, learningIntel, interviews, examAssignments]);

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
        <button style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', cursor: 'pointer', fontSize: 13 }} onClick={() => navigate(-1)}>Go back</button>
      </div>
    </AdminLayout>
  );

  /* ── derived values ── */
  const ins         = insights || {};
  const readiness   = ins.readiness || {};
  const skills      = ins.skill_evolution || {};
  const timeline    = ins.recent_timeline || [];
  const recs        = ins.coaching_recommendations || [];
  const riskSignals = ins.risk_signals || [];
  const score       = ins.composite_score ?? readiness.composite_score ?? null;
  const level       = ins.readiness_level ?? readiness.readiness_level ?? 'Not Computed';
  const components  = readiness.components || {};
  const compList    = Object.entries(components).map(([k, v]) => ({
    label:  typeof v === 'object' ? (v.label || k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())) : k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    score:  typeof v === 'object' ? (v.score ?? 0) : (v ?? 0),
    weight: typeof v === 'object' ? (v.weight ?? null) : null,
    detail: typeof v === 'object' ? (v.detail ?? null) : null,
  }));

  const safeName    = empState.full_name || 'Employee';
  const safeEmail   = empState.email     || '';
  const initials    = nameInitials(safeName);
  const roadmapPct  = empState.roadmap_pct;
  const examRate    = empState.exam_completion_rate;
  const avgExam     = empState.avg_exam_score;
  const lastLogin   = empState.last_login;
  const resumeScore = resume?.latest_analysis?.final_readiness_score ?? null;

  const TABS = [
    { id: 'overview',    label: 'Overview',    icon: Layers,       count: null },
    { id: 'interviews',  label: 'Interviews',  icon: Activity,     count: interviews?.length || null },
    { id: 'assessments', label: 'Assessments', icon: Award,        count: examAssignments?.length || null },
    { id: 'resume',      label: 'Resume',      icon: FileText,     count: (resume?.resumes?.length) || null },
    { id: 'learning',    label: 'Learning',    icon: BookOpen,     count: null },
    { id: 'readiness',   label: 'Readiness',   icon: Target,       count: null },
    { id: 'skill-evo',   label: 'Skill Evo',   icon: Cpu,          count: null },
    { id: 'timeline',    label: 'Timeline',    icon: Calendar,     count: timeline.length || null },
    { id: 'risk',        label: 'Risk',        icon: AlertTriangle,count: riskSignals.length || null },
    { id: 'ai-coaching', label: 'AI Coaching', icon: Brain,        count: recs.length || null },
  ];

  return (
    <AdminLayout>
      {showAssign && (
        <AssignLearningModal
          userId={userId}
          userName={safeName}
          missingSkills={(resume?.missing_skills || []).slice(0, 8)}
          readinessScore={score}
          empRole={empState.role || empState.job_title || ''}
          onClose={() => setShowAssign(false)}
        />
      )}
      {showIntervention && <InterventionModal  userId={userId} onClose={() => setShowIntervention(false)} />}

      <div style={{ maxWidth: 1160, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* Back */}
        <button style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20, padding: 0 }}
          onClick={() => navigate('/admin/manager/team')}
          onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
          onMouseLeave={e => e.currentTarget.style.color = 'var(--text-secondary)'}
        >
          <ArrowLeft size={14} /> Back to My Team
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
                <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 9px', borderRadius: 99, background: 'var(--green-light)', color: 'var(--green)' }}>Active</span>
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {safeEmail   && <span style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}><User size={11} />{safeEmail}</span>}
                {lastLogin   && <span style={{ fontSize: 12, color: 'var(--text-muted)',     display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={11} />Last login {fmtDate(lastLogin)}</span>}
              </div>
            </div>

            {/* Quick stats + actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                {[
                  { label: 'Resume',    value: resumeScore != null ? `${Math.round(resumeScore)}%` : '—', color: 'var(--accent)'  },
                  { label: 'Exams',     value: examRate != null ? `${examRate}%` : (avgExam != null ? `${avgExam}%` : '—'),         color: 'var(--purple)' },
                  { label: 'Roadmap',   value: roadmapPct != null ? `${roadmapPct}%` : '—',              color: 'var(--amber)'  },
                  { label: 'Readiness', value: score != null ? `${Math.round(score)}%` : '—',            color: score != null ? scoreColor(score) : 'var(--text-muted)' },
                ].map(st => (
                  <div key={st.label} style={{ textAlign: 'center', padding: '9px 10px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', minWidth: 64 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, color: st.color }}>{st.value}</div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2, fontWeight: 500 }}>{st.label}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setShowIntervention(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, background: 'var(--bg-surface-2)', color: 'var(--text-secondary)', border: '1px solid var(--border)', cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-body)', whiteSpace: 'nowrap' }}>
                  <Zap size={12} /> Log Intervention
                </button>
                <button onClick={() => setShowAssign(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 8, background: 'var(--accent)', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-body)', transition: 'opacity 0.15s ease', whiteSpace: 'nowrap' }} onMouseEnter={e => e.currentTarget.style.opacity = '0.85'} onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
                  <BookOpen size={13} /> Assign Learning
                </button>
              </div>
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
              <SectionHeader title="Activity Timeline" icon={Calendar} accent="var(--purple)" count={timeline.length || undefined} />
              {timeline.length === 0 ? (
                <EmptyState icon={Calendar} message="No activity recorded yet." />
              ) : (
                <div style={{ position: 'relative', paddingLeft: 24 }}>
                  <div style={{ position: 'absolute', left: 7, top: 8, bottom: 8, width: 2, background: 'var(--border)' }} />
                  {timeline.map((ev, i) => {
                    const TYPE_MAP = {
                      interview:    { color: 'var(--green)',  Icon: Activity  },
                      resume:       { color: 'var(--accent)', Icon: FileText  },
                      exam:         { color: 'var(--purple)', Icon: Award     },
                      exam_completed:{ color:'var(--purple)', Icon: Award     },
                      exam_overdue: { color: 'var(--red)',    Icon: AlertTriangle },
                      exam_assigned:{ color: 'var(--amber)',  Icon: Clock     },
                      readiness:    { color: 'var(--accent)', Icon: Target    },
                      skill:        { color: 'var(--amber)',  Icon: Star      },
                      resume_uploaded:{ color:'var(--accent)',Icon: FileText  },
                    };
                    const evType = ev.type || ev.event_type || '';
                    const T = TYPE_MAP[evType] || TYPE_MAP[evType.split('_')[0]] || { color: 'var(--text-muted)', Icon: Zap };
                    return (
                      <div key={i} style={{ display: 'flex', gap: 12, marginBottom: 12, position: 'relative' }}>
                        <div style={{ position: 'absolute', left: -24, width: 14, height: 14, borderRadius: '50%', background: T.color, display: 'flex', alignItems: 'center', justifyContent: 'center', top: 4, flexShrink: 0 }}>
                          <T.Icon size={7} style={{ color: '#fff' }} />
                        </div>
                        <div style={{ flex: 1, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                            <div style={{ minWidth: 0 }}>
                              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{ev.title || ev.event_type || '—'}</p>
                              {(ev.subtitle || ev.description) && <p style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.subtitle || ev.description}</p>}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
                              {ev.score != null && <ScoreBadge score={ev.score} size="sm" />}
                              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(ev.timestamp || ev.created_at)}</span>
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
                {score != null ? (
                  <>
                    <div style={{ textAlign: 'center', marginBottom: 12 }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 44, fontWeight: 800, color: scoreColor(score), lineHeight: 1 }}>{Math.round(score)}%</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: scoreColor(score), marginTop: 4 }}>{level}</div>
                    </div>
                    <ProgressBar pct={score} color={scoreColor(score)} height={8} />
                    <div style={{ marginTop: 14 }}>
                      {compList.map(c => (
                        <div key={c.label} style={{ marginBottom: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{c.label}{c.weight != null && <span style={{ color: 'var(--text-muted)', fontSize: 10 }}> ({c.weight}%)</span>}</span>
                            <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(c.score) }}>{Math.round(c.score)}%</span>
                          </div>
                          <ProgressBar pct={c.score} color={scoreColor(c.score)} height={4} />
                        </div>
                      ))}
                    </div>
                  </>
                ) : <EmptyState icon={Target} message="Score builds from resume, exams, and roadmap." />}
              </Card>

              {/* Account Info */}
              <Card>
                <SectionHeader title="Account Info" icon={User} accent="#94A3B8" />
                {[
                  { label: 'Role',       value: 'Candidate' },
                  { label: 'Status',     value: 'Active' },
                  { label: 'Last Login', value: fmtDate(lastLogin) },
                  { label: 'Roadmap',    value: roadmapPct != null ? `${roadmapPct}%` : '—' },
                  { label: 'Exam Rate',  value: examRate != null ? `${examRate}%` : '—' },
                ].map(row => (
                  <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{row.label}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{row.value ?? '—'}</span>
                  </div>
                ))}
              </Card>

              {/* Risk Signals */}
              {riskSignals.length > 0 && (
                <Card>
                  <SectionHeader title="Risk Signals" icon={AlertTriangle} accent="var(--red)" count={riskSignals.length} />
                  {riskSignals.map((r, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px', background: 'var(--red-light)', borderRadius: 8, marginBottom: 5 }}>
                      <span style={{ fontSize: 11, color: 'var(--red)', fontWeight: 500 }}>{r.component}</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--red)' }}>{r.score != null ? `${Math.round(r.score)}%` : '—'}</span>
                    </div>
                  ))}
                </Card>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════ RESUME TAB ══════════════════════ */}
        {activeTab === 'resume' && (() => {
          const allResumes    = resume?.resumes          || [];
          const latestAn      = resume?.latest_analysis  || null;
          const resumeScHist  = resume?.resume_scores    || [];
          const profSkills    = resume?.skills           || [];
          const extSkills     = resume?.extracted_skills || [];
          const matchSkills   = resume?.matching_skills  || [];
          const missingSkills = resume?.missing_skills   || [];
          const skillStatus   = resume?.skill_status     || {};

          return (
            <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div>
                {/* Uploaded Resumes */}
                <Card style={{ marginBottom: 16 }}>
                  <SectionHeader title="Uploaded Resumes" icon={FileText} accent="var(--purple)" count={allResumes.length || undefined} />
                  {allResumes.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {allResumes.map((r, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                          <FileText size={13} style={{ color: 'var(--purple)', flexShrink: 0 }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r?.original_filename || r?.filename || 'Resume'}</p>
                            <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(r?.uploaded_at)}</p>
                          </div>
                          {i === 0 && <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--green)', background: 'var(--green-light)', padding: '2px 7px', borderRadius: 99, flexShrink: 0 }}>Latest</span>}
                          {(r?._id || r?.id) && (
                            <button
                              title="Download resume"
                              onClick={async () => {
                                try {
                                  const resumeId = r._id || r.id;
                                  const res = await axios.get(
                                    `/api/manager/employees/${userId}/resume/${resumeId}/download`,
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
                              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: 7, background: 'var(--purple-light)', color: 'var(--purple)', border: 'none', cursor: 'pointer', flexShrink: 0 }}
                            >
                              <Download size={12} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : <EmptyState icon={FileText} message="No resumes uploaded yet." />}
                </Card>

                {/* Latest Resume Analysis */}
                <Card style={{ marginBottom: 16 }}>
                  <SectionHeader title="Latest Resume Analysis" icon={BarChart2} accent="var(--purple)" />
                  {latestAn ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
                        {[
                          { label: 'ATS Score',      value: <ScoreBadge score={latestAn.final_readiness_score} /> },
                          { label: 'Matched Skills', value: latestAn.matched_skills?.length ?? 0 },
                          { label: 'Skill Gaps',     value: latestAn.missing_skills?.length ?? 0 },
                        ].map(it => (
                          <div key={it.label} style={{ padding: '10px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, textAlign: 'center', border: '1px solid var(--border)' }}>
                            <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{it.value}</div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{it.label}</div>
                          </div>
                        ))}
                      </div>
                      <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 10 }}>
                        Analyzed: {fmtDate(latestAn.analyzed_at)}{latestAn.resume_filename ? ` · ${latestAn.resume_filename}` : ''}{latestAn.jd_title ? ` · Role: ${latestAn.jd_title}` : ''}
                      </p>
                      {latestAn.explanation && (
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', borderRadius: 8, padding: '10px 12px', lineHeight: 1.6, border: '1px solid var(--border)' }}>
                          {latestAn.explanation.slice(0, 350)}{latestAn.explanation.length > 350 ? '…' : ''}
                        </div>
                      )}
                    </>
                  ) : <EmptyState icon={BarChart2} message="No resume analysis yet." />}
                </Card>

                {/* ATS Score History */}
                <Card>
                  <SectionHeader title="ATS Score History" icon={TrendingUp} accent="var(--amber)" />
                  {resumeScHist.length > 0 ? (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                      {resumeScHist.map((s, i) => {
                        const isLatest = i === resumeScHist.length - 1;
                        const sc = typeof s.score === 'number' ? s.score : null;
                        return (
                          <div key={i} style={{ flex: 1, textAlign: 'center', padding: '10px 8px', background: isLatest && sc != null ? scoreBg(sc) : 'var(--bg-surface-2)', borderRadius: 10, border: `1px solid ${isLatest && sc != null ? scoreColor(sc) + '40' : 'var(--border)'}` }}>
                            <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: sc != null ? scoreColor(sc) : 'var(--text-muted)' }}>{sc != null ? `${sc}%` : '—'}</div>
                            <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>{fmtDate(s.analyzed_at)}</div>
                            {isLatest && <div style={{ fontSize: 9, fontWeight: 600, color: sc != null ? scoreColor(sc) : 'var(--text-muted)', marginTop: 1 }}>Latest</div>}
                          </div>
                        );
                      })}
                    </div>
                  ) : <EmptyState icon={TrendingUp} message="No score history yet." />}
                </Card>
              </div>

              <div>
                {/* Skills Intelligence */}
                <Card style={{ marginBottom: 16 }}>
                  <SectionHeader title="Skills Intelligence" icon={Award} accent="var(--accent)" />
                  {latestAn?.jd_title && (
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 12, marginTop: -6 }}>
                      Analyzed against role: <b style={{ color: 'var(--text-secondary)' }}>{latestAn.jd_title}</b>
                    </p>
                  )}
                  {Object.keys(skillStatus).length > 0 && (
                    <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                      {Object.entries(SKILL_STATUS_META).map(([key, meta]) => (
                        <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--text-muted)' }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: meta.dot }} />
                          {key.charAt(0).toUpperCase() + key.slice(1)}
                        </span>
                      ))}
                    </div>
                  )}
                  {[
                    { title: 'Profile Skills',        skills: profSkills,  color: 'var(--accent)',  bg: 'var(--accent-light)'  },
                    { title: 'Extracted from Resume', skills: extSkills,   color: 'var(--green)',   bg: 'var(--green-light)'   },
                    { title: 'Role-Matching Skills',  skills: matchSkills, color: 'var(--purple)',  bg: 'var(--purple-light)'  },
                  ].filter(g => g.skills.length > 0).map(group => (
                    <div key={group.title} style={{ marginBottom: 12 }}>
                      <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>{group.title}</p>
                      <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                        {group.skills.filter(Boolean).map(s => <Chip key={s} label={s} color={group.color} bg={group.bg} status={skillStatus[skillKey(s)]?.status} />)}
                      </div>
                    </div>
                  ))}
                  {!profSkills.length && !extSkills.length && !matchSkills.length && <EmptyState icon={Award} message="No skills data yet." />}
                </Card>

                {/* Skill Gaps */}
                {missingSkills.length > 0 && (
                  <Card style={{ marginBottom: 16 }}>
                    <SectionHeader title="Skill Gaps" icon={AlertTriangle} accent="var(--red)" count={missingSkills.length} />
                    <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                      {missingSkills.slice(0, 15).filter(Boolean).map(s => <Chip key={s} label={s} color="var(--red)" bg="var(--red-light)" />)}
                    </div>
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
                    const canPreview = (c.mime_type || '').includes('pdf') || (c.mime_type || '').startsWith('image/');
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
                                const res = await axios.get(`/api/manager/certificates/${c._id}/preview`, { responseType: 'blob' });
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
          );
        })()}

        {/* ══════════════════════ LEARNING TAB ══════════════════════ */}
        {activeTab === 'learning' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div>
                <Card style={{ marginBottom: 16 }}>
                  <SectionHeader title="Learning Overview" icon={Target} accent="var(--amber)" />
                  {!learningOverview ? (
                    <EmptyState icon={Target} message="No learning data yet." />
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{learningOverview.completed ?? 0} / {learningOverview.total_assigned ?? 0} completed</span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--amber)' }}>{learningOverview.completion_rate ?? 0}%</span>
                      </div>
                      <ProgressBar pct={learningOverview.completion_rate ?? 0} color="var(--amber)" height={8} />
                      <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {[
                          { label: 'Total Assigned',   value: learningOverview.total_assigned  ?? 0, color: 'var(--text-primary)', bg: 'var(--bg-surface-2)' },
                          { label: 'Completed',         value: learningOverview.completed       ?? 0, color: 'var(--green)',  bg: 'var(--green-light)'  },
                          { label: 'In Progress',       value: learningOverview.in_progress     ?? 0, color: 'var(--accent)', bg: 'var(--accent-light)' },
                          { label: 'Overdue',           value: learningOverview.overdue         ?? 0, color: 'var(--red)',    bg: 'var(--red-light)'    },
                        ].map(row => (
                          <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: row.bg, borderRadius: 9 }}>
                            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>{row.label}</span>
                            <span style={{ fontSize: 15, fontWeight: 800, color: row.color }}>{row.value}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </Card>

                {/* Course Assignments */}
                {(learningOverview?.assignments || []).length > 0 && (
                  <Card>
                    <SectionHeader title="Course Assignments" icon={BookOpen} accent="var(--accent)" count={(learningOverview.assignments || []).length} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(learningOverview.assignments || []).map((a, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', background: 'var(--bg-surface-2)', borderRadius: 8, border: '1px solid var(--border)' }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: a.status === 'completed' ? 'var(--green)' : a.status === 'overdue' ? 'var(--red)' : 'var(--amber)', background: a.status === 'completed' ? 'var(--green-light)' : a.status === 'overdue' ? 'var(--red-light)' : 'var(--amber-light)', padding: '2px 8px', borderRadius: 99, flexShrink: 0 }}>
                            {a.status || 'assigned'}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--text-primary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.title || '—'}</span>
                          {a.score != null && <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(a.score), flexShrink: 0 }}>{Math.round(a.score)}%</span>}
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </div>

              <div>
                {/* Consistency */}
                <Card style={{ marginBottom: 16 }}>
                  <SectionHeader title="Learning Velocity" icon={Zap} accent="var(--green)" />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div style={{ textAlign: 'center', padding: '14px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: 'var(--amber)' }}>{roadmapPct != null ? `${roadmapPct}%` : '—'}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>Roadmap Progress</div>
                    </div>
                    <div style={{ textAlign: 'center', padding: '14px 12px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: skills.learning_velocity != null ? (skills.learning_velocity >= 0 ? 'var(--green)' : 'var(--red)') : 'var(--text-muted)' }}>
                        {skills.learning_velocity != null ? `${skills.learning_velocity > 0 ? '+' : ''}${skills.learning_velocity?.toFixed(1)}` : '—'}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>Skill Velocity</div>
                    </div>
                  </div>
                </Card>

                {/* Stagnant skills */}
                <Card style={{ marginBottom: 16 }}>
                  <SectionHeader title="Stagnant Skill Gaps" icon={AlertTriangle} accent="var(--red)" count={(skills.stagnant_skills || []).length || undefined} />
                  {(skills.stagnant_skills || []).length > 0 ? (
                    <>
                      <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>Persisted in gap reports — requires targeted learning.</p>
                      <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                        {(skills.stagnant_skills || []).map(s => <Chip key={s} label={s} color="var(--red)" bg="var(--red-light)" />)}
                      </div>
                    </>
                  ) : <EmptyState icon={AlertTriangle} message="No stagnant skill patterns detected." />}
                </Card>
              </div>
            </div>

            {/* Lazy-loaded learning intelligence */}
            {learningIntel && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>
                {learningIntel.consistency && (
                  <Card>
                    <SectionHeader title="Learning Consistency" icon={Zap} accent="var(--green)" />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                      {[
                        { label: 'Streak',        value: `${learningIntel.consistency.streak_days ?? 0}d`, color: (learningIntel.consistency.streak_days ?? 0) >= 3 ? 'var(--green)' : 'var(--amber)' },
                        { label: 'Inactive',      value: (learningIntel.consistency.inactive_days >= 999) ? '—' : `${learningIntel.consistency.inactive_days}d`, color: (learningIntel.consistency.inactive_days ?? 0) <= 7 ? 'var(--green)' : (learningIntel.consistency.inactive_days ?? 0) <= 14 ? 'var(--amber)' : 'var(--red)' },
                        { label: 'Velocity (30d)',value: learningIntel.consistency.velocity_30d ?? 0,  color: 'var(--accent)' },
                        { label: 'Engagement',    value: learningIntel.consistency.engagement_score ?? 0, color: (learningIntel.consistency.engagement_score ?? 0) >= 60 ? 'var(--green)' : 'var(--amber)' },
                      ].map(m => (
                        <div key={m.label} style={{ textAlign: 'center', padding: '12px 8px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: m.color }}>{m.value}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{m.label}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop: 10, padding: '8px 12px', background: 'var(--bg-surface-2)', borderRadius: 8 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Momentum: </span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: learningIntel.consistency.momentum === 'improving' ? 'var(--green)' : learningIntel.consistency.momentum === 'inactive' ? 'var(--red)' : 'var(--amber)', textTransform: 'capitalize' }}>{learningIntel.consistency.momentum ?? '—'}</span>
                    </div>
                  </Card>
                )}

                {/* Assigned Learning Paths */}
                {(learningIntel.paths || []).length > 0 ? (
                  <Card>
                    <SectionHeader title="Assigned Learning Paths" icon={Target} accent="var(--purple)" count={(learningIntel.paths || []).length} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {(learningIntel.paths || []).map(lp => {
                        const prog = lp.progress ?? 0;
                        const now  = new Date();
                        const dl   = lp.deadline ? new Date(lp.deadline) : null;
                        const isOverdue  = dl && dl < now && lp.status !== 'completed';
                        const daysLeft   = dl ? Math.ceil((dl - now) / 86400000) : null;
                        const sc    = lp.status === 'completed' ? 'var(--green)' : isOverdue ? 'var(--red)' : lp.status === 'in_progress' ? 'var(--accent)' : 'var(--amber)';
                        const scBg  = lp.status === 'completed' ? 'var(--green-light)' : isOverdue ? 'var(--red-light)' : lp.status === 'in_progress' ? 'var(--accent-light)' : 'var(--amber-light)';
                        const stLabel = lp.status === 'completed' ? 'Completed' : isOverdue ? 'Overdue' : lp.status === 'in_progress' ? 'In Progress' : 'Pending';
                        return (
                          <div key={lp._id} style={{ padding: '12px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: `1px solid var(--border)`, borderLeft: `3px solid ${sc}` }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6, gap: 8 }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>{lp.path_title || 'Learning Path'}</p>
                                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 9, fontWeight: 700, color: sc, background: scBg, padding: '1px 7px', borderRadius: 99 }}>{stLabel}</span>
                                  {lp.path_category && <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--purple)', background: 'var(--purple-light)', padding: '1px 7px', borderRadius: 99 }}>{lp.path_category}</span>}
                                </div>
                              </div>
                              <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, color: sc, flexShrink: 0 }}>{prog}%</div>
                            </div>
                            <div style={{ height: 5, background: 'var(--border)', borderRadius: 99, overflow: 'hidden', marginBottom: 8 }}>
                              <div style={{ height: '100%', width: `${prog}%`, background: sc, borderRadius: 99, transition: 'width 0.4s ease' }} />
                            </div>
                            {dl && (
                              <span style={{ fontSize: 11, fontWeight: isOverdue ? 700 : 400, color: isOverdue ? 'var(--red)' : daysLeft != null && daysLeft <= 7 ? 'var(--amber)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Clock size={10} />
                                {isOverdue ? `Overdue · ${fmtDate(lp.deadline)}` : daysLeft != null && daysLeft <= 7 ? `${daysLeft}d left · ${fmtDate(lp.deadline)}` : `Due ${fmtDate(lp.deadline)}`}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                ) : learningIntel !== null && (
                  <Card>
                    <SectionHeader title="Assigned Learning Paths" icon={Target} accent="var(--purple)" />
                    <EmptyState icon={BookOpen} message="No learning paths assigned yet. Use 'Assign Learning' to get started." />
                  </Card>
                )}

                {/* Admin/Manager-Assigned Courses */}
                {(() => {
                  const courses = learningIntel.courseAssignments || [];
                  return (
                    <Card>
                      <SectionHeader title="Assigned Courses" icon={BookOpen} accent="var(--accent)" count={courses.length || undefined} />
                      {courses.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                          <BookOpen size={26} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No courses assigned yet</p>
                          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Use the <strong>Assign Learning</strong> button above to assign a course or learning path.</p>
                        </div>
                      ) : (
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
                      )}
                    </Card>
                  );
                })()}

                {/* AI Recommendations */}
                {(learningIntel.recommendations?.recommendations || []).length > 0 && (
                  <Card>
                    <SectionHeader title="AI Learning Recommendations" icon={Brain} accent="var(--purple)" count={(learningIntel.recommendations.recommendations || []).length} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {(learningIntel.recommendations.recommendations || []).slice(0, 6).map((rec, i) => {
                        const pc = rec.priority === 'high' ? 'var(--red)' : rec.priority === 'medium' ? 'var(--amber)' : 'var(--green)';
                        const pb = rec.priority === 'high' ? 'var(--red-light)' : rec.priority === 'medium' ? 'var(--amber-light)' : 'var(--green-light)';
                        return (
                          <div key={i} style={{ padding: '9px 12px', background: 'var(--bg-surface-2)', borderRadius: 9, border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', flex: 1, marginRight: 8 }}>{rec.title}</span>
                              <span style={{ fontSize: 9, fontWeight: 700, color: pc, background: pb, padding: '2px 7px', borderRadius: 99, flexShrink: 0, textTransform: 'capitalize' }}>{rec.priority}</span>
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
          </>
        )}

        {/* ══════════════════════ READINESS TAB ══════════════════════ */}
        {activeTab === 'readiness' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Card>
              <SectionHeader title="Composite Readiness Score" icon={Target} accent="var(--purple)" />
              <div style={{ textAlign: 'center', padding: '20px 0 14px' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 64, fontWeight: 800, color: score != null ? scoreColor(score) : 'var(--text-muted)', lineHeight: 1 }}>{score != null ? `${Math.round(score)}%` : '—'}</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: score != null ? scoreColor(score) : 'var(--text-muted)', marginTop: 8 }}>{level}</div>
                {readiness.computed_at && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Computed {fmtDate(readiness.computed_at)}</div>}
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
                          {c.label}{c.weight != null && <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 6 }}>({c.weight}% weight)</span>}
                        </span>
                        <ScoreBadge score={c.score} size="sm" />
                      </div>
                      <ProgressBar pct={c.score ?? 0} color={scoreColor(c.score ?? 0)} height={6} />
                      {c.detail && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{c.detail}</p>}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {(readiness.history || []).length > 0 && (
              <Card>
                <SectionHeader title="Readiness History" icon={TrendingUp} accent="var(--green)" count={(readiness.history || []).length} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[...(readiness.history || [])].reverse().map((h, i) => (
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

            {recs.length > 0 && (
              <Card>
                <SectionHeader title="Coaching Recommendations" icon={Brain} accent="var(--purple)" count={recs.length} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {recs.map((r, i) => {
                    const pc = r.priority === 'high' ? 'var(--red)' : r.priority === 'medium' ? 'var(--amber)' : 'var(--green)';
                    const pb = r.priority === 'high' ? 'var(--red-light)' : r.priority === 'medium' ? 'var(--amber-light)' : 'var(--green-light)';
                    return (
                      <div key={i} style={{ display: 'flex', gap: 10, padding: '10px 12px', background: pb, borderRadius: 9, border: '1px solid var(--border)' }}>
                        <div style={{ width: 7, height: 7, borderRadius: '50%', background: pc, marginTop: 5, flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: 12, fontWeight: 600, color: pc }}>{r.action}</p>
                          <span style={{ fontSize: 10, fontWeight: 700, color: pc, textTransform: 'capitalize' }}>{r.priority} · {r.category}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* ══════════════════════ SKILL EVOLUTION TAB ══════════════════════ */}
        {activeTab === 'skill-evo' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              {[
                { label: 'Learning Velocity', value: skills.learning_velocity != null ? `${skills.learning_velocity > 0 ? '+' : ''}${skills.learning_velocity}%` : '—', color: (skills.learning_velocity ?? 0) > 0 ? 'var(--green)' : (skills.learning_velocity ?? 0) < 0 ? 'var(--red)' : 'var(--text-muted)' },
                { label: 'Engagement',        value: skills.engagement_score  != null ? `${skills.engagement_score}%`  : '—', color: 'var(--purple)' },
                { label: 'Adaptability',      value: skills.adaptability_score != null ? `${skills.adaptability_score}%` : '—', color: 'var(--amber)' },
                { label: 'Net Skill Gain',    value: skills.skill_growth?.net_gain != null ? (skills.skill_growth.net_gain > 0 ? `+${skills.skill_growth.net_gain}` : `${skills.skill_growth.net_gain}`) : '—', color: (skills.skill_growth?.net_gain ?? 0) > 0 ? 'var(--green)' : 'var(--red)' },
              ].map(m => (
                <div key={m.label} style={{ padding: '12px 8px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)', textAlign: 'center' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: m.color }}>{m.value}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{m.label}</div>
                </div>
              ))}
            </div>

            {(skills.skill_growth?.gained?.length > 0 || skills.skill_growth?.lost?.length > 0 || skills.skill_growth?.maintained?.length > 0) && (
              <Card>
                <SectionHeader title="Skill Growth Analysis" icon={TrendingUp} accent="var(--green)" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                  {[
                    { label: 'Gained',     items: skills.skill_growth?.gained     || [], color: 'var(--green)',  bg: 'var(--green-light)'  },
                    { label: 'Maintained', items: skills.skill_growth?.maintained || [], color: 'var(--purple)', bg: 'var(--purple-light)' },
                    { label: 'Lost',       items: skills.skill_growth?.lost       || [], color: 'var(--red)',    bg: 'var(--red-light)'    },
                  ].map(col => (
                    <div key={col.label}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: col.color, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{col.label} ({col.items.length})</div>
                      {col.items.length === 0 ? <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>None</div> : col.items.map(sk => (
                        <div key={sk} style={{ fontSize: 11, padding: '3px 8px', marginBottom: 4, background: col.bg, color: col.color, borderRadius: 6, fontWeight: 600 }}>{sk}</div>
                      ))}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {(skills.emerging_skills || []).length > 0 && (
              <Card>
                <SectionHeader title="Emerging Skills" icon={Zap} accent="var(--amber)" count={(skills.emerging_skills || []).length} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(skills.emerging_skills || []).map(sk => (
                    <span key={sk} style={{ fontSize: 12, padding: '4px 12px', background: 'var(--amber-light)', color: 'var(--amber)', borderRadius: 99, fontWeight: 700, border: '1px solid var(--border-md)' }}>{sk}</span>
                  ))}
                </div>
              </Card>
            )}

            {(skills.stagnant_skills || []).length > 0 && (
              <Card>
                <SectionHeader title="Persistently Missing Skills" icon={AlertTriangle} accent="var(--red)" count={(skills.stagnant_skills || []).length} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(skills.stagnant_skills || []).map(sk => (
                    <span key={sk} style={{ fontSize: 12, padding: '4px 12px', background: 'var(--red-light)', color: 'var(--red)', borderRadius: 99, fontWeight: 600, border: '1px solid var(--border-md)' }}>{sk}</span>
                  ))}
                </div>
              </Card>
            )}

            {(skills.mastery_trend || []).length > 1 && (
              <Card>
                <SectionHeader title="Mastery Score Trend" icon={Activity} accent="var(--accent)" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(skills.mastery_trend || []).map((t, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', width: 72, flexShrink: 0 }}>{t.date}</span>
                      <div style={{ flex: 1 }}><ProgressBar pct={t.score ?? 0} color={scoreColor(t.score ?? 0)} height={8} /></div>
                      <ScoreBadge score={t.score} size="sm" />
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {(skills.current_skills || []).length > 0 && (
              <Card>
                <SectionHeader title="Current Skills" icon={Award} accent="var(--accent)" count={(skills.current_skills || []).length} />
                <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                  {(skills.current_skills || []).map(s => <Chip key={s} label={s} color="var(--accent)" bg="var(--accent-light)" />)}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* ══════════════════════ TIMELINE TAB ══════════════════════ */}
        {activeTab === 'timeline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {timeline.length === 0 ? (
              <Card><EmptyState icon={Calendar} message="No timeline events yet. Activity appears as the employee engages with the platform." /></Card>
            ) : (
              <Card>
                <SectionHeader title="Career Intelligence Timeline" icon={Calendar} accent="var(--purple)" count={timeline.length} />
                <div style={{ position: 'relative', paddingLeft: 28 }}>
                  <div style={{ position: 'absolute', left: 10, top: 0, bottom: 0, width: 2, background: 'var(--border)', borderRadius: 2 }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                    {timeline.map((ev, i) => {
                      const iconMap   = { resume: FileText, interview: Activity, exam: Award, exam_completed: Award, roadmap: BookOpen, readiness: Target, skill: Zap, resume_uploaded: FileText };
                      const colorMap  = { resume: 'var(--purple)', interview: 'var(--green)', exam: 'var(--amber)', exam_completed: 'var(--amber)', roadmap: 'var(--purple)', readiness: 'var(--accent)', skill: 'var(--amber)', resume_uploaded: 'var(--purple)' };
                      const evType    = (ev.type || ev.event_type || '').split('_')[0];
                      const EvIcon    = iconMap[ev.type || ev.event_type] || iconMap[evType] || Activity;
                      const evColor   = colorMap[ev.type || ev.event_type] || colorMap[evType] || 'var(--purple)';
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 14, paddingBottom: i < timeline.length - 1 ? 18 : 0 }}>
                          <div style={{ width: 22, height: 22, borderRadius: '50%', background: evColor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginLeft: -11, marginTop: 2, zIndex: 1, position: 'relative' }}>
                            <EvIcon size={11} color="#fff" />
                          </div>
                          <div style={{ flex: 1, padding: '8px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                              <div>
                                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{ev.title || ev.event_type || 'Event'}</p>
                                {(ev.description || ev.subtitle) && <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{ev.description || ev.subtitle}</p>}
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                                {ev.score != null && <ScoreBadge score={ev.score} size="sm" />}
                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{fmtDate(ev.timestamp || ev.created_at)}</span>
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
        {activeTab === 'risk' && (() => {
          const vel          = skills.learning_velocity;
          const stagnantCnt  = (skills.stagnant_skills || []).length;
          const lastActivity = timeline[0]?.timestamp || timeline[0]?.created_at;
          const daysSince    = lastActivity ? Math.floor((Date.now() - new Date(lastActivity)) / 86400000) : null;

          const risks = [
            { id: 'readiness', title: 'Readiness Score', value: score != null ? `${Math.round(score)}%` : '—', level: score == null ? 'unknown' : score < 40 ? 'critical' : score < 61 ? 'warning' : 'good', detail: score == null ? 'No readiness data.' : score < 40 ? 'Below deployment threshold. Coaching needed immediately.' : score < 61 ? 'Approaching project-ready threshold.' : 'On track for deployment.' },
            { id: 'velocity',  title: 'Learning Velocity', value: vel != null ? `${vel > 0 ? '+' : ''}${vel}% per cycle` : '—', level: vel == null ? 'unknown' : vel < -5 ? 'critical' : vel < 0 ? 'warning' : vel === 0 ? 'warning' : 'good', detail: vel == null ? 'Not enough data to compute trend.' : vel < 0 ? 'Score declining across resume submissions.' : vel === 0 ? 'No measurable improvement.' : 'Positive learning trajectory.' },
            { id: 'stagnation',title: 'Skill Stagnation', value: stagnantCnt > 0 ? `${stagnantCnt} persistent gaps` : 'None', level: stagnantCnt >= 4 ? 'critical' : stagnantCnt >= 2 ? 'warning' : 'good', detail: stagnantCnt === 0 ? 'No recurring skill gaps detected.' : `${stagnantCnt} skills persistently missing across uploads.` },
            { id: 'inactivity',title: 'Inactivity Risk', value: daysSince != null ? `${daysSince}d since last activity` : '—', level: daysSince == null ? 'unknown' : daysSince > 30 ? 'critical' : daysSince > 14 ? 'warning' : 'good', detail: daysSince == null ? 'No recorded activity.' : daysSince > 30 ? 'Inactive for over a month.' : daysSince > 14 ? 'Low engagement in the past two weeks.' : 'Recently active.' },
          ];
          const riskColors = { critical: 'var(--red)', warning: 'var(--amber)', good: 'var(--green)', unknown: 'var(--text-muted)' };
          const riskBg     = { critical: 'var(--red-light)', warning: 'var(--amber-light)', good: 'var(--green-light)', unknown: 'var(--bg-surface-2)' };
          const riskLabel  = { critical: 'Critical', warning: 'Warning', good: 'Good', unknown: 'No Data' };
          const critCount  = risks.filter(r => r.level === 'critical').length;
          const warnCount  = risks.filter(r => r.level === 'warning').length;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {[
                  { label: 'Critical Signals', value: critCount, color: critCount > 0 ? 'var(--red)'   : 'var(--green)' },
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
                      <span style={{ fontSize: 11, fontWeight: 700, color: riskColors[risk.level], padding: '2px 9px', background: `${riskColors[risk.level]}20`, borderRadius: 99 }}>{riskLabel[risk.level]}</span>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: riskColors[risk.level], marginBottom: 4 }}>{risk.value}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{risk.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* ══════════════════════ INTERVIEWS TAB ══════════════════════ */}
        {activeTab === 'interviews' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {interviews === null ? (
              <Card>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 0', gap: 10 }}>
                  <div className="pf-spinner" />
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading interviews…</span>
                </div>
              </Card>
            ) : interviews.length === 0 ? (
              <Card><EmptyState icon={Activity} message="No interviews completed yet." /></Card>
            ) : interviews.map((iv, i) => {
              const fr       = iv?.final_report || {};
              const score    = iv?.score ?? fr?.average_score ?? null;
              const strengths  = Array.isArray(fr.strengths)       ? fr.strengths      : [];
              const weaknesses = Array.isArray(fr.weaknesses)      ? fr.weaknesses     : [];
              const ivRecs     = Array.isArray(fr.recommendations)  ? fr.recommendations : [];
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
                      {ivRecs.length > 0
                        ? ivRecs.slice(0, 4).map((r, j) => <p key={j} style={{ fontSize: 11, color: 'var(--purple)', marginBottom: 3, paddingLeft: 8, borderLeft: '2px solid var(--purple)' }}>{r}</p>)
                        : <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</p>}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* ══════════════════════ ASSESSMENTS TAB ══════════════════════ */}
        {activeTab === 'assessments' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {examAssignments === null ? (
              <Card>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 0', gap: 10 }}>
                  <div className="pf-spinner" />
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading assessments…</span>
                </div>
              </Card>
            ) : (() => {
              const safeExams     = examAssignments || [];
              const completedCnt  = safeExams.filter(e => e?.status === 'completed').length;
              const pendingCnt    = safeExams.filter(e => e?.status === 'pending').length;
              const overdueCnt    = safeExams.filter(e => e?.status === 'overdue').length;
              return (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                    {[
                      { label: 'Assigned',  value: safeExams.length, color: 'var(--purple)' },
                      { label: 'Completed', value: completedCnt,      color: 'var(--green)'  },
                      { label: 'Pending',   value: pendingCnt,         color: 'var(--amber)'  },
                      { label: 'Overdue',   value: overdueCnt,         color: overdueCnt > 0 ? 'var(--red)' : 'var(--text-muted)' },
                    ].map(s => (
                      <Card key={s.label} style={{ textAlign: 'center', padding: '14px 16px' }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: s.color }}>{s.value}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{s.label}</div>
                      </Card>
                    ))}
                  </div>

                  <Card>
                    <SectionHeader title="Exam Assignments" icon={BookOpen} accent="var(--purple)" count={safeExams.length || undefined} />
                    {safeExams.length > 0 ? (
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
                            {safeExams.map((ea, i) => {
                              const stCfg = {
                                completed: { color: 'var(--green)', bg: 'var(--green-light)', label: 'Done'    },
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
                    ) : <EmptyState icon={BookOpen} message="No exams assigned to this employee yet." />}
                  </Card>
                </>
              );
            })()}
          </div>
        )}

        {/* ══════════════════════ AI COACHING TAB ══════════════════════ */}
        {activeTab === 'ai-coaching' && (() => {
          const vel       = skills.learning_velocity;
          const stagnant  = skills.stagnant_skills || [];
          const emerging  = skills.emerging_skills || [];

          const autoRecs = [];
          if (score != null && score < 61) autoRecs.push({ type: 'readiness', priority: 'high',   text: `Readiness (${Math.round(score)}%) is below the 61% deployment threshold. Focus on weak component scores.` });
          if (vel != null && vel < 0)      autoRecs.push({ type: 'velocity',  priority: 'high',   text: `Learning velocity is ${vel}% (declining). Review skill gap analysis.` });
          if (stagnant.length >= 3)        autoRecs.push({ type: 'skills',    priority: 'medium', text: `${stagnant.length} skills persistently missing: ${stagnant.slice(0,3).join(', ')}. Assign targeted learning resources.` });
          if (emerging.length > 0)         autoRecs.push({ type: 'emerging',  priority: 'low',    text: `${emerging.length} new skills detected: ${emerging.slice(0,3).join(', ')}. Reinforce with project assignments.` });

          const fromRecs = recs.map(r => ({ type: r.category || 'ai', priority: r.priority || 'medium', text: r.action }));
          const combined = [...fromRecs, ...autoRecs];
          const priorityOrder = { high: 0, medium: 1, low: 2 };
          combined.sort((a, b) => (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1));

          const pColor = { high: 'var(--red)', medium: 'var(--amber)', low: 'var(--green)' };
          const pBg    = { high: 'var(--red-light)', medium: 'var(--amber-light)', low: 'var(--green-light)' };

          return combined.length === 0 ? (
            <Card><EmptyState icon={Brain} message="No coaching recommendations yet. More platform activity produces richer insights." /></Card>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {['high', 'medium', 'low'].map(p => {
                  const cnt = combined.filter(r => r.priority === p).length;
                  return (
                    <div key={p} style={{ padding: '12px 8px', background: pBg[p], borderRadius: 10, border: `1px solid ${pColor[p]}30`, textAlign: 'center' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: pColor[p] }}>{cnt}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3, textTransform: 'capitalize' }}>{p} Priority</div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {combined.map((rec, i) => (
                  <div key={i} style={{ padding: '14px 16px', background: 'var(--bg-surface-2)', borderRadius: 12, border: `1px solid ${pColor[rec.priority] || 'var(--border)'}30`, borderLeft: `4px solid ${pColor[rec.priority] || 'var(--border)'}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Brain size={14} style={{ color: pColor[rec.priority] || 'var(--text-muted)' }} />
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{rec.type}</span>
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, color: pColor[rec.priority], padding: '2px 9px', background: pBg[rec.priority] || 'var(--bg-surface)', borderRadius: 99 }}>{rec.priority} priority</span>
                    </div>
                    <p style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.6, margin: 0 }}>{rec.text}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

      </div>
    </AdminLayout>
  );
}
