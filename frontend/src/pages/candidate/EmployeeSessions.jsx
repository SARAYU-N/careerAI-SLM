import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import axios from 'axios';
import {
  Calendar, Clock, CheckCircle, X, MapPin, Monitor,
  Radio, Building2, KeyRound, History, Plus,
  Wifi, WifiOff, ChevronDown, User, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const DEPARTMENTS = ['All Departments', 'AI First Lab', 'Digital Transformation', 'Salesforce', 'Data and AI', 'Planning'];
const VENUES = ['Kadamba', 'Nalanda', 'Vijayanagara', 'Kaveri', 'Ganga', 'Mourya', 'Moksha', 'Boardroom', 'Sahyadri', 'Indus', 'Maitri'];
const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240];

const fmtDate = ts => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch { return '—'; }
};
const fmtTime = t => {
  if (!t) return '';
  try {
    const [h, m] = t.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ampm}`;
  } catch { return t; }
};

const STATUS_STYLES = {
  scheduled:     { color: 'var(--color-primary)', bg: 'var(--color-primary-faint)', label: 'Upcoming' },
  starting_soon: { color: '#D97706',              bg: '#FFFBEB',                    label: 'Starting Now' },
  active:        { color: 'var(--color-green)',    bg: 'var(--color-green-bg)',      label: 'Live Now' },
  completed:     { color: 'var(--text-muted)',     bg: '#F1F5F9',                    label: 'Completed' },
  expired:       { color: '#DC2626',              bg: '#FEF2F2',                    label: 'Ended' },
};

const asUtcDate = (isoString) => new Date(
  isoString.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(isoString) ? isoString : `${isoString}Z`
);

const isSessionExpired = (session) => {
  if (!session.scheduled_date) return false;
  const start = asUtcDate(session.scheduled_date);
  const dur = session.duration_minutes || 60;
  const end = new Date(start.getTime() + dur * 60000);
  return new Date() > end;
};

const isSessionTimeArrived = (session) => {
  if (!session.scheduled_date) return false;
  const start = asUtcDate(session.scheduled_date);
  return new Date() >= new Date(start.getTime() - 5 * 60000);
};


/* ── Code Input — 7 character boxes ── */
function CodeInput({ value, onChange }) {
  const refs = useRef([]);
  const chars = value.padEnd(7, ' ').slice(0, 7).split('');

  const handleKey = (i, e) => {
    const char = e.key.toUpperCase();
    if (e.key === 'Backspace') {
      const arr = [...chars];
      arr[i] = '';
      onChange(arr.join(''));
      if (i > 0) refs.current[i - 1]?.focus();
      return;
    }
    if (/^[A-Z0-9]$/.test(char)) {
      const arr = [...chars];
      arr[i] = char;
      onChange(arr.join(''));
      if (i < 6) refs.current[i + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
    onChange(pasted);
    const nextEmpty = Math.min(pasted.length, 6);
    refs.current[nextEmpty]?.focus();
  };

  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
      {chars.map((ch, i) => (
        <input
          key={i}
          ref={el => refs.current[i] = el}
          type="text"
          maxLength={1}
          value={ch.trim()}
          onKeyDown={e => handleKey(i, e)}
          onPaste={i === 0 ? handlePaste : undefined}
          onChange={() => {}}
          style={{
            width: 44, height: 52, textAlign: 'center',
            fontFamily: "'Courier New', monospace",
            fontSize: 22, fontWeight: 800,
            color: 'var(--text-primary)',
            background: 'var(--bg-surface)',
            border: ch.trim() ? '2px solid var(--color-primary)' : '2px solid var(--border-color)',
            borderRadius: 10,
            outline: 'none',
            transition: 'border-color 0.15s, box-shadow 0.15s',
            textTransform: 'uppercase',
          }}
          onFocus={e => { e.currentTarget.style.borderColor = 'var(--color-primary)'; e.currentTarget.style.boxShadow = '0 0 0 3px var(--color-primary-faint)'; }}
          onBlur={e => { e.currentTarget.style.borderColor = ch.trim() ? 'var(--color-primary)' : 'var(--border-color)'; e.currentTarget.style.boxShadow = 'none'; }}
        />
      ))}
    </div>
  );
}


/* ── Active Session Card with Join + Attendance ── */
function ActiveSessionCard({ session }) {
  const [joined, setJoined]       = useState(false);
  const [code, setCode]           = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [marked, setMarked]       = useState(false);
  const locationRef = useRef(null);

  const expired      = isSessionExpired(session);
  const isActive     = session.status === 'active' && !expired;
  const isStartingSoon = session.status === 'scheduled' && isSessionTimeArrived(session) && !expired;
  const codeActive   = isActive && session.session_type === 'physical';
  const st = expired ? STATUS_STYLES.expired : isStartingSoon ? STATUS_STYLES.starting_soon : (STATUS_STYLES[session.status] || STATUS_STYLES.scheduled);

  // Request GPS as soon as the employee joins so it's ready by submit time (avoids submit-time delay).
  useEffect(() => {
    if (joined && codeActive && session.geofence_enabled && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { locationRef.current = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }; },
        () => { locationRef.current = null; },
        { enableHighAccuracy: true, timeout: 15000 }
      );
    }
  }, [joined, codeActive, session.geofence_enabled]);

  const submitCode = async () => {
    const clean = code.trim().toUpperCase();
    if (clean.length < 6) { toast.error('Please enter the full attendance code'); return; }
    setSubmitting(true);
    try {
      const loc = locationRef.current;
      const res = await axios.post('/api/academy/employee/mark-attendance', {
        session_id: session.id,
        code: clean,
        lat: loc?.lat ?? null,
        lng: loc?.lng ?? null,
        accuracy: loc?.accuracy ?? null,
      });
      if (res.data.status === 'already_marked') toast.info(res.data.message);
      else toast.success(res.data.message || 'Attendance marked!');
      setMarked(true);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Invalid code — try the latest one');
    } finally { setSubmitting(false); }
  };

  return (
    <div className="pf-card" style={{
      padding: 0, overflow: 'hidden',
      border: (isActive || isStartingSoon) ? '2px solid var(--color-green)' : '1px solid var(--border-color)',
      boxShadow: (isActive || isStartingSoon) ? '0 0 0 3px var(--color-green-bg)' : 'var(--shadow-sm)',
    }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: st.bg, color: st.color }}>
            {isActive && <Radio size={9} />}
            {st.label}
          </span>
        </div>

        <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
          {session.title}
        </h3>

        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
          {session.department && session.department !== 'all' && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Building2 size={11} /> {session.department}</span>
          )}
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Calendar size={11} /> {fmtDate(session.scheduled_date)}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={11} /> {session.duration_minutes} min</span>
          {session.venue && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={11} /> {session.venue}</span>}
        </div>
      </div>

      {/* Already marked */}
      {marked && (
        <div style={{ padding: '20px 24px', background: 'var(--color-green-bg)', borderTop: '1px solid rgba(5,150,105,0.15)', textAlign: 'center' }}>
          <CheckCircle size={28} style={{ color: 'var(--color-green)', marginBottom: 8 }} />
          <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-green)' }}>Attendance Recorded</p>
        </div>
      )}

      {/* Expired */}
      {expired && !marked && (
        <div style={{ padding: '16px 24px', background: '#FEF2F2', borderTop: '1px solid rgba(220,38,38,0.15)', textAlign: 'center' }}>
          <p style={{ fontSize: 13, fontWeight: 600, color: '#DC2626' }}>Session has ended</p>
        </div>
      )}

      {/* Join button — before joining */}
      {!expired && !marked && !joined && (
        <div style={{ padding: '14px 24px 20px', borderTop: '1px solid var(--border-color)' }}>
          <button onClick={() => setJoined(true)} className="pf-btn-primary"
            style={{ width: '100%', justifyContent: 'center', fontSize: 14, padding: '12px 0', borderRadius: 10, gap: 8 }}>
            <Wifi size={15} /> Join Session
          </button>
        </div>
      )}

      {/* Inside session — after joining */}
      {!expired && !marked && joined && (
        <div style={{ borderTop: '1px solid rgba(5,150,105,0.15)' }}>
          {/* Code entry — host has started code rotation */}
          {codeActive ? (
            <div style={{ padding: '16px 24px 24px', background: 'var(--color-green-bg)' }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4, textAlign: 'center' }}>
                <KeyRound size={14} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--color-green)' }} />
                Enter Attendance Code
              </p>
              <p style={{ fontSize: 11, color: 'var(--text-secondary)', textAlign: 'center', marginBottom: 16 }}>
                Type the code displayed by the session host
              </p>
              {session.geofence_enabled && (
                <p style={{ fontSize: 10, color: '#7C3AED', textAlign: 'center', marginTop: -10, marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <ShieldCheck size={11} /> This session checks you're near the venue — allow location access if prompted
                </p>
              )}
              <CodeInput value={code} onChange={setCode} />
              <button onClick={submitCode} disabled={submitting || code.replace(/\s/g, '').length < 6}
                className="pf-btn-primary"
                style={{
                  width: '100%', justifyContent: 'center', marginTop: 16,
                  fontSize: 14, padding: '12px 0', borderRadius: 10,
                  opacity: (submitting || code.replace(/\s/g, '').length < 6) ? 0.5 : 1,
                  cursor: (submitting || code.replace(/\s/g, '').length < 6) ? 'not-allowed' : 'pointer',
                }}>
                {submitting ? 'Submitting…' : 'Mark Attendance'}
              </button>
            </div>
          ) : (
            <div style={{ padding: '20px 24px', background: '#FFFBEB', textAlign: 'center' }}>
              <CheckCircle size={22} style={{ color: '#D97706', marginBottom: 6 }} />
              <p style={{ fontSize: 14, fontWeight: 700, color: '#92400E' }}>You've joined the session</p>
              <p style={{ fontSize: 11, color: '#92400E', marginTop: 4 }}>
                The host will mark your attendance, or a code will appear here when ready.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}


/* ── Host: Scheduled Session Card with roster preview ── */
function HostSessionCard({ session, onStart, onRefresh }) {
  const [expanded, setExpanded] = useState(false);
  const [roster, setRoster]     = useState([]);
  const [rosterLoading, setRL]  = useState(false);

  const toggleRoster = async () => {
    if (expanded) { setExpanded(false); return; }
    setExpanded(true);
    setRL(true);
    try {
      const res = await axios.get(`/api/academy/sessions/${session.id}/live-roster`);
      setRoster(res.data.roster ?? []);
    } catch { setRoster([]); }
    finally { setRL(false); }
  };

  return (
    <div className="pf-card" style={{ padding: 0, overflow: 'hidden' }}>
      {/* Session info — clickable */}
      <div onClick={toggleRoster} style={{ padding: '16px 20px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--color-primary-faint)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <MapPin size={18} style={{ color: 'var(--color-primary)' }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3 }}>{session.title}</p>
          <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
            <span><Calendar size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{fmtDate(session.scheduled_date)}{session.scheduled_time ? ` at ${fmtTime(session.scheduled_time)}` : ''}</span>
            <span><Clock size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{session.duration_minutes}m</span>
            {session.venue && <span><MapPin size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{session.venue}</span>}
          </div>
        </div>
        <ChevronDown size={16} style={{ color: 'var(--text-muted)', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} />
      </div>

      {/* Expanded: Start button + Roster preview */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--border-color)', padding: '16px 20px' }}>
          <button onClick={onStart} className="pf-btn-primary" style={{ width: '100%', justifyContent: 'center', fontSize: 13, padding: '10px 0', borderRadius: 10, marginBottom: 14 }}>
            <Wifi size={14} /> Start Attendance
          </button>

          <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
            Attendees ({roster.length})
          </p>

          {rosterLoading ? (
            <div style={{ padding: 16, textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
          ) : roster.length === 0 ? (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 12 }}>No interns found for this department</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 250, overflowY: 'auto' }}>
              {roster.map(emp => (
                <div key={emp.user_id}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-color)', opacity: 0.4 }}>
                  <div style={{ width: 24, height: 24, borderRadius: '50%', background: '#F1F5F9', color: '#CBD5E1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <User size={11} />
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{emp.full_name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


/* ── Host: Live Attendance (Code mode + Manual tick mode) ── */
function HostLiveCode({ sessionId, sessionTitle, onEnd }) {
  const [mode, setMode] = useState('code'); // 'code' | 'manual'
  const [code, setCode] = useState('-------');
  const [expiresIn, setExpIn] = useState(20);
  const [roster, setRoster] = useState([]);
  const [rosterStats, setStats] = useState({ total: 0, marked: 0 });
  const timerRef = useRef(null);

  const fetchCode = useCallback(async () => {
    try {
      const res = await axios.get(`/api/academy/sessions/${sessionId}/active-code`);
      if (res.data.status === 'active') { setCode(res.data.code); setExpIn(res.data.expires_in_seconds); }
    } catch { /* silent */ }
  }, [sessionId]);

  const fetchRoster = useCallback(async () => {
    try {
      const res = await axios.get(`/api/academy/sessions/${sessionId}/live-roster`);
      setRoster(res.data.roster ?? []);
      setStats({ total: res.data.total, marked: res.data.marked });
    } catch { /* silent */ }
  }, [sessionId]);

  useEffect(() => {
    fetchCode(); fetchRoster();
    timerRef.current = setInterval(() => { fetchCode(); fetchRoster(); }, 3000);
    return () => clearInterval(timerRef.current);
  }, [fetchCode, fetchRoster]);

  const manualMark = async (userId, name) => {
    try {
      const res = await axios.post(`/api/academy/sessions/${sessionId}/manual-mark/${userId}`);
      if (res.data.status === 'already_marked') toast.info(`${name} is already marked`);
      else toast.success(`Marked ${name}`);
      fetchRoster();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to mark attendance'); }
  };

  const progressPct = Math.max(0, (expiresIn / 20) * 100);

  return (
    <div className="pf-card" style={{ padding: 0, overflow: 'hidden', border: '2px solid var(--color-green)' }}>
      {/* Mode toggle */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)' }}>
        {[
          { key: 'code', label: 'Code Attendance', icon: KeyRound },
          { key: 'manual', label: 'Manual Tick', icon: CheckCircle },
        ].map(m => (
          <button key={m.key} onClick={() => setMode(m.key)}
            style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              padding: '12px 0', fontSize: 12, fontWeight: 700, cursor: 'pointer',
              border: 'none', borderBottom: mode === m.key ? '2px solid var(--color-green)' : '2px solid transparent',
              background: mode === m.key ? 'var(--color-green-bg)' : 'transparent',
              color: mode === m.key ? 'var(--color-green)' : 'var(--text-muted)',
              transition: 'all 0.15s',
            }}>
            <m.icon size={13} /> {m.label}
          </button>
        ))}
      </div>

      {/* Code mode */}
      {mode === 'code' && (
        <div style={{ background: '#0F172A', padding: '24px 28px', textAlign: 'center', position: 'relative' }}>
          <div style={{ position: 'absolute', top: 12, right: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', animation: 'pulse 1.5s ease-in-out infinite' }} />
            <span style={{ fontSize: 10, fontWeight: 700, color: '#10B981', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Hosting</span>
          </div>
          <p style={{ fontSize: 13, color: '#94A3B8', fontWeight: 600, marginBottom: 4 }}>{sessionTitle}</p>
          <p style={{ fontSize: 11, color: '#64748B', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Attendance Code</p>
          <div style={{ fontFamily: "'Courier New', monospace", fontSize: 44, fontWeight: 900, letterSpacing: '0.25em', color: '#F8FAFC', textShadow: '0 0 24px rgba(16,185,129,0.3)', marginBottom: 14, userSelect: 'all' }}>
            {code}
          </div>
          <div style={{ height: 4, background: '#1E293B', borderRadius: 99, overflow: 'hidden', marginBottom: 12 }}>
            <div style={{ height: '100%', width: `${progressPct}%`, background: 'linear-gradient(90deg, #10B981, #059669)', borderRadius: 99, transition: 'width 1s linear' }} />
          </div>
          <p style={{ fontSize: 11, color: '#475569', marginBottom: 12 }}>{rosterStats.marked}/{rosterStats.total} marked</p>
        </div>
      )}

      {/* Manual mode header */}
      {mode === 'manual' && (
        <div style={{ padding: '16px 20px 8px', background: 'var(--color-green-bg)' }}>
          <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{sessionTitle}</p>
          <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tap a name to mark present · {rosterStats.marked}/{rosterStats.total} marked</p>
        </div>
      )}

      {/* Roster — always shown */}
      {roster.length > 0 && (
        <div style={{ padding: '14px 20px', maxHeight: mode === 'manual' ? 400 : 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, background: mode === 'manual' ? 'var(--color-green-bg)' : 'transparent' }}>
          {roster.map(emp => (
            <div key={emp.user_id} onClick={() => !emp.marked && manualMark(emp.user_id, emp.full_name)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 8,
                border: emp.marked ? '1px solid rgba(5,150,105,0.2)' : '1px solid var(--border-color)',
                background: emp.marked ? '#fff' : 'transparent',
                opacity: emp.marked ? 1 : 0.45,
                cursor: emp.marked ? 'default' : 'pointer', transition: 'all 0.2s',
              }}
              onMouseEnter={e => { if (!emp.marked) e.currentTarget.style.opacity = '0.7'; }}
              onMouseLeave={e => { if (!emp.marked) e.currentTarget.style.opacity = '0.45'; }}
            >
              <div style={{ width: 24, height: 24, borderRadius: '50%', background: emp.marked ? '#ECFDF5' : '#F1F5F9', color: emp.marked ? '#059669' : '#CBD5E1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {emp.marked ? <CheckCircle size={11} /> : <User size={11} />}
              </div>
              <span style={{ flex: 1, fontSize: 12, fontWeight: emp.marked ? 600 : 400, color: emp.marked ? 'var(--text-primary)' : 'var(--text-muted)' }}>{emp.full_name}</span>
              {emp.employee_id && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{emp.employee_id}</span>}
              {emp.marked && <span style={{ fontSize: 9, fontWeight: 700, color: '#059669', background: '#ECFDF5', padding: '2px 6px', borderRadius: 99 }}>Present</span>}
            </div>
          ))}
        </div>
      )}

      {/* End button */}
      <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-color)', textAlign: 'center' }}>
        <button onClick={onEnd}
          style={{ padding: '10px 24px', borderRadius: 10, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#EF4444', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          <WifiOff size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} /> End Session
        </button>
      </div>
      <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
    </div>
  );
}


/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE
   ══════════════════════════════════════════════════════════════════ */
export default function EmployeeSessions() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isHost = user?.role === 'employee' || user?.role === 'manager';

  const [sessions, setSessions] = useState([]);
  const [history, setHistory]   = useState([]);
  const [loading, setLoading]   = useState(true);

  // Host state
  const [mySessions, setMySessions]     = useState([]);
  const [showCreate, setShowCreate]     = useState(false);
  const [title, setTitle]               = useState('');
  const [purpose, setPurpose]           = useState('');
  const [category, setCategory]         = useState('training');
  const [dept, setDept]                 = useState('All Departments');
  const [duration, setDuration]         = useState(60);
  const [venue, setVenue]               = useState('');
  const [customVenue, setCustomVenue]   = useState('');
  const [schedDate, setSchedDate]       = useState('');
  const [schedTime, setSchedTime]       = useState('10:00');
  const [geofenceEnabled, setGeofenceEnabled] = useState(false);
  const [creating, setCreating]         = useState(false);

  const todayStr = () => new Date().toISOString().split('T')[0];

  const loadRef = useRef(false);
  const load = async () => {
    if (!loadRef.current) setLoading(true);
    try {
      const calls = [
        axios.get('/api/academy/employee/sessions'),
        axios.get('/api/academy/employee/my-attendance'),
      ];
      if (isHost) calls.push(axios.get('/api/academy/employee/my-hosted-sessions'));
      const results = await Promise.allSettled(calls);
      if (results[0].status === 'fulfilled') setSessions(results[0].value.data ?? []);
      if (results[1].status === 'fulfilled') setHistory(results[1].value.data ?? []);
      if (isHost && results[2]?.status === 'fulfilled') {
        setMySessions(results[2].value.data ?? []);
      }
    } catch { /* silent */ }
    finally { setLoading(false); loadRef.current = true; }
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!title.trim()) { toast.error('Session title is required'); return; }
    setCreating(true);
    try {
      const selectedVenue = venue === '__custom__' ? customVenue.trim() : (venue || null);
      await axios.post('/api/academy/sessions', {
        title: title.trim(),
        purpose: purpose.trim(),
        session_type: 'physical',
        session_category: category,
        department: dept === 'All Departments' ? 'all' : dept,
        duration_minutes: duration,
        scheduled_date: schedDate || null,
        scheduled_time: schedTime || '10:00',
        venue: category === 'training' ? selectedVenue : null,
        geofence_enabled: category === 'training' ? geofenceEnabled : false,
      });
      toast.success(category === 'quick_connect' ? 'Quick connect requested — waiting for admin approval' : 'Session requested — waiting for admin approval');
      setTitle(''); setPurpose(''); setCategory('training'); setDept('All Departments'); setDuration(60); setVenue(''); setCustomVenue(''); setGeofenceEnabled(false); setShowCreate(false);
      load();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed'); }
    finally { setCreating(false); }
  };

  const startAttendance = async (id) => {
    try { await axios.post(`/api/academy/sessions/${id}/start-attendance`); toast.success('Attendance started'); load(); }
    catch (err) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };

  const endAttendance = async (id) => {
    try { const res = await axios.post(`/api/academy/sessions/${id}/end-attendance`); toast.success(`Session ended — ${res.data.attendance_count} present / ${res.data.total_attendees} total`); load(); }
    catch (err) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };

  const mySessionIds = new Set(mySessions.map(s => s.id));
  const activeSessions = sessions.filter(s => !mySessionIds.has(s.id) && !isSessionExpired(s) && (s.status === 'active' || (s.status === 'scheduled' && isSessionTimeArrived(s))));
  const upcomingSessions = sessions.filter(s => s.status === 'scheduled' && !mySessionIds.has(s.id) && !isSessionExpired(s) && !isSessionTimeArrived(s));
  const activeHosted = mySessions.filter(s => s.status === 'active');
  const scheduledHosted = mySessions.filter(s => s.status === 'scheduled');
  const pendingHosted = mySessions.filter(s => s.status === 'pending_approval');
  const rejectedHosted = mySessions.filter(s => s.status === 'rejected');

  if (loading) {
    return (
      <div className="pf-fade-up" style={{ maxWidth: 720, margin: '0 auto' }}>
        <div className="pf-skeleton" style={{ height: 28, width: 200, marginBottom: 8 }} />
        <div className="pf-skeleton" style={{ height: 14, width: 340, marginBottom: 28 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="pf-skeleton" style={{ width: 44, height: 44, borderRadius: 10 }} />
              <div style={{ flex: 1 }}>
                <div className="pf-skeleton" style={{ height: 16, width: `${50 + i * 10}%`, marginBottom: 8 }} />
                <div className="pf-skeleton" style={{ height: 11, width: `${30 + i * 10}%` }} />
              </div>
              <div className="pf-skeleton" style={{ width: 64, height: 28, borderRadius: 99 }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>

      {/* Header */}
      <div className="pf-fade-up" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
            Sessions & Events
          </h2>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
            {isHost ? 'Host sessions and mark your attendance.' : 'View training sessions and mark your attendance.'}
          </p>
        </div>
        {isHost && (
          <button className="pf-btn-primary" style={{ fontSize: 13 }} onClick={() => setShowCreate(p => !p)}>
            <Plus size={14} /> {showCreate ? 'Cancel' : 'Host Session'}
          </button>
        )}
      </div>

      {/* Host: Create session form */}
      {isHost && showCreate && (
        <form onSubmit={handleCreateSession} className="pf-card pf-fade-up" style={{ padding: 24, marginBottom: 24 }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>Request a Session</p>

          {/* Category toggle */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {[
              { key: 'training', label: 'Training Session', desc: 'With attendance tracking' },
              { key: 'quick_connect', label: 'Quick Connect', desc: 'Informal — no attendance' },
            ].map(c => (
              <button key={c.key} type="button" onClick={() => { setCategory(c.key); if (c.key !== 'training') setGeofenceEnabled(false); }}
                style={{
                  flex: 1, padding: '12px 14px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
                  border: category === c.key ? '2px solid var(--color-primary)' : '1px solid var(--border-color)',
                  background: category === c.key ? 'var(--color-primary-faint)' : 'transparent',
                  transition: 'all 0.15s',
                }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: category === c.key ? 'var(--color-primary)' : 'var(--text-primary)', marginBottom: 2 }}>{c.label}</p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.desc}</p>
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Session Title</label>
              <input className="pf-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. React Hooks Workshop" style={{ fontSize: 13 }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Department</label>
              <div style={{ position: 'relative' }}>
                <select className="pf-input" value={dept} onChange={e => setDept(e.target.value)} style={{ appearance: 'none', paddingRight: 32, cursor: 'pointer', fontSize: 13 }}>
                  {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
                <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
              </div>
            </div>
          </div>

          {/* Purpose */}
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Purpose / Reason</label>
            <input className="pf-input" value={purpose} onChange={e => setPurpose(e.target.value)}
              placeholder={category === 'quick_connect' ? 'e.g. Team sync, knowledge sharing, doubt clearing' : 'e.g. Covering API integration, authentication patterns'}
              style={{ fontSize: 13 }} />
          </div>

          {/* Date + Time */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Date</label>
              <input className="pf-input" type="date" required value={schedDate} min={todayStr()} onChange={e => setSchedDate(e.target.value)} style={{ fontSize: 13 }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Start Time</label>
              <input className="pf-input" type="time" value={schedTime} onChange={e => setSchedTime(e.target.value)} style={{ fontSize: 13 }} />
            </div>
          </div>

          {/* Duration + Venue — only for training */}
          {category === 'training' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Duration</label>
                <div style={{ position: 'relative' }}>
                  <select className="pf-input" value={duration} onChange={e => setDuration(Number(e.target.value))} style={{ appearance: 'none', paddingRight: 32, cursor: 'pointer', fontSize: 13 }}>
                    {DURATION_OPTIONS.map(m => <option key={m} value={m}>{m >= 60 ? `${Math.floor(m/60)}h${m%60 ? ` ${m%60}m` : ''}` : `${m} min`}</option>)}
                  </select>
                  <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Venue</label>
                <div style={{ position: 'relative' }}>
                  <select className="pf-input" value={venue} onChange={e => { setVenue(e.target.value); setCustomVenue(''); setGeofenceEnabled(false); }} style={{ appearance: 'none', paddingRight: 32, cursor: 'pointer', fontSize: 13 }}>
                    <option value="">Select venue...</option>
                    {VENUES.map(v => <option key={v} value={v}>{v}</option>)}
                    <option value="__custom__">Other</option>
                  </select>
                  <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>
                {venue === '__custom__' && <input className="pf-input" value={customVenue} onChange={e => setCustomVenue(e.target.value)} placeholder="Venue name" style={{ fontSize: 13, marginTop: 8 }} />}
              </div>
            </div>
          )}

          {/* Geofence toggle — only for training sessions with a known venue */}
          {category === 'training' && venue && venue !== '__custom__' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, padding: '10px 14px', background: 'var(--bg-surface-2, #F8FAFC)', borderRadius: 10, border: '1px solid var(--border-color)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                <input type="checkbox" checked={geofenceEnabled} onChange={e => setGeofenceEnabled(e.target.checked)} style={{ accentColor: '#7C3AED', width: 15, height: 15 }} />
                <ShieldCheck size={13} style={{ color: '#7C3AED' }} />
                Require location verification
              </label>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Only works if admin has set up {venue}'s location.</span>
            </div>
          )}

          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 12, fontStyle: 'italic' }}>
            Your request will be sent to admin for approval before it goes live.
          </p>

          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" className="pf-btn-primary" disabled={creating} style={{ fontSize: 13, opacity: creating ? 0.7 : 1 }}>
              {creating ? 'Submitting…' : 'Submit Request'}
            </button>
            <button type="button" className="pf-btn-secondary" onClick={() => setShowCreate(false)} style={{ fontSize: 13 }}>Cancel</button>
          </div>
        </form>
      )}

      {/* Host: My sessions — click to open dedicated page */}
      {isHost && (activeHosted.length > 0 || scheduledHosted.length > 0) && (
        <div className="pf-fade-up" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>My Sessions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[...activeHosted, ...scheduledHosted].map(s => {
              const isLive = s.status === 'active';
              return (
                <div key={s.id} onClick={() => navigate(`/sessions/${s.id}`)}
                  className="pf-card" style={{
                    padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer',
                    border: isLive ? '2px solid #10B981' : '1px solid var(--border-color)',
                    boxShadow: isLive ? '0 0 0 3px rgba(16,185,129,0.1)' : undefined,
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => { if (!isLive) e.currentTarget.style.borderColor = 'var(--color-primary)'; }}
                  onMouseLeave={e => { if (!isLive) e.currentTarget.style.borderColor = 'var(--border-color)'; }}
                >
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: isLive ? '#ECFDF5' : 'var(--color-primary-faint)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {isLive ? <Radio size={18} style={{ color: '#059669' }} /> : <MapPin size={18} style={{ color: 'var(--color-primary)' }} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3 }}>{s.title}</p>
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-muted)' }}>
                      <span>{fmtDate(s.scheduled_date)}{s.scheduled_time ? ` at ${fmtTime(s.scheduled_time)}` : ''}</span>
                      <span>{s.duration_minutes}m</span>
                      {s.venue && <span>{s.venue}</span>}
                    </div>
                  </div>
                  {isLive ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', animation: 'pulse 1.5s ease-in-out infinite' }} />
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#059669' }}>Live</span>
                    </div>
                  ) : (
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-primary)', padding: '4px 12px', borderRadius: 99, background: 'var(--color-primary-faint)' }}>
                      Open
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Host: Pending approval */}
      {isHost && pendingHosted.length > 0 && (
        <div className="pf-fade-up" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#D97706', marginBottom: 10 }}>Pending Admin Approval</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pendingHosted.map(s => (
              <div key={s.id} className="pf-card" style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14, border: '1px solid rgba(217,119,6,0.2)', background: '#FFFBEB' }}>
                <Clock size={16} style={{ color: '#D97706', flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{s.title}</p>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{s.session_category === 'quick_connect' ? 'Quick Connect' : 'Training'} · {s.department === 'all' ? 'All Depts' : s.department}</p>
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#D97706', background: '#FEF3C7', padding: '3px 10px', borderRadius: 99 }}>Awaiting</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Host: Rejected */}
      {isHost && rejectedHosted.length > 0 && (
        <div className="pf-fade-up" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#DC2626', marginBottom: 10 }}>Not Approved</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {rejectedHosted.map(s => (
              <div key={s.id} className="pf-card" style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14, opacity: 0.6 }}>
                <X size={16} style={{ color: '#DC2626', flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{s.title}</p>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Contact admin for details</p>
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#DC2626', background: '#FEF2F2', padding: '3px 10px', borderRadius: 99 }}>Rejected</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active sessions (live now) — for attending */}
      {activeSessions.length > 0 && (
        <div className="pf-fade-up" style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-green)', animation: 'pulse 1.5s ease-in-out infinite' }} />
            <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>Live Now</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {activeSessions.map(s => <ActiveSessionCard key={s.id} session={s} />)}
          </div>
          <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
        </div>
      )}

      {/* Upcoming sessions */}
      {upcomingSessions.length > 0 && (
        <div className="pf-fade-up pf-fade-up-delay-1" style={{ marginBottom: 28 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>Upcoming Sessions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {upcomingSessions.map(s => (
              <div key={s.id} className="pf-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--color-primary-faint)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {s.session_type === 'physical' ? <MapPin size={18} style={{ color: 'var(--color-primary)' }} /> : <Monitor size={18} style={{ color: 'var(--color-primary)' }} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</p>
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-muted)' }}>
                    <span><Calendar size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{fmtDate(s.scheduled_date)}{s.scheduled_time ? ` at ${fmtTime(s.scheduled_time)}` : ''}</span>
                    <span><Clock size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{s.duration_minutes}m</span>
                    {s.venue && <span><MapPin size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />{s.venue}</span>}
                  </div>
                </div>
                <span style={{ fontSize: 10, fontWeight: 600, padding: '4px 10px', borderRadius: 99, background: 'var(--color-primary-faint)', color: 'var(--color-primary)' }}>
                  Upcoming
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* No sessions */}
      {sessions.length === 0 && !activeHosted.length && !scheduledHosted.length && !pendingHosted.length && (
        <div className="pf-card pf-fade-up" style={{ textAlign: 'center', padding: '48px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Calendar size={36} style={{ color: 'var(--text-muted)', marginBottom: 12, opacity: 0.4 }} />
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)' }}>No sessions scheduled</p>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            {isHost ? 'Create a session or check back later.' : 'Check back later for upcoming training sessions.'}
          </p>
        </div>
      )}

      {/* My Attendance History */}
      <div className="pf-fade-up pf-fade-up-delay-2" style={{ marginTop: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <History size={15} style={{ color: 'var(--text-muted)' }} />
          <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>My Attendance History</h3>
          <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 99, background: 'var(--color-primary-faint)', color: 'var(--color-primary)' }}>
            {history.length} records
          </span>
        </div>

        {history.length === 0 ? (
          <div className="pf-card" style={{ textAlign: 'center', padding: '44px 20px' }}>
            <div style={{ width: 48, height: 48, borderRadius: 14, background: 'var(--accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <History size={22} color="var(--accent)" />
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>No attendance yet</p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 260, margin: '0 auto' }}>Attend a session and your history will appear here.</p>
          </div>
        ) : (
          <div className="pf-card" style={{ padding: 0, overflow: 'hidden' }}>
            {history.map((a, i) => (
              <div key={a.id || i} style={{
                display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px',
                borderBottom: i < history.length - 1 ? '1px solid var(--border-color)' : 'none',
              }}>
                <div style={{
                  width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
                  background: a.is_present ? 'var(--color-green-bg)' : '#FEF2F2',
                  color: a.is_present ? 'var(--color-green)' : '#DC2626',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {a.is_present ? <CheckCircle size={14} /> : <X size={14} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {a.session_title || 'Session'}
                  </p>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{fmtDate(a.marked_at)}</p>
                </div>
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: '3px 10px', borderRadius: 99,
                  background: a.is_present ? 'var(--color-green-bg)' : '#FEF2F2',
                  color: a.is_present ? 'var(--color-green)' : '#DC2626',
                }}>
                  {a.is_present ? 'Present' : 'Absent'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
