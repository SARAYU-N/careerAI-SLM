import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import ConfirmModal from '../../components/shared/ConfirmModal';
import {
  Mic, MicOff, Send, Clock, Loader2, X,
  RefreshCw, Volume2, VolumeX, ChevronRight,
  Target, Brain, TrendingUp, AlertTriangle,
  CheckCircle, BarChart2, Zap, MessageSquare,
} from 'lucide-react';
import { useInterview } from '../../context/InterviewContext';
import { interviewApi } from '../../services/interviewApi';

/* ── Timer ── */
function useTimer() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
}

/* ── Waveform animation (replaces cartoon avatar) ── */
function Waveform({ active, color = 'var(--accent)' }) {
  const bars = 20;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 3, height: 40 }}>
      {Array.from({ length: bars }).map((_, i) => {
        const base = 4 + Math.sin((i / bars) * Math.PI) * 8;
        const delay = `${(i / bars) * 0.6}s`;
        return (
          <div key={i} style={{
            width: 3,
            height: active ? `${base + 4}px` : '4px',
            borderRadius: 99,
            background: active ? color : 'var(--bg-surface-3)',
            animation: active ? `wave 0.9s ease-in-out ${delay} infinite alternate` : 'none',
            transition: 'height 0.3s ease, background 0.3s ease',
          }} />
        );
      })}
      <style>{`
        @keyframes wave {
          from { transform: scaleY(0.4); }
          to   { transform: scaleY(1.6); }
        }
      `}</style>
    </div>
  );
}

/* ── Score pill ── */
function ScorePill({ label, value, max = 100, color }) {
  const pct = Math.round(Math.min(100, (value / max) * 100));
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>{label}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color }}>{pct}%</span>
      </div>
      <div style={{ height: 4, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 99, transition: 'width 0.6s ease' }} />
      </div>
    </div>
  );
}

/* ── Inline transcript bubble ── */
function Bubble({ msg }) {
  const isAI = msg.type === 'ai';
  return (
    <div style={{
      display: 'flex',
      justifyContent: isAI ? 'flex-start' : 'flex-end',
      marginBottom: 12,
      animation: 'fadeUp 0.3s ease both',
    }}>
      <div style={{
        maxWidth: '80%',
        padding: '10px 14px',
        borderRadius: isAI ? '4px 14px 14px 14px' : '14px 4px 14px 14px',
        background: isAI ? 'var(--accent-light)' : 'var(--bg-surface-2)',
        border: `1px solid ${isAI ? 'var(--border-md)' : 'var(--border)'}`,
        fontSize: 13,
        color: isAI ? 'var(--text-primary)' : 'var(--text-secondary)',
        lineHeight: 1.6,
      }}>
        {msg.content}
      </div>
    </div>
  );
}

/* ── Typing indicator ── */
function TypingDots() {
  return (
    <div style={{ display: 'flex', gap: 5, padding: '8px 0', alignItems: 'center' }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: 6, height: 6, borderRadius: '50%',
          background: 'var(--accent)',
          animation: `dotPulse 0.7s ease-in-out ${i * 0.12}s infinite`,
          display: 'inline-block',
        }} />
      ))}
      <style>{`@keyframes dotPulse{0%,100%{opacity:.3;transform:scale(.8)}50%{opacity:1;transform:scale(1)}}`}</style>
    </div>
  );
}

const PANEL = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
};

/* ═══════════════════════════════════════════════════════════════ */
export default function InterviewSession() {
  const navigate = useNavigate();
  const { session, setSessionData, setErrorMessage, clearSession, error, storedSessionId } = useInterview();

  const [answer,       setAnswer]       = useState('');
  const [listening,    setListening]    = useState(false);
  const [loading,      setLoading]      = useState(false);
  const [recovering,   setRecovering]   = useState(false);
  const [history,      setHistory]      = useState([]);
  const [soundOn,      setSoundOn]      = useState(false);
  const [isSpeaking,   setIsSpeaking]   = useState(false);
  const [interimText,  setInterimText]  = useState('');
  // Per-answer score tracking from transcript evaluations
  const [lastEval,     setLastEval]     = useState(null);
  // Context data fetched once on mount (resume score, missing skills)
  const [ctxData,      setCtxData]      = useState({ resumeScore: null, missingSkills: [] });

  const recognitionRef = useRef(null);
  const histRef        = useRef(null);
  const msgRef         = useRef(0);
  const retryRef       = useRef(0);
  const timer          = useTimer();

  /* ── Fetch context (resume score + missing skills) once ── */
  useEffect(() => {
    const fetchCtx = async () => {
      try {
        const [scoresRes, dashRes] = await Promise.allSettled([
          fetch('/api/candidate/resume-scores', { headers: getAuthHeader() }),
          fetch('/api/candidate/dashboard',     { headers: getAuthHeader() }),
        ]);
        const scoreData = scoresRes.status === 'fulfilled' && scoresRes.value.ok
          ? await scoresRes.value.json() : null;
        const dashData  = dashRes.status === 'fulfilled' && dashRes.value.ok
          ? await dashRes.value.json() : null;

        setCtxData({
          resumeScore: scoreData?.resume_scores?.slice(-1)[0]?.score ?? null,
          missingSkills: dashData?.skill_gaps?.map(g => g.skill) ?? [],
        });
      } catch { /* non-critical — panels show — where data is unavailable */ }
    };
    fetchCtx();
  }, []);

  /* ── Refresh recovery ── */
  useEffect(() => {
    if (session || !storedSessionId) return;
    let cancelled = false;
    const recover = async () => {
      setRecovering(true);
      try {
        const res = await fetch(`/api/interview/sessions/${storedSessionId}/mongodb`);
        if (!res.ok || cancelled) { clearSession(); return; }
        const data = await res.json();
        const rebuilt = [];
        for (const item of (data.transcript || [])) {
          rebuilt.push({ type: 'ai',   content: item.question });
          rebuilt.push({ type: 'user', content: item.answer });
        }
        if (data.current_question && !data.is_finished) {
          rebuilt.push({ type: 'ai', content: data.current_question });
        }
        if (!cancelled) {
          setHistory(rebuilt);
          msgRef.current = rebuilt.filter(m => m.type === 'ai').length;
          setSessionData(data);
          // Restore last evaluation
          const transcript = data.transcript || [];
          if (transcript.length > 0) {
            setLastEval(transcript[transcript.length - 1].evaluation || null);
          }
        }
      } catch { if (!cancelled) clearSession(); }
      finally { if (!cancelled) setRecovering(false); }
    };
    recover();
    return () => { cancelled = true; };
  }, []);

  /* ── Init first question ── */
  useEffect(() => {
    if (session?.current_question && msgRef.current === 0) {
      setHistory([{ type: 'ai', content: session.current_question }]);
      msgRef.current = 1;
      if (session.mode === 'voice' && soundOn) speak(session.current_question);
    }
  }, [session?.current_question, session?.mode]);

  /* ── Voice recognition with pause handling ── */
  useEffect(() => {
    if (session?.mode !== 'voice') return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setErrorMessage('Voice mode is not supported in this browser. Please use Chrome or Edge, or switch to Text Mode.');
      return;
    }

    const rec = new SR();
    rec.continuous    = true;
    rec.interimResults = true;
    rec.lang          = 'en-US';
    rec.maxAlternatives = 1;

    let finalBuffer = '';
    let silenceTimer = null;

    rec.onstart = () => { setListening(true); retryRef.current = 0; };
    rec.onend   = () => {
      setListening(false);
      setInterimText('');
      // Auto-restart if we didn't intentionally stop and retry limit not hit
      if (retryRef.current < 3) {
        retryRef.current += 1;
        try { rec.start(); } catch {}
      } else if (retryRef.current < 99) {
        // Retries exhausted and not an intentional stop — tell the user
        setErrorMessage('Voice input stopped. Click the mic button to resume, or type your answer below.');
      }
    };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'permission-denied') {
        setListening(false);
        retryRef.current = 99; // prevent auto-restart
        setErrorMessage('Microphone access was denied. Please allow microphone access in your browser settings and refresh the page, or switch to Text Mode.');
        return;
      }
      if (e.error === 'audio-capture') {
        setListening(false);
        retryRef.current = 99;
        setErrorMessage('No microphone detected. Please connect a microphone or switch to Text Mode.');
        return;
      }
      if (e.error !== 'no-speech') setListening(false);
    };
    rec.onresult = e => {
      let interim = '';
      let newFinal = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) { newFinal += t + ' '; }
        else                       { interim  += t; }
      }
      if (newFinal) {
        finalBuffer += newFinal;
        setAnswer(p => p + newFinal);
        setInterimText('');
        // Reset silence timer on new final result
        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => setInterimText(''), 2000);
      } else {
        setInterimText(interim);
      }
    };

    recognitionRef.current = rec;
    return () => { clearTimeout(silenceTimer); try { rec.stop(); } catch {} };
  }, [session?.mode]);

  /* ── Scroll to bottom ── */
  useEffect(() => { histRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [history]);

  const getAuthHeader = () => {
    try {
      const stored = localStorage.getItem('pf_auth_user');
      const token  = stored ? JSON.parse(stored)?.token : null;
      return token ? { Authorization: `Bearer ${token}` } : {};
    } catch { return {}; }
  };

  const speak = text => {
    if (!text || !soundOn) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.onstart = () => setIsSpeaking(true);
    u.onend   = () => setIsSpeaking(false);
    u.onerror = () => setIsSpeaking(false);
    speechSynthesis.speak(u);
  };

  const toggleMic = () => {
    if (!recognitionRef.current) return;
    if (listening) {
      retryRef.current = 99; // prevent auto-restart
      try { recognitionRef.current.stop(); } catch {}
    } else {
      retryRef.current = 0;
      try { recognitionRef.current.stop(); } catch {}
      setTimeout(() => { try { recognitionRef.current.start(); } catch {} }, 120);
    }
  };

  const handleSubmit = async () => {
    const finalAnswer = (answer + (interimText ? ` ${interimText}` : '')).trim();
    if (!finalAnswer) { setErrorMessage('Please provide an answer before submitting.'); return; }
    setLoading(true); setErrorMessage(null);
    setHistory(p => [...p, { type: 'user', content: finalAnswer }]);
    setAnswer(''); setInterimText('');
    try {
      const res = await interviewApi.submitAnswer(session.session_id, finalAnswer);
      setSessionData(res.session);
      // Extract last evaluation from updated transcript
      const tx = res.session.transcript || [];
      if (tx.length > 0) setLastEval(tx[tx.length - 1].evaluation || null);
      if (!res.session.is_finished) {
        setHistory(p => [...p, { type: 'ai', content: res.session.current_question }]);
        if (session.mode === 'voice' && soundOn) speak(res.session.current_question);
      } else {
        navigate('/interview/report');
      }
    } catch (err) { setErrorMessage(err.message); }
    finally { setLoading(false); }
  };

  const [showEndConfirm, setShowEndConfirm] = useState(false);

  const handleEnd = async () => {
    setShowEndConfirm(false);
    setLoading(true);
    try {
      retryRef.current = 99;
      recognitionRef.current?.stop();
      speechSynthesis.cancel();
      const res = await interviewApi.endInterview(session.session_id);
      setSessionData(res.session);
      navigate('/interview/report');
    } catch (err) { setErrorMessage(err.message); }
    finally { setLoading(false); }
  };

  /* ── Derived analytics ── */
  const asked = session?.questions_asked || 0;
  const total = session?.max_questions   || 6;
  const progressPct = Math.round((asked / total) * 100);

  const evalScores = useMemo(() => {
    if (!lastEval) return { correctness: 0, completeness: 0, technical_depth: 0, clarity: 0 };
    const norm = v => Math.round(((v || 0) / 3) * 100);
    return {
      correctness:    norm(lastEval.correctness),
      completeness:   norm(lastEval.completeness),
      technical_depth: norm(lastEval.technical_depth),
      clarity:        norm(lastEval.clarity),
    };
  }, [lastEval]);

  const wordCount   = answer.trim().split(/\s+/).filter(Boolean).length;
  const depthColor  = wordCount >= 60 ? 'var(--green)' : wordCount >= 25 ? 'var(--accent)' : '#EF4444';

  /* ── States ── */
  if (recovering) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-base)', gap: 12 }}>
      <div className="pf-spinner" style={{ width: 32, height: 32 }} />
      <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>Restoring your session…</p>
    </div>
  );

  if (!session) return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-base)', gap: 14 }}>
      <RefreshCw size={28} style={{ color: 'var(--text-muted)' }} />
      <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)' }}>No active session</p>
      <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Start an interview to begin.</p>
      <button onClick={() => navigate('/interview')}
        style={{ marginTop: 8, padding: '9px 22px', borderRadius: 9, background: '#3B82F6', color: '#fff', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
        New Interview
      </button>
    </div>
  );

  const aiMessages     = history.filter(m => m.type === 'ai');
  const currentQuestion = aiMessages[aiMessages.length - 1]?.content || '';

  /* ══════════════════════════════════════════════════════════════
     MAIN RENDER — 3-PANEL LAYOUT
  ══════════════════════════════════════════════════════════════ */
  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-base)',
      display: 'flex', flexDirection: 'column',
      fontFamily: 'var(--font-body)',
    }}>
      <style>{`
        @keyframes fadeUp   { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideIn  { from{opacity:0;transform:translateX(-8px)} to{opacity:1;transform:translateX(0)} }
        @keyframes pulseRed { 0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,0)} 50%{box-shadow:0 0 0 6px rgba(239,68,68,0.15)} }
        @keyframes spin     { to{transform:rotate(360deg)} }
      `}</style>

      {/* ── TOP BAR ── */}
      <header style={{
        height: 54, flexShrink: 0, position: 'sticky', top: 0, zIndex: 50,
        ...PANEL, display: 'flex', alignItems: 'center', padding: '0 20px', gap: 16,
      }}>
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <div style={{ width: 24, height: 24, borderRadius: 6, background: 'linear-gradient(135deg,var(--accent),#3B82F6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Brain size={13} style={{ color: '#fff' }} />
          </div>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>AI Interview</span>
        </div>

        {/* Stage pill */}
        {session.current_stage && (
          <span className="pf-chip pf-chip-blue" style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', flexShrink: 0 }}>
            {session.current_stage.replace(/_/g, ' ')}
          </span>
        )}

        {/* Progress bar */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 340, margin: '0 auto' }}>
          <div style={{ height: 3, background: 'var(--border)', borderRadius: 99, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progressPct}%`, background: 'linear-gradient(90deg,var(--accent),#3B82F6)', borderRadius: 99, transition: 'width 0.5s ease' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>Q {asked + 1} / {total}</span>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>{progressPct}% COMPLETE</span>
          </div>
        </div>

        {/* Right controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace', background: 'var(--bg-surface-2)', padding: '4px 9px', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
            <Clock size={11} style={{ opacity: 0.5 }} />{timer}
          </div>
          <button onClick={() => { setSoundOn(o => !o); if (soundOn) speechSynthesis.cancel(); }}
            title={soundOn ? 'Mute' : 'Unmute'}
            style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid var(--border)', background: 'var(--bg-surface-2)', cursor: 'pointer', color: soundOn ? 'var(--accent)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {soundOn ? <Volume2 size={12} /> : <VolumeX size={12} />}
          </button>
          <button onClick={() => setShowEndConfirm(true)} disabled={loading}
            style={{ height: 30, padding: '0 12px', borderRadius: 7, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.08)', color: '#F87171', cursor: loading ? 'not-allowed' : 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4, opacity: loading ? 0.5 : 1 }}>
            <X size={11} />End
          </button>
        </div>
      </header>

      {/* ── THREE-PANEL BODY ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', maxHeight: 'calc(100vh - 54px)' }}>

        {/* ══ LEFT PANEL — Context ══ */}
        <aside style={{
          width: 220, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12,
          padding: '16px 14px', overflowY: 'auto', borderRight: '1px solid var(--bg-surface-2)',
          animation: 'slideIn 0.35s ease both',
        }}>
          {/* Role target */}
          <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Target size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Target Role</span>
            </div>
            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.4 }}>
              {session.role || 'General Technical'}
            </p>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3, textTransform: 'capitalize' }}>
              {session.interview_type === 'resume' ? 'Resume-based' : 'Role-based'}
            </p>
          </div>

          {/* Interview progress */}
          <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <BarChart2 size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Progress</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {Array.from({ length: total }).map((_, i) => (
                <div key={i} style={{
                  width: 18, height: 18, borderRadius: 4,
                  background: i < asked ? 'var(--green)' : i === asked ? 'var(--accent)' : 'var(--bg-surface-2)',
                  border: `1px solid ${i < asked ? '#16A34A' : i === asked ? '#3B82F6' : 'var(--border)'}`,
                  transition: 'all 0.3s ease',
                }} />
              ))}
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
              {asked} / {total} questions answered
            </p>
          </div>

          {/* Resume score */}
          {ctxData.resumeScore !== null && (
            <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <TrendingUp size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Resume Score</span>
              </div>
              <p style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, color: ctxData.resumeScore >= 70 ? 'var(--green)' : ctxData.resumeScore >= 50 ? 'var(--purple)' : '#EF4444', lineHeight: 1 }}>
                {Math.round(ctxData.resumeScore)}%
              </p>
            </div>
          )}

          {/* Missing skills */}
          {ctxData.missingSkills.length > 0 && (
            <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <AlertTriangle size={12} style={{ color: 'var(--purple)', flexShrink: 0 }} />
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Skill Gaps</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {ctxData.missingSkills.slice(0, 5).map(sk => (
                  <span key={sk} style={{ fontSize: 10, padding: '2px 7px', borderRadius: 99, background: 'var(--purple-light)', color: 'var(--red)', border: '1px solid var(--purple-light)' }}>
                    {sk}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Topics covered */}
          {(session.topics_covered || []).length > 0 && (
            <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <CheckCircle size={12} style={{ color: 'var(--green)', flexShrink: 0 }} />
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Covered</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {session.topics_covered.slice(0, 6).map(t => (
                  <span key={t} style={{ fontSize: 10, padding: '2px 7px', borderRadius: 99, background: 'var(--green-light)', color: 'var(--green)', border: '1px solid var(--green-light)' }}>
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* ══ CENTER PANEL — Main Interview ══ */}
        <main style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          padding: '20px 20px 16px',
          minWidth: 0, overflowY: 'auto',
        }}>
          {/* Error banner */}
          {error && (
            <div style={{ marginBottom: 14, padding: '10px 14px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 9, color: '#FCA5A5', fontSize: 13 }}>
              {error}
            </div>
          )}

          {/* ── Current question card ── */}
          <div style={{ ...PANEL, borderRadius: 14, padding: '22px 24px', marginBottom: 14, flexShrink: 0, animation: 'fadeUp 0.35s ease both' }}>
            {/* Waveform header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
              <Waveform active={loading || isSpeaking} color={loading ? 'var(--text-muted)' : 'var(--accent)'} />
              <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {loading ? 'Processing…' : isSpeaking ? 'Speaking…' : listening ? 'Listening…' : 'AI Interviewer'}
              </span>
            </div>

            {/* Question text */}
            {loading ? (
              <TypingDots />
            ) : (
              <p style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.65, animation: 'fadeUp 0.3s ease both' }}>
                {currentQuestion}
              </p>
            )}
          </div>

          {/* ── Conversation history (scrollable) ── */}
          <div style={{ flex: 1, overflowY: 'auto', minHeight: 120, marginBottom: 14, paddingRight: 4 }}>
            {history.slice(0, -1).map((msg, i) => <Bubble key={i} msg={msg} />)}
            <div ref={histRef} />
          </div>

          {/* ── Answer input ── */}
          <div style={{ ...PANEL, borderRadius: 13, padding: '14px 16px', flexShrink: 0, animation: 'fadeUp 0.35s ease 0.1s both' }}>
            {/* Interim speech text */}
            {interimText && (
              <p style={{ fontSize: 12, color: 'var(--accent)', fontStyle: 'italic', marginBottom: 6, lineHeight: 1.5, opacity: 0.7 }}>
                {interimText}
              </p>
            )}
            <textarea
              value={answer}
              onChange={e => setAnswer(e.target.value)}
              placeholder="Type your answer here… (Ctrl+Enter to submit)"
              onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit(); }}
              disabled={loading}
              style={{
                width: '100%', minHeight: 90, resize: 'vertical',
                background: 'transparent', border: 'none', outline: 'none',
                fontFamily: 'var(--font-body)', fontSize: 13,
                color: 'var(--text-primary)', lineHeight: 1.65,
                caretColor: 'var(--accent)', boxSizing: 'border-box',
              }}
            />

            {/* Controls row */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
              {/* Mic button */}
              {session.mode === 'voice' && (
                <button onClick={toggleMic}
                  style={{
                    width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                    background: listening ? 'rgba(239,68,68,0.15)' : 'var(--border)',
                    border: `1.5px solid ${listening ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`,
                    color: listening ? '#F87171' : 'var(--text-muted)',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    animation: listening ? 'pulseRed 1.2s ease-in-out infinite' : 'none',
                  }}>
                  {listening ? <Mic size={14} /> : <MicOff size={14} />}
                </button>
              )}

              {/* Depth meter */}
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Answer depth</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: depthColor }}>
                    {wordCount >= 60 ? 'Detailed' : wordCount >= 25 ? 'Good' : wordCount > 0 ? 'Brief' : '—'} ({wordCount}w)
                  </span>
                </div>
                <div style={{ height: 3, background: 'var(--bg-surface-2)', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.min(100, (wordCount / 80) * 100)}%`, background: depthColor, borderRadius: 99, transition: 'width 0.3s ease, background 0.3s ease' }} />
                </div>
              </div>

              {/* Submit */}
              <button onClick={handleSubmit} disabled={loading || recovering || session?.is_finished || (!answer.trim() && !interimText)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 16px', borderRadius: 8, flexShrink: 0,
                  background: (loading || (!answer.trim() && !interimText)) ? 'var(--bg-surface-2)' : 'var(--accent)',
                  color: (loading || (!answer.trim() && !interimText)) ? 'var(--text-muted)' : '#fff',
                  border: 'none', fontSize: 13, fontWeight: 700, cursor: (loading || (!answer.trim() && !interimText)) ? 'not-allowed' : 'pointer',
                  fontFamily: 'var(--font-body)', transition: 'all 0.18s ease',
                }}>
                {loading
                  ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />
                  : <Send size={13} />}
                {loading ? 'Thinking…' : 'Submit'}
              </button>
            </div>
          </div>
        </main>

        {/* ══ RIGHT PANEL — Live Analytics ══ */}
        <aside style={{
          width: 220, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12,
          padding: '16px 14px', overflowY: 'auto', borderLeft: '1px solid var(--bg-surface-2)',
          animation: 'slideIn 0.35s ease both',
        }}>
          {/* Last answer scores */}
          <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <Zap size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Last Answer</span>
            </div>
            {lastEval ? (
              <>
                <ScorePill label="Technical Depth"   value={evalScores.technical_depth}  color="var(--accent)" />
                <ScorePill label="Correctness"        value={evalScores.correctness}      color="var(--green)" />
                <ScorePill label="Completeness"       value={evalScores.completeness}     color="var(--purple)" />
                <ScorePill label="Clarity"            value={evalScores.clarity}          color="var(--purple)" />
              </>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'center', paddingTop: 8 }}>
                Answer a question to see scores
              </p>
            )}
          </div>

          {/* AI feedback on last answer */}
          {lastEval?.feedback && (
            <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <MessageSquare size={12} style={{ color: 'var(--purple)', flexShrink: 0 }} />
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>AI Feedback</span>
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                {lastEval.feedback.slice(0, 180)}{lastEval.feedback.length > 180 ? '…' : ''}
              </p>
            </div>
          )}

          {/* Strengths from last answer */}
          {lastEval?.strengths?.length > 0 && (
            <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <CheckCircle size={12} style={{ color: 'var(--green)', flexShrink: 0 }} />
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Strengths</span>
              </div>
              {lastEval.strengths.slice(0, 3).map((s, i) => (
                <p key={i} style={{ fontSize: 11, color: 'var(--green)', lineHeight: 1.5, marginBottom: 3 }}>
                  · {s}
                </p>
              ))}
            </div>
          )}

          {/* Weak areas from last answer */}
          {lastEval?.weaknesses?.length > 0 && (
            <div style={{ ...PANEL, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <AlertTriangle size={12} style={{ color: 'var(--purple)', flexShrink: 0 }} />
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Improve</span>
              </div>
              {lastEval.weaknesses.slice(0, 3).map((w, i) => (
                <p key={i} style={{ fontSize: 11, color: 'var(--red)', lineHeight: 1.5, marginBottom: 3 }}>
                  · {w}
                </p>
              ))}
            </div>
          )}

          {/* Session mode badge */}
          <div style={{ ...PANEL, borderRadius: 10, padding: '10px 14px', marginTop: 'auto' }}>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Mode</p>
            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
              {session.mode === 'voice' ? 'Voice + Text' : 'Text Only'}
            </p>
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={showEndConfirm}
        title="End Interview?"
        message="The interview will end and your performance report will be generated. This cannot be undone."
        variant="exit"
        confirmLabel="End Interview"
        onClose={() => setShowEndConfirm(false)}
        onConfirm={handleEnd}
      />
    </div>
  );
}
