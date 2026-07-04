import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import jsPDF from 'jspdf';
import Editor from '@monaco-editor/react';
import { useAuth } from '../../context/AuthContext';
import ConfirmModal from '../../components/shared/ConfirmModal';
import {
  ClipboardList, CheckCircle2, Clock, ChevronLeft, ChevronRight,
  Award, Loader2, Trophy, Check, Play, X, BookOpen,
  Info, Target, AlertCircle, ArrowRight, Download,
  CheckCircle, Lightbulb, ChevronDown, ChevronUp, TrendingUp,
  Code2, Bug, ShieldCheck,
} from 'lucide-react';
import {
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Tooltip, ResponsiveContainer,
} from 'recharts';
import { toast } from 'sonner';

function getMonacoLanguage(tech) {
  if (!tech) return 'plaintext';
  const t = tech.toLowerCase();
  if (/python|django|flask|fastapi/.test(t)) return 'python';
  if (/typescript|angular|nest|nestjs/.test(t)) return 'typescript';
  if (/javascript|react|next|vue|express|node/.test(t)) return 'javascript';
  if (/java|spring|springboot|apex|salesforce/.test(t)) return 'java';
  if (/c#|csharp|\.net|asp/.test(t)) return 'csharp';
  if (/sql|soql|sosl|mysql|postgres|anaplan/.test(t)) return 'sql';
  if (/html/.test(t)) return 'html';
  if (/css|scss|sass/.test(t)) return 'css';
  if (/go|golang/.test(t)) return 'go';
  if (/rust/.test(t)) return 'rust';
  if (/ruby/.test(t)) return 'ruby';
  if (/php/.test(t)) return 'php';
  if (/swift/.test(t)) return 'swift';
  if (/kotlin/.test(t)) return 'kotlin';
  if (/shell|bash/.test(t)) return 'shell';
  if (/yaml/.test(t)) return 'yaml';
  if (/json/.test(t)) return 'json';
  if (/xml/.test(t)) return 'xml';
  return 'plaintext';
}

const STORAGE_KEY = 'examhub_active_session';

/* ── helpers ── */
const scoreColor = s => s >= 75 ? 'var(--green)' : s >= 50 ? 'var(--accent)' : 'var(--red)';
const scoreBg    = s => s >= 75 ? 'var(--green-light)' : s >= 50 ? 'var(--accent-light)' : 'var(--red-light)';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'; } catch { return '—'; } };
const scoreLabel = s => s >= 80 ? 'Excellent' : s >= 60 ? 'Good' : s >= 40 ? 'Fair' : 'Needs Work';

/* ── Score Circle (SVG) ── */
function ScoreCircle({ score }) {
  const pct = Math.round(score || 0);
  const R = 46, CIRC = 2 * Math.PI * R;
  const col = pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--accent)' : 'var(--red)';
  return (
    <div style={{ position: 'relative', width: 120, height: 120 }}>
      <svg width="120" height="120" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--border)" strokeWidth="8" />
        <circle cx="60" cy="60" r={R} fill="none" stroke={col} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct / 100)}
          style={{ transition: 'stroke-dashoffset 1.5s cubic-bezier(0.4,0,0.2,1)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{pct}</span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>/ 100</span>
      </div>
    </div>
  );
}

/* ── Info Card ── */
function InfoCard({ icon: Icon, title, items, borderColor, bgColor }) {
  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderLeft: `3px solid ${borderColor}`, borderRadius: 12, padding: '20px 24px', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <div style={{ width: 28, height: 28, background: bgColor, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon size={14} style={{ color: borderColor }} />
        </div>
        <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>{title}</h3>
      </div>
      {items?.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map((item, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '8px 10px', background: bgColor, borderRadius: 8 }}>
              <Icon size={13} style={{ color: borderColor, marginTop: 2, flexShrink: 0 }} />
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>{item}</p>
            </div>
          ))}
        </div>
      ) : (
        <p style={{ fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic', margin: 0 }}>None identified.</p>
      )}
    </div>
  );
}

/* ── Status pill ── */
function StatusPill({ status, score }) {
  if (status === 'completed') {
    const sc = score != null ? Math.round(score) : null;
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: sc != null ? scoreColor(sc) : 'var(--green)', background: sc != null ? scoreBg(sc) : 'var(--green-light)', padding: '3px 10px', borderRadius: 99 }}>
        <CheckCircle2 size={11} />
        Completed{sc != null ? ` · ${sc}%` : ''}
      </span>
    );
  }
  if (status === 'overdue') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--red)', background: 'var(--red-light)', padding: '3px 10px', borderRadius: 99 }}>
        <AlertCircle size={11} /> Overdue
      </span>
    );
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-light)', padding: '3px 10px', borderRadius: 99 }}>
      <Clock size={11} /> Pending
    </span>
  );
}

/* ── Loading skeleton ── */
function Skeleton({ w = '100%', h = 16, r = 8 }) {
  return (
    <div style={{
      width: w, height: h, borderRadius: r,
      background: 'linear-gradient(90deg, #f0f4f8 25%, #e2e8f0 50%, #f0f4f8 75%)',
      backgroundSize: '200% 100%',
      animation: 'shimmer 1.4s ease-in-out infinite',
    }} />
  );
}

/* ── Exam card ── */
function ExamCard({ assignment, onStart }) {
  const isPending  = assignment.status === 'pending';
  const isOverdue  = assignment.status === 'overdue';
  const isDone     = assignment.status === 'completed';
  const borderColor = isDone ? 'rgba(5,150,105,0.2)' : isOverdue ? 'rgba(220,38,38,0.2)' : 'rgba(0,0,0,0.07)';
  const accentGrad  = isDone ? 'linear-gradient(90deg, #059669, #10B981)' : isOverdue ? 'linear-gradient(90deg, #DC2626, #EF4444)' : 'linear-gradient(90deg, #3B82F6, #6366F1)';

  return (
    <div style={{
      background: 'var(--bg-surface)',
      border: `1px solid ${borderColor}`,
      borderRadius: 14,
      padding: '20px 22px',
      transition: 'border-color 0.15s ease',
      position: 'relative',
      overflow: 'hidden',
    }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--border-md)'; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = borderColor; }}
    >
      {/* Accent line */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: accentGrad }} />

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
        {/* Icon */}
        <div style={{
          width: 44, height: 44, borderRadius: 11, flexShrink: 0,
          background: isDone ? 'var(--green-light)' : isOverdue ? 'var(--red-light)' : 'var(--accent-light)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          {isDone    ? <Trophy        size={20} style={{ color: 'var(--green)' }} />
           : isOverdue ? <AlertCircle size={20} style={{ color: 'var(--red)' }} />
           : <ClipboardList          size={20} style={{ color: 'var(--accent)' }} />}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0, lineHeight: 1.3 }}>
              {assignment.exam_title}
            </h3>
            <StatusPill status={assignment.status} score={assignment.score} />
          </div>

          {assignment.topic && (
            <span style={{ display: 'inline-block', marginTop: 6, fontSize: 11, fontWeight: 600, color: 'var(--purple)', background: 'var(--purple-light)', padding: '2px 8px', borderRadius: 99 }}>
              {assignment.topic}
            </span>
          )}

          {assignment.description && (
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8, lineHeight: 1.5, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
              {assignment.description}
            </p>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
            {assignment.question_count > 0 && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <BookOpen size={11} />{assignment.question_count} questions
              </span>
            )}
            {assignment.time_limit_minutes && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Clock size={11} />{assignment.time_limit_minutes} min
              </span>
            )}
            <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Info size={11} />Assigned {fmtDate(assignment.assigned_at)}
            </span>
            {assignment.deadline && !isDone && (
              <span style={{ fontSize: 11, fontWeight: 600, color: isOverdue ? 'var(--red)' : 'var(--accent)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Clock size={11} />Due {fmtDate(assignment.deadline)}
              </span>
            )}
            {isDone && assignment.submitted_at && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle2 size={11} />Submitted {fmtDate(assignment.submitted_at)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Action button */}
      {(isPending || isOverdue) && (
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={() => onStart(assignment)}
            style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '8px 16px', borderRadius: 'var(--radius-md)',
              background: 'var(--text-primary)', color: '#fff', border: 'none',
              fontSize: 13, fontWeight: 500, cursor: 'pointer',
              transition: 'opacity 0.15s ease', fontFamily: 'var(--font-body)',
            }}
            onMouseEnter={e => { e.currentTarget.style.opacity = '0.85'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
          >
            <Play size={13} fill="var(--bg-surface)" />Start Exam
          </button>
        </div>
      )}
    </div>
  );
}

/* ── Instructions modal ── */
function InstructionsModal({ assignment, onConfirm, onClose, loading }) {
  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 16,
    }} onClick={onClose}>
      <div
        style={{
          background: 'var(--bg-surface)', borderRadius: 14, padding: '24px 28px',
          maxWidth: 440, width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
          animation: 'pf-scale-in 0.2s ease both',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <ClipboardList size={20} style={{ color: 'var(--accent)' }} />
          </div>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{assignment.exam_title}</h2>
            {assignment.topic && <p style={{ fontSize: 11, color: 'var(--purple)', fontWeight: 600, marginTop: 2 }}>{assignment.topic}</p>}
          </div>
        </div>

        {assignment.description && (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 14, padding: '10px 14px', background: 'var(--bg-surface-2)', borderRadius: 8 }}>
            {assignment.description}
          </p>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          {[
            { icon: BookOpen, label: `${assignment.question_count || '?'} Questions` },
            { icon: Clock, label: assignment.time_limit_minutes ? `${assignment.time_limit_minutes} min limit` : 'Timed exam' },
            { icon: Award, label: 'Scored automatically' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} style={{ flex: 1, padding: '8px 6px', background: 'var(--bg-surface-2)', borderRadius: 8, textAlign: 'center' }}>
              <Icon size={14} style={{ color: 'var(--text-secondary)', marginBottom: 3 }} />
              <p style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-secondary)', margin: 0 }}>{label}</p>
            </div>
          ))}
        </div>

        <div style={{ background: 'var(--accent-light)', border: '1px solid #FDE68A', borderRadius: 8, padding: '10px 14px', marginBottom: 16 }}>
          <p style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'flex-start', gap: 8, margin: 0 }}>
            <Info size={12} style={{ flexShrink: 0, marginTop: 1 }} />
            This exam is timed. Read each question carefully. Your answers auto-save as you go. The exam will auto-submit when time runs out.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '10px', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)', background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)', transition: 'all 0.18s ease' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--bg-surface)'}>
            Cancel
          </button>
          <button onClick={onConfirm} disabled={loading} style={{ flex: 2, padding: '10px', borderRadius: 8, border: 'none', background: loading ? 'var(--text-muted)' : 'var(--text-primary)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, transition: 'background 0.18s ease' }}>
            {loading ? <><Loader2 size={15} style={{ animation: 'spin 0.8s linear infinite' }} />Loading…</> : <><Play size={14} fill="var(--bg-surface)" />Begin Exam</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ═══════════════════════════════════════════════════════════════ */
export default function ExamHub() {
  const { user } = useAuth();
  const [assignments,   setAssignments]   = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [loadError,     setLoadError]     = useState(null);
  const [sessionRestored, setSessionRestored] = useState(false);
  const [tab,           setTab]           = useState('pending'); // 'pending' | 'completed'
  const [unverifiedCount, setUnverifiedCount] = useState(0);
  const [validating,    setValidating]    = useState(false);

  // Exam session state
  const [selectedAssignment, setSelectedAssignment] = useState(null); // for instructions modal
  const [activeExam,    setActiveExam]    = useState(null);  // exam doc with questions
  const [currentIndex,  setCurrentIndex]  = useState(0);
  const [answers,       setAnswers]       = useState({});
  const [startTime,     setStartTime]     = useState(null);
  const [startingExam,  setStartingExam]  = useState(false);
  const [timeLimit,     setTimeLimit]     = useState(null);  // minutes
  const [secondsLeft,   setSecondsLeft]   = useState(null);  // countdown
  const autoSubmitRef = useRef(false);

  // Result state
  const [examResult,   setExamResult]    = useState(null);
  const [submitting,   setSubmitting]    = useState(false);
  const [expandedQ,    setExpandedQ]     = useState(null);
  const [downloading,  setDownloading]   = useState(false);

  /* ── Load assignments ── */
  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await axios.get('/api/admin-exams/candidate/company-exam-assignments');
      setAssignments(res.data || []);
    } catch (err) {
      const msg = err?.response?.data?.detail || 'Failed to load your exams. Check your connection and try again.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  /* ── Load unverified (role-matched) skill count for the Verify My Skills CTA ── */
  const loadUnverifiedCount = useCallback(async () => {
    try {
      const res = await axios.get('/api/dashboard/state');
      setUnverifiedCount(res.data?.unverified_skill_count || 0);
    } catch {
      // Non-critical — CTA just stays hidden if this fails
    }
  }, []);

  const handleValidateSkills = async () => {
    setValidating(true);
    try {
      const res = await axios.post('/api/admin-exams/candidate/validate-skills');
      toast.success(res.data.reused ? 'Resuming your validation exam…' : 'Validation exam ready — covering your unverified role-matched skills!');
      if (res.data.generation_warnings?.length) {
        toast.warning(`Some questions couldn't be generated: ${res.data.generation_warnings.join('; ')}`);
      }
      setTab('pending');
      loadAssignments();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to generate validation exam');
    } finally {
      setValidating(false);
    }
  };

  /* ── Restore active session from localStorage on mount ── */
  useEffect(() => {
    loadAssignments();
    loadUnverifiedCount();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.activeExam?.questions?.length) {
          setActiveExam(parsed.activeExam);
          setAnswers(parsed.answers || {});
          setStartTime(parsed.startTime || new Date().toISOString());
          setCurrentIndex(parsed.currentIndex || 0);
          setTimeLimit(parsed.timeLimit || parsed.activeExam.time_limit_minutes || null);
          setSessionRestored(true);
        }
      }
    } catch { localStorage.removeItem(STORAGE_KEY); }
  }, [loadAssignments, loadUnverifiedCount]);

  /* ── Persist active session to localStorage ── */
  useEffect(() => {
    if (!activeExam) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        activeExam, answers, startTime, currentIndex, timeLimit,
      }));
    } catch {}
  }, [activeExam, answers, startTime, currentIndex, timeLimit]);

  /* ── Countdown timer ── */
  useEffect(() => {
    if (!activeExam || !startTime || !timeLimit) { setSecondsLeft(null); return; }
    const tick = () => {
      const elapsed = (Date.now() - new Date(startTime).getTime()) / 1000;
      const remaining = Math.max(0, timeLimit * 60 - elapsed);
      setSecondsLeft(Math.ceil(remaining));
      if (remaining <= 0 && !autoSubmitRef.current) {
        autoSubmitRef.current = true;
        toast.error('Time is up! Auto-submitting your exam…');
        doAutoSubmit();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeExam, startTime, timeLimit]);

  /* ── Open instructions modal ── */
  const handleOpenInstructions = (assignment) => {
    setSelectedAssignment(assignment);
  };

  /* ── Start exam after instructions confirmed ── */
  const handleBeginExam = async () => {
    if (!selectedAssignment) return;
    setStartingExam(true);
    try {
      const res = await axios.post(`/api/admin-exams/candidate/company-exams/${selectedAssignment.exam_id}/start`);
      const exam = res.data;
      const st = exam.started_at || new Date().toISOString();
      setActiveExam(exam);
      setAnswers({});
      setStartTime(st);
      setCurrentIndex(0);
      setTimeLimit(exam.time_limit_minutes || null);
      setExamResult(null);
      setSelectedAssignment(null);
      autoSubmitRef.current = false;
      toast.success(`Exam started! You have ${exam.time_limit_minutes || '—'} minutes. Good luck.`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to start exam');
    } finally {
      setStartingExam(false);
    }
  };

  const handleSelectOption = (qId, option) => {
    setAnswers(prev => ({ ...prev, [qId]: option }));
  };

  const handleTextChange = (qId, text) => {
    setAnswers(prev => ({ ...prev, [qId]: text }));
  };

  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showAbandonConfirm, setShowAbandonConfirm] = useState(false);

  const doSubmitExam = async (autoSubmitted = false) => {
    setShowSubmitConfirm(false);
    if (!activeExam) return;
    setSubmitting(true);
    const toastId = toast.loading(autoSubmitted ? 'Time up — grading...' : 'Grading your exam…');
    const capturedTitle = activeExam.title || 'Assigned Exam';
    try {
      const examId = activeExam.id || activeExam._id;
      const res = await axios.post(
        `/api/admin-exams/candidate/company-exams/${examId}/submit`,
        { answers, hints_used: [], start_time: startTime, auto_submitted: autoSubmitted }
      );
      toast.success(autoSubmitted ? 'Time expired — exam auto-submitted and graded.' : 'Exam submitted and graded!', { id: toastId });
      setExamResult({ ...res.data, exam_title: capturedTitle });
      setActiveExam(null);
      setSecondsLeft(null);
      setTimeLimit(null);
      setExpandedQ(null);
      localStorage.removeItem(STORAGE_KEY);
      loadAssignments();
      loadUnverifiedCount();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Submission failed', { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  const doAutoSubmit = () => doSubmitExam(true);

  const handleSubmitExam = () => {
    if (!activeExam) return;
    const answered = Object.keys(answers).length;
    const total = activeExam.questions.length;
    if (answered < total) {
      setShowSubmitConfirm(true);
      return;
    }
    doSubmitExam();
  };

  const handleAbandon = () => {
    setShowAbandonConfirm(false);
    setActiveExam(null);
    setAnswers({});
    setExamResult(null);
    setSecondsLeft(null);
    setTimeLimit(null);
    autoSubmitRef.current = false;
    localStorage.removeItem(STORAGE_KEY);
  };

  /* ─────────────── RESULT / REPORT VIEW ─────────────── */
  if (examResult) {
    const sc = Math.round(examResult.score);
    const { results = {} } = examResult;
    const {
      performance_analytics    = {},
      learning_analytics       = { knowledge_area_analysis: {} },
      adaptive_recommendations = { focus_areas: [], study_suggestions: [] },
      detailed_results         = [],
    } = results;

    const questionsCorrect = performance_analytics.questions_correct  ?? detailed_results.filter(r => r.is_correct).length;
    const questionsTotal   = performance_analytics.questions_total    ?? detailed_results.length;
    const timeTaken        = performance_analytics.time_taken_minutes ?? 0;
    const accuracy         = questionsTotal > 0 ? Math.round((questionsCorrect / questionsTotal) * 100) : 0;

    // Build radar from real knowledge-area breakdown
    const kaMap = learning_analytics?.knowledge_area_analysis || {};
    const kaEntries = Object.entries(kaMap);
    let radarData;
    if (kaEntries.length >= 2) {
      radarData = kaEntries.slice(0, 6).map(([area, stats]) => ({
        subject: area.length > 18 ? area.slice(0, 16) + '…' : area,
        A: typeof stats.success_rate === 'number'
          ? Math.min(100, Math.max(0, stats.success_rate > 1 ? stats.success_rate : Math.round(stats.success_rate * 100)))
          : 0,
        fullMark: 100,
      }));
    } else {
      // Fallback: derive from detailed_results by question type or difficulty
      const byDifficulty = {};
      detailed_results.forEach(r => {
        const d = r.difficulty_level || r.question_type || 'General';
        const key = typeof d === 'string' ? d.charAt(0).toUpperCase() + d.slice(1).toLowerCase() : 'General';
        if (!byDifficulty[key]) byDifficulty[key] = { total: 0, correct: 0 };
        byDifficulty[key].total++;
        if (r.is_correct) byDifficulty[key].correct++;
      });
      const entries = Object.entries(byDifficulty);
      radarData = entries.length >= 2
        ? entries.map(([label, s]) => ({ subject: label, A: Math.round((s.correct / s.total) * 100), fullMark: 100 }))
        : [
            { subject: 'Accuracy', A: accuracy, fullMark: 100 },
            { subject: 'Completion', A: questionsTotal > 0 ? Math.round((Object.keys(results.answers || {}).length / questionsTotal) * 100) : 0, fullMark: 100 },
            { subject: 'Score', A: sc, fullMark: 100 },
          ];
    }

    // Derive insights from knowledge-area analysis + adaptive recommendations
    const strengths = [];
    const weaknesses = [];
    Object.entries(kaMap).forEach(([area, stats]) => {
      const raw = stats.success_rate || 0;
      const rate = Math.round(raw > 1 ? raw : raw * 100);
      if (rate >= 70) strengths.push(`Strong performance in ${area} — ${rate}% success rate`);
      else if (rate < 50) weaknesses.push(`Review needed for ${area} — ${rate}% success rate`);
    });
    if (!strengths.length && questionsCorrect > 0)
      strengths.push(`Correctly answered ${questionsCorrect} of ${questionsTotal} questions (${accuracy}% accuracy)`);
    if (!strengths.length && sc >= 70)
      strengths.push('Good overall performance — keep practising to maintain your score');
    if (!weaknesses.length && questionsTotal > questionsCorrect) {
      const missed = questionsTotal - questionsCorrect;
      weaknesses.push(`${missed} question${missed !== 1 ? 's' : ''} answered incorrectly — review the explanations below`);
    }
    const focusAreas = adaptive_recommendations?.focus_areas || [];
    const suggestions = adaptive_recommendations?.study_suggestions || [];
    const recommendations = suggestions.length
      ? suggestions
      : focusAreas.map(f => `Focus on improving: ${f}`);
    if (!recommendations.length)
      recommendations.push(sc >= 70
        ? 'Great work! Continue practising to maintain your high score.'
        : 'Review the questions you missed and revisit the underlying concepts.');

    const handleDownloadPDF = () => {
      setDownloading(true);
      try {
        const pdf     = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const margin  = 16, pageW = 210, usableW = pageW - margin * 2;
        const lineH   = 6, smallH = 5;
        let y         = margin;
        const checkY  = (needed = 20) => { if (y + needed > 282) { pdf.addPage(); y = margin; } };

        // Title
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.setTextColor(15, 23, 42);
        pdf.text('Exam Performance Report', margin, y); y += 9;
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(100, 116, 139);
        pdf.text(`Exam: ${examResult.exam_title || 'Assigned Exam'}`, margin, y); y += lineH;
        pdf.text(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, margin, y); y += lineH;
        pdf.setDrawColor(226, 232, 240); pdf.line(margin, y, pageW - margin, y); y += 8;

        // Score overview
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(15, 23, 42);
        pdf.text('Score Overview', margin, y); y += 7;
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(51, 65, 85);
        pdf.text(`Overall Score:    ${sc}%  —  ${scoreLabel(sc)}`, margin, y); y += lineH;
        pdf.text(`Correct Answers:  ${questionsCorrect} / ${questionsTotal}  (Accuracy: ${accuracy}%)`, margin, y); y += lineH;
        pdf.text(`Time Taken:       ${timeTaken} minute${timeTaken !== 1 ? 's' : ''}`, margin, y); y += lineH;
        pdf.text(`XP Earned:        +${examResult.xp_gained || 0}`, margin, y); y += 10;

        // Strengths
        if (strengths.length) {
          checkY(20); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(5, 150, 105);
          pdf.text('Strengths', margin, y); y += 6;
          pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(51, 65, 85);
          strengths.forEach(s => { const l = pdf.splitTextToSize(`• ${s}`, usableW); checkY(l.length * smallH + 2); pdf.text(l, margin, y); y += l.length * smallH + 1; });
          y += 4;
        }
        // Weaknesses
        if (weaknesses.length) {
          checkY(20); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(217, 119, 6);
          pdf.text('Areas to Improve', margin, y); y += 6;
          pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(51, 65, 85);
          weaknesses.forEach(w => { const l = pdf.splitTextToSize(`• ${w}`, usableW); checkY(l.length * smallH + 2); pdf.text(l, margin, y); y += l.length * smallH + 1; });
          y += 4;
        }
        // Recommendations
        if (recommendations.length) {
          checkY(20); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(99, 102, 241);
          pdf.text('Recommendations', margin, y); y += 6;
          pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(51, 65, 85);
          recommendations.forEach(r => { const l = pdf.splitTextToSize(`• ${r}`, usableW); checkY(l.length * smallH + 2); pdf.text(l, margin, y); y += l.length * smallH + 1; });
          y += 4;
        }
        // Q&A Breakdown
        if (detailed_results.length > 0) {
          checkY(20); pdf.setDrawColor(226, 232, 240); pdf.line(margin, y, pageW - margin, y); y += 8;
          pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(15, 23, 42);
          pdf.text('Question & Answer Breakdown', margin, y); y += 10;
          detailed_results.forEach((res, i) => {
            checkY(40);
            const correct = res.is_correct;
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10);
            pdf.setTextColor(...(correct ? [5, 150, 105] : [220, 38, 38]));
            pdf.text(`Q${i + 1} - ${correct ? '[Correct]' : '[Incorrect]'}`, margin, y); y += 6;
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(15, 23, 42);
            const qL = pdf.splitTextToSize(res.question_text || '(no question)', usableW);
            checkY(qL.length * smallH + 4); pdf.text(qL, margin, y); y += qL.length * smallH + 4;
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139);
            pdf.text('Your Answer:', margin, y); y += 5;
            pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
            const aL = pdf.splitTextToSize(res.user_answer || '(no answer)', usableW);
            checkY(aL.length * smallH + 4); pdf.text(aL, margin, y); y += aL.length * smallH + 2;
            if (!correct && res.correct_answer) {
              pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(5, 150, 105);
              pdf.text('Correct Answer:', margin, y); y += 5;
              pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
              const cL = pdf.splitTextToSize(res.correct_answer, usableW);
              checkY(cL.length * smallH + 4); pdf.text(cL, margin, y); y += cL.length * smallH + 2;
            }
            if (res.explanation) {
              pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139);
              pdf.text('Explanation:', margin, y); y += 5;
              pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
              const eL = pdf.splitTextToSize(res.explanation, usableW);
              checkY(eL.length * smallH + 4); pdf.text(eL, margin, y); y += eL.length * smallH + 2;
            }
            pdf.setDrawColor(241, 245, 249); pdf.line(margin, y, pageW - margin, y); y += 6;
          });
        }
        const candidateName = (user?.full_name || 'candidate').toLowerCase().replace(/\s+/g, '_');
        const examSlug      = (examResult.exam_title || 'exam').toLowerCase().replace(/\s+/g, '_');
        pdf.save(`${candidateName}_${examSlug}_report.pdf`);
      } catch (err) {
        console.error('PDF generation error:', err);
        alert('Failed to generate PDF. Please try again.');
      } finally {
        setDownloading(false);
      }
    };

    return (
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: '0 0 40px', animation: 'pf-fade-up 0.4s ease both' }}>

        {/* ── Header ── */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
              <Trophy size={22} style={{ color: 'var(--accent)' }} /> Exam Complete
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4, marginBottom: 0 }}>
              {examResult.exam_title || 'Assessment'} — your comprehensive performance report.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={handleDownloadPDF} disabled={downloading}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)', transition: 'all 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
              onMouseLeave={e => e.currentTarget.style.background = 'var(--bg-surface)'}
            >
              <Download size={14} />{downloading ? 'Generating…' : 'Download Report'}
            </button>
            <button onClick={() => setExamResult(null)}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 9, background: 'var(--text-primary)', color: '#fff', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
              <ArrowRight size={14} />My Exams
            </button>
          </div>
        </div>

        {/* ── Score hero + radar ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 20, marginBottom: 20 }}>
          {/* Left: circle + stat chips */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
              <ScoreCircle score={sc} />
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Overall Score</p>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 99, color: scoreColor(sc), background: scoreBg(sc) }}>
                {scoreLabel(sc)}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[
                { icon: CheckCircle2, label: 'Correct',  value: `${questionsCorrect}/${questionsTotal}`, color: 'var(--green)' },
                { icon: Clock,        label: 'Time',     value: `${timeTaken}m`,                        color: 'var(--accent)' },
                { icon: Trophy,       label: 'XP Earned',value: `+${examResult.xp_gained || 0}`,        color: 'var(--accent)' },
                { icon: TrendingUp,   label: 'Accuracy', value: `${accuracy}%`,                         color: 'var(--purple)' },
              ].map(({ icon: Icon, label, value, color }) => (
                <div key={label} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px', textAlign: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                  <Icon size={15} style={{ color, marginBottom: 5 }} />
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{value}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: radar */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '24px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, marginBottom: 16, color: 'var(--text-primary)' }}>Performance Radar</h3>
            <div style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar name="Score" dataKey="A" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.25} />
                  <Tooltip contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* ── 3 info cards ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 20 }}>
          <InfoCard icon={CheckCircle} title="Strengths"        items={strengths}       borderColor="var(--green)" bgColor="var(--green-light)" />
          <InfoCard icon={AlertCircle} title="Areas to Improve" items={weaknesses}      borderColor="var(--amber)" bgColor="var(--amber-light)" />
          <InfoCard icon={Lightbulb}   title="Recommendations"  items={recommendations} borderColor="var(--purple)" bgColor="var(--purple-light)" />
        </div>

        {/* ── Q&A Breakdown ── */}
        {detailed_results.length > 0 && (
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--bg-surface-2)', background: 'var(--bg-surface-2)' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Question & Answer Breakdown</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, marginBottom: 0 }}>Review each question, your answer, correct answer, and AI explanation.</p>
            </div>
            {detailed_results.map((res, idx) => {
              const isOpen = expandedQ === idx;
              return (
                <div key={idx} style={{ borderBottom: '1px solid var(--bg-surface-2)' }}>
                  <div
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', cursor: 'pointer', transition: 'background 0.18s' }}
                    onClick={() => setExpandedQ(isOpen ? null : idx)}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 8, background: res.is_correct ? 'var(--green-light)' : 'var(--red-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {res.is_correct
                          ? <CheckCircle2 size={15} style={{ color: 'var(--green)' }} />
                          : <X size={15} style={{ color: 'var(--red)' }} />}
                      </div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>{res.question_text}</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: res.is_correct ? 'var(--green)' : 'var(--red)', background: res.is_correct ? 'var(--green-light)' : 'var(--red-light)', padding: '3px 10px', borderRadius: 99 }}>
                        {res.is_correct ? 'Correct' : 'Incorrect'}
                      </span>
                      {isOpen ? <ChevronUp size={16} style={{ color: 'var(--text-muted)' }} /> : <ChevronDown size={16} style={{ color: 'var(--text-muted)' }} />}
                    </div>
                  </div>
                  {isOpen && (
                    <div style={{ padding: '0 24px 20px' }}>
                      {/* Code questions — show side-by-side code editors */}
                      {(res.question_type === 'code_debug' || res.question_type === 'coding') ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            {/* User's fix */}
                            <div style={{ borderRadius: 10, overflow: 'hidden', border: `1.5px solid ${res.is_correct ? 'var(--green)' : 'var(--red)'}` }}>
                              <div style={{ padding: '6px 12px', background: res.is_correct ? 'var(--green)' : 'var(--red)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Code2 size={12} style={{ color: '#fff' }} />
                                <span style={{ fontSize: 10, fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                  {res.question_type === 'coding' ? 'Your Solution' : 'Your Fix'}
                                </span>
                              </div>
                              <Editor
                                height="200px"
                                language={getMonacoLanguage(res.language || res.technology || '')}
                                theme="vs-dark"
                                value={res.user_answer || '// No answer provided'}
                                options={{ readOnly: true, minimap: { enabled: false }, fontSize: 12, lineHeight: 20, scrollBeyondLastLine: false, padding: { top: 8, bottom: 8 }, lineNumbers: 'on', renderLineHighlight: 'none' }}
                              />
                            </div>
                            {/* Correct code */}
                            <div style={{ borderRadius: 10, overflow: 'hidden', border: '1.5px solid var(--green)' }}>
                              <div style={{ padding: '6px 12px', background: 'var(--green)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <CheckCircle2 size={12} style={{ color: '#fff' }} />
                                <span style={{ fontSize: 10, fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                  {res.question_type === 'coding' ? 'Reference Solution' : 'Correct Code'}
                                </span>
                              </div>
                              <Editor
                                height="200px"
                                language={getMonacoLanguage(res.language || res.technology || '')}
                                theme="vs-dark"
                                value={res.correct_answer || ''}
                                options={{ readOnly: true, minimap: { enabled: false }, fontSize: 12, lineHeight: 20, scrollBeyondLastLine: false, padding: { top: 8, bottom: 8 }, lineNumbers: 'on', renderLineHighlight: 'none' }}
                              />
                            </div>
                          </div>
                          {/* Explanation */}
                          <div style={{ padding: '12px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                            <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Lightbulb size={11} style={{ color: 'var(--purple)' }} /> AI Explanation
                            </p>
                            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, fontStyle: 'italic', margin: 0 }}>{res.explanation || 'No explanation available.'}</p>
                          </div>
                        </div>
                      ) : (
                        /* MCQ / SAQ — standard answer comparison */
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ padding: '12px 14px', background: res.is_correct ? 'var(--green-light)' : 'var(--red-light)', borderRadius: 10, border: `1px solid ${res.is_correct ? 'var(--green)' : 'var(--red)'}` }}>
                              <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: res.is_correct ? 'var(--green)' : 'var(--red)', margin: '0 0 4px' }}>Your Answer</p>
                              <p style={{ fontSize: 13, fontWeight: 600, color: res.is_correct ? 'var(--green)' : 'var(--red)', margin: 0 }}>{res.user_answer || 'No answer provided'}</p>
                            </div>
                            <div style={{ padding: '12px 14px', borderLeft: '3px solid #059669', background: 'var(--green-light)', borderRadius: '0 10px 10px 0' }}>
                              <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--green)', margin: '0 0 4px' }}>Correct Answer</p>
                              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)', margin: 0 }}>{res.correct_answer}</p>
                            </div>
                          </div>
                          <div style={{ padding: '12px 14px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                            <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Lightbulb size={11} style={{ color: 'var(--purple)' }} /> AI Explanation
                            </p>
                            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, fontStyle: 'italic', margin: 0 }}>{res.explanation || 'No explanation available.'}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  /* ─────────────── ACTIVE EXAM SESSION ─────────────── */
  if (activeExam) {
    const questions = activeExam.questions || [];
    const total = questions.length;
    const question = questions[currentIndex];
    if (!question) {
      return (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <AlertCircle size={32} style={{ color: 'var(--red)', marginBottom: 12 }} />
          <p style={{ color: 'var(--text-secondary)' }}>Exam data unavailable.</p>
          <button onClick={() => setShowAbandonConfirm(true)} style={{ marginTop: 12, padding: '8px 18px', borderRadius: 9, background: 'var(--red)', color: '#fff', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Exit</button>
        </div>
      );
    }

    const isMcq = question.question_type === 'multiple_choice';
    const isCodeDebug = question.question_type === 'code_debug';
    const isCoding = question.question_type === 'coding';
    const isCodeQuestion = isCodeDebug || isCoding;
    const selected = answers[question.question_id] || '';
    const answeredCount = Object.keys(answers).length;
    const progress = Math.round((answeredCount / total) * 100);
    const monacoLang = isCodeQuestion ? getMonacoLanguage(question.language || question.technology || '') : null;

    return (
      <div style={{ maxWidth: 860, margin: '0 auto', animation: 'pf-fade-up 0.3s ease both' }}>
        <style>{`@keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} } @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.6} }`}</style>

        {/* Session recovery banner */}
        {sessionRestored && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', background: 'var(--accent-light)', border: '1px solid #FDE68A', borderRadius: 10, marginBottom: 14, fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
            <Info size={15} style={{ flexShrink: 0, color: 'var(--accent)' }} />
            <span>Your previous session was restored. Continue where you left off or <button onClick={() => setShowAbandonConfirm(true)} style={{ background: 'none', border: 'none', color: 'var(--red)', fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: 13, fontFamily: 'var(--font-body)' }}>exit the exam</button>.</span>
          </div>
        )}

        {/* Session header */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid rgba(0,0,0,0.07)', borderRadius: 14, padding: '16px 24px', marginBottom: 18, boxShadow: '0 1px 6px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>{activeExam.title}</p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, margin: '2px 0 0' }}>{answeredCount} of {total} answered · {progress}% complete</p>
          </div>
          {/* Progress bar */}
          <div style={{ flex: 1, height: 8, background: 'var(--bg-surface-2)', borderRadius: 99, overflow: 'hidden', maxWidth: 140 }}>
            <div style={{ height: '100%', width: `${progress}%`, background: 'linear-gradient(90deg, #3B82F6, #6366F1)', borderRadius: 99, transition: 'width 0.3s ease' }} />
          </div>
          {/* Timer */}
          {secondsLeft != null && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 10,
              background: secondsLeft <= 60 ? 'rgba(239,68,68,0.08)' : secondsLeft <= 300 ? 'rgba(245,158,11,0.08)' : 'rgba(0,0,0,0.03)',
              border: `1px solid ${secondsLeft <= 60 ? 'rgba(239,68,68,0.25)' : secondsLeft <= 300 ? 'rgba(245,158,11,0.25)' : 'transparent'}`,
              transition: 'all 0.3s ease',
              animation: secondsLeft <= 60 ? 'pulse 1s ease-in-out infinite' : 'none',
            }}>
              <Clock size={14} style={{ color: secondsLeft <= 60 ? '#EF4444' : secondsLeft <= 300 ? '#F59E0B' : 'var(--text-secondary)' }} />
              <span style={{
                fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums', letterSpacing: '0.04em',
                fontFamily: 'var(--font-display)',
                color: secondsLeft <= 60 ? '#EF4444' : secondsLeft <= 300 ? '#F59E0B' : 'var(--text-primary)',
              }}>
                {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:{String(secondsLeft % 60).padStart(2, '0')}
              </span>
            </div>
          )}
          <button onClick={() => setShowAbandonConfirm(true)} disabled={submitting} title="Exit exam" style={{ background: 'none', border: '1px solid #FEE2E2', borderRadius: 8, color: submitting ? 'var(--text-muted)' : 'var(--red)', cursor: submitting ? 'not-allowed' : 'pointer', padding: '8px 14px', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-body)', transition: 'all 0.18s ease' }}
            onMouseEnter={e => { if (!submitting) e.currentTarget.style.background = 'var(--red-light)'; }}
            onMouseLeave={e => e.currentTarget.style.background = 'none'}>
            <X size={13} />{submitting ? 'Submitting…' : 'Exit Exam'}
          </button>
        </div>

        {/* Question card */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid rgba(0,0,0,0.07)', borderRadius: 18, padding: '36px 36px 28px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', minHeight: 420 }}>
          {/* Q number + type */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              Question {currentIndex + 1} / {total}
            </span>
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 99, textTransform: 'uppercase', letterSpacing: '0.06em',
              color: isCodeDebug ? '#E11D48' : isCoding ? '#059669' : isMcq ? 'var(--accent)' : 'var(--purple)',
              background: isCodeDebug ? 'rgba(225,29,72,0.08)' : isCoding ? 'rgba(5,150,105,0.08)' : isMcq ? 'var(--accent-light)' : 'var(--purple-light)',
              display: 'flex', alignItems: 'center', gap: 5,
            }}>
              {isCodeDebug && <Bug size={12} />}
              {isCoding && <Code2 size={12} />}
              {isCodeDebug ? 'Code Debug' : isCoding ? 'Coding' : isMcq ? 'Multiple Choice' : 'Short Answer'}
            </span>
          </div>

          <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.6, marginBottom: 28 }}>
            {question.question_text}
          </h3>

          {/* Options / Answer area */}
          {isCoding ? (
            <div>
              {/* Test cases */}
              {question.test_cases && (
                <div style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 14px', marginBottom: 14,
                  background: 'rgba(5,150,105,0.05)', border: '1px solid rgba(5,150,105,0.15)', borderRadius: 10,
                }}>
                  <Target size={14} style={{ color: '#059669', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <p style={{ fontSize: 11, fontWeight: 700, color: '#059669', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Test Cases</p>
                    <pre style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6, whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>{question.test_cases}</pre>
                  </div>
                </div>
              )}

              {/* Technology badge */}
              {question.technology && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <Code2 size={13} style={{ color: '#059669' }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#059669', background: 'rgba(5,150,105,0.08)', padding: '3px 10px', borderRadius: 99 }}>
                    {question.technology}
                  </span>
                </div>
              )}

              {/* Monaco Editor */}
              <div style={{
                border: '1.5px solid rgba(5,150,105,0.2)', borderRadius: 12, overflow: 'hidden',
                boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '8px 14px', background: '#1E1E1E', borderBottom: '1px solid #333',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#FF5F57' }} />
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#FFBD2E' }} />
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#28CA41' }} />
                    </div>
                    <span style={{ fontSize: 11, color: '#888', marginLeft: 8, fontFamily: 'monospace' }}>
                      {question.technology || 'Code'} — Write your solution
                    </span>
                  </div>
                  {selected && selected !== (question.starter_code || '') && (
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#28CA41', background: 'rgba(40,202,65,0.1)', padding: '2px 8px', borderRadius: 99 }}>
                      In progress
                    </span>
                  )}
                </div>

                <Editor
                  height="380px"
                  language={monacoLang}
                  theme="vs-dark"
                  value={selected || question.starter_code || `// Write your ${question.technology || ''} solution here\n`}
                  onChange={(val) => handleTextChange(question.question_id, val || '')}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineHeight: 22,
                    scrollBeyondLastLine: false,
                    wordWrap: 'on',
                    automaticLayout: true,
                    renderLineHighlight: 'all',
                    padding: { top: 12, bottom: 12 },
                    glyphMargin: false,
                    folding: true,
                    lineNumbers: 'on',
                    scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
                  }}
                />
              </div>

              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Info size={11} /> Write your complete solution in the editor. Refer to the test cases above.
              </p>
            </div>
          ) : isCodeDebug ? (
            <div>
              {/* Bug hint banner */}
              {question.bug_description && (
                <div style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 14px', marginBottom: 14,
                  background: 'rgba(225,29,72,0.05)', border: '1px solid rgba(225,29,72,0.15)', borderRadius: 10,
                }}>
                  <Bug size={14} style={{ color: '#E11D48', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <p style={{ fontSize: 11, fontWeight: 700, color: '#E11D48', margin: '0 0 2px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Bug Hint</p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>{question.hint || 'Look carefully at the code logic.'}</p>
                  </div>
                </div>
              )}

              {/* Technology badge */}
              {question.technology && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <Code2 size={13} style={{ color: '#6366F1' }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#6366F1', background: 'rgba(99,102,241,0.08)', padding: '3px 10px', borderRadius: 99 }}>
                    {question.technology}
                  </span>
                  {question.bug_line && (
                    <span style={{ fontSize: 11, color: '#E11D48', fontWeight: 600 }}>
                      Error near line {question.bug_line}
                    </span>
                  )}
                </div>
              )}

              {/* Monaco Editor */}
              <div style={{
                border: '1.5px solid rgba(99,102,241,0.15)', borderRadius: 12, overflow: 'hidden',
                boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
              }}>
                {/* Editor toolbar */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '8px 14px', background: '#1E1E1E', borderBottom: '1px solid #333',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#FF5F57' }} />
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#FFBD2E' }} />
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#28CA41' }} />
                    </div>
                    <span style={{ fontSize: 11, color: '#888', marginLeft: 8, fontFamily: 'monospace' }}>
                      {question.technology || 'Code'} — Fix the bug
                    </span>
                  </div>
                  {selected && selected !== question.buggy_code && (
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#28CA41', background: 'rgba(40,202,65,0.1)', padding: '2px 8px', borderRadius: 99 }}>
                      Modified
                    </span>
                  )}
                </div>

                <Editor
                  height="380px"
                  language={monacoLang}
                  theme="vs-dark"
                  value={selected || question.buggy_code}
                  onChange={(val) => handleTextChange(question.question_id, val || '')}
                  onMount={(editor, monaco) => {
                    if (question.bug_line) {
                      const model = editor.getModel();
                      if (model) {
                        monaco.editor.setModelMarkers(model, 'bug', [{
                          startLineNumber: question.bug_line,
                          startColumn: 1,
                          endLineNumber: question.bug_line,
                          endColumn: model.getLineMaxColumn(question.bug_line),
                          message: 'Bug detected on this line — fix it!',
                          severity: monaco.MarkerSeverity.Error,
                        }]);
                      }
                      editor.revealLineInCenter(question.bug_line);
                    }
                  }}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineHeight: 22,
                    scrollBeyondLastLine: false,
                    wordWrap: 'on',
                    automaticLayout: true,
                    renderLineHighlight: 'all',
                    padding: { top: 12, bottom: 12 },
                    glyphMargin: true,
                    folding: true,
                    lineNumbers: 'on',
                    scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
                  }}
                />
              </div>

              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Info size={11} /> Edit the code directly to fix the bug. The error line is highlighted in the editor.
              </p>
            </div>
          ) : isMcq ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(question.options || []).map((opt, i) => {
                const isSelected = selected === opt;
                const letter = String.fromCharCode(65 + i);
                return (
                  <button key={i} onClick={() => handleSelectOption(question.question_id, opt)} style={{
                    width: '100%', textAlign: 'left', padding: '16px 18px', borderRadius: 12,
                    border: isSelected ? '2px solid #3B82F6' : '1.5px solid var(--border)',
                    background: isSelected ? 'var(--accent-light)' : 'var(--bg-base)',
                    cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: isSelected ? 600 : 400,
                    color: isSelected ? 'var(--accent-dark)' : 'var(--text-secondary)',
                    display: 'flex', alignItems: 'center', gap: 14,
                    transition: 'all 0.15s ease', boxSizing: 'border-box',
                  }}
                    onMouseEnter={e => { if (!isSelected) { e.currentTarget.style.borderColor = 'var(--accent-mid)'; e.currentTarget.style.background = 'var(--accent-light)'; } }}
                    onMouseLeave={e => { if (!isSelected) { e.currentTarget.style.borderColor = 'var(--border-md)'; e.currentTarget.style.background = 'var(--bg-base)'; } }}
                  >
                    <span style={{ width: 28, height: 28, borderRadius: '50%', background: isSelected ? 'var(--accent)' : 'var(--border-md)', color: isSelected ? '#fff' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{letter}</span>
                    <span style={{ flex: 1 }}>{opt}</span>
                    {isSelected && <Check size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                  </button>
                );
              })}
            </div>
          ) : (
            <textarea
              value={selected}
              onChange={e => handleTextChange(question.question_id, e.target.value)}
              placeholder="Type your answer here…"
              rows={6}
              style={{
                width: '100%', padding: '16px 18px', borderRadius: 12,
                border: '1.5px solid var(--border)', background: 'var(--bg-base)',
                fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text-primary)',
                resize: 'vertical', outline: 'none', transition: 'border-color 0.2s ease',
                boxSizing: 'border-box', lineHeight: 1.6,
              }}
              onFocus={e => e.target.style.borderColor = 'var(--accent)'}
              onBlur={e => e.target.style.borderColor = 'var(--border-md)'}
            />
          )}

          {/* Navigation */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 32, paddingTop: 22, borderTop: '1px solid var(--bg-surface-2)' }}>
            <button
              onClick={() => setCurrentIndex(i => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontSize: 14, fontWeight: 600, cursor: currentIndex === 0 ? 'not-allowed' : 'pointer', opacity: currentIndex === 0 ? 0.4 : 1, fontFamily: 'var(--font-body)', transition: 'all 0.15s ease' }}
            >
              <ChevronLeft size={15} />Previous
            </button>

            {/* Dot navigator */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 320 }}>
              {questions.map((q, i) => (
                <div key={i} onClick={() => setCurrentIndex(i)} title={`Question ${i + 1}${answers[q.question_id] ? ' (answered)' : ''}`} style={{
                  width: 10, height: 10, borderRadius: '50%', cursor: 'pointer',
                  background: i === currentIndex ? 'var(--accent)' : answers[q.question_id] ? 'var(--green)' : 'var(--border-md)',
                  transition: 'all 0.15s ease',
                  transform: i === currentIndex ? 'scale(1.4)' : 'scale(1)',
                }} />
              ))}
            </div>

            {currentIndex === total - 1 ? (
              <button
                onClick={handleSubmitExam}
                disabled={submitting}
                style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', borderRadius: 10, background: submitting ? 'var(--text-muted)' : 'var(--green)', color: '#fff', border: 'none', fontSize: 14, fontWeight: 700, cursor: submitting ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)', transition: 'background 0.15s ease' }}
              >
                {submitting ? <><Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} />Grading…</> : <><CheckCircle2 size={15} />Submit Exam</>}
              </button>
            ) : (
              <button
                onClick={() => setCurrentIndex(i => Math.min(total - 1, i + 1))}
                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', borderRadius: 10, background: 'var(--text-primary)', color: '#fff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }}
              >
                Next<ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ─────────────── LANDING VIEW ─────────────── */
  const pending   = assignments.filter(a => a.status === 'pending');
  const completed = assignments.filter(a => a.status === 'completed');
  const current   = tab === 'pending' ? pending : completed;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', animation: 'pf-fade-up 0.3s ease both' }}>
      <style>{`@keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }`}</style>

      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4, letterSpacing: '-0.02em' }}>
          My Assigned Exams
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          Exams assigned by your manager. Complete them to track your progress.
        </p>
      </div>

      {/* Verify My Skills — fixed, always-visible CTA for self-service skill validation */}
      {unverifiedCount > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 14,
          background: 'var(--accent-light)', border: '1px solid var(--accent)',
          borderRadius: 14, padding: '16px 20px', marginBottom: 24,
        }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--bg-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <ShieldCheck size={18} style={{ color: 'var(--accent)' }} />
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
              You have {unverifiedCount} unverified skill{unverifiedCount > 1 ? 's' : ''} matched to your role
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '2px 0 0' }}>
              Take one combined exam to verify them — verified skills carry more weight in staffing and matching.
            </p>
          </div>
          <button
            onClick={handleValidateSkills}
            disabled={validating}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0,
              padding: '9px 18px', borderRadius: 9,
              background: validating ? 'var(--text-muted)' : 'var(--text-primary)', color: '#fff', border: 'none',
              fontSize: 13, fontWeight: 600, cursor: validating ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-body)',
            }}
          >
            {validating ? <><Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} />Generating…</> : <><ShieldCheck size={14} />Verify My Skills</>}
          </button>
        </div>
      )}

      {/* Stats row */}
      {!loading && assignments.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
          {[
            { label: 'Total Assigned', value: assignments.length, color: 'var(--accent)', bg: 'var(--accent-light)', icon: ClipboardList },
            { label: 'Pending', value: pending.length, color: 'var(--accent)', bg: 'var(--accent-light)', icon: Clock },
            { label: 'Completed', value: completed.length, color: 'var(--green)', bg: 'var(--green-light)', icon: CheckCircle2 },
          ].map(({ label, value, color, bg, icon: Icon }) => (
            <div key={label} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 9, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={16} style={{ color }} />
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)' }}>{value}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>{label}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab switcher */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: 'var(--bg-surface-2)', padding: 4, borderRadius: 10, width: 'fit-content' }}>
        {[['pending', `Pending (${pending.length})`], ['completed', `Completed (${completed.length})`]].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} style={{
            padding: '7px 16px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: tab === key ? 700 : 500, fontFamily: 'var(--font-body)',
            background: tab === key ? 'var(--bg-surface)' : 'transparent',
            color: tab === key ? 'var(--text-primary)' : 'var(--text-muted)',
            boxShadow: tab === key ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            transition: 'all 0.18s ease',
          }}>
            {label}
          </button>
        ))}
      </div>

      {/* Retry error banner */}
      {loadError && !loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', background: 'var(--red-light)', border: '1px solid #FECACA', borderRadius: 12, marginBottom: 16 }}>
          <AlertCircle size={18} style={{ color: 'var(--red)', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--red)', margin: 0 }}>Failed to load exams</p>
            <p style={{ fontSize: 12, color: 'var(--red)', margin: '2px 0 0' }}>{loadError}</p>
          </div>
          <button
            onClick={loadAssignments}
            style={{ padding: '7px 14px', borderRadius: 8, background: 'var(--red)', color: '#fff', border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body)', whiteSpace: 'nowrap' }}
          >
            Try Again
          </button>
        </div>
      )}

      {/* Loading */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Skeleton h={18} w="60%" r={8} />
              <Skeleton h={12} w="30%" r={6} />
              <Skeleton h={12} w="80%" r={6} />
            </div>
          ))}
        </div>
      ) : current.length === 0 ? (
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '60px 40px', textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--bg-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            {tab === 'pending' ? <Target size={24} style={{ color: 'var(--text-muted)' }} /> : <Trophy size={24} style={{ color: 'var(--text-muted)' }} />}
          </div>
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
            {tab === 'pending' ? 'No pending exams' : 'No completed exams yet'}
          </p>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {tab === 'pending' ? 'All done! Check back when your manager assigns new exams.' : 'Complete your pending exams to see results here.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {current.map(a => (
            <ExamCard key={a.id || a.exam_id} assignment={a} onStart={handleOpenInstructions} />
          ))}
        </div>
      )}

      {/* Instructions modal */}
      {selectedAssignment && (
        <InstructionsModal
          assignment={selectedAssignment}
          onConfirm={handleBeginExam}
          onClose={() => setSelectedAssignment(null)}
          loading={startingExam}
        />
      )}

      <ConfirmModal
        open={showSubmitConfirm}
        title="Submit Incomplete Exam?"
        message={`You answered ${Object.keys(answers).length} of ${activeExam?.questions?.length || 0} questions. Unanswered questions will be marked wrong.`}
        variant="warning"
        confirmLabel="Submit Anyway"
        onClose={() => setShowSubmitConfirm(false)}
        onConfirm={doSubmitExam}
      />
      <ConfirmModal
        open={showAbandonConfirm}
        title="Exit Exam?"
        message="Your progress will be lost and you'll need to start over."
        variant="exit"
        confirmLabel="Exit Exam"
        onClose={() => setShowAbandonConfirm(false)}
        onConfirm={handleAbandon}
      />
    </div>
  );
}
