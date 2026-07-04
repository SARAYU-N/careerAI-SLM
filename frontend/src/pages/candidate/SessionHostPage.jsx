import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import axios from 'axios';
import {
  ArrowLeft, Calendar, Clock, MapPin, Building2, Users,
  Wifi, WifiOff, CheckCircle, User, KeyRound, Radio,
} from 'lucide-react';

const fmtDate = ts => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch { return '—'; }
};
const fmtTime = t => {
  if (!t) return '';
  try { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; } catch { return t; }
};

export default function SessionHostPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [session, setSession]   = useState(null);
  const [roster, setRoster]     = useState([]);
  const [stats, setStats]       = useState({ total: 0, marked: 0 });
  const [code, setCode]         = useState(null);
  const [expiresIn, setExpIn]   = useState(20);
  const [showCode, setShowCode] = useState(false);
  const [loading, setLoading]   = useState(true);
  const timerRef = useRef(null);

  const isActive = session?.status === 'active';
  const isScheduled = session?.status === 'scheduled';
  const isCompleted = session?.status === 'completed';
  const canManage = isActive || isScheduled;

  const fetchSession = useCallback(async () => {
    try {
      const res = await axios.get(`/api/academy/sessions/${sessionId}`);
      setSession(res.data);
    } catch { /* silent */ }
  }, [sessionId]);

  const fetchRoster = useCallback(async () => {
    try {
      const res = await axios.get(`/api/academy/sessions/${sessionId}/live-roster`);
      setRoster(res.data.roster ?? []);
      setStats({ total: res.data.total, marked: res.data.marked });
    } catch { /* silent */ }
  }, [sessionId]);

  const fetchCode = useCallback(async () => {
    try {
      const res = await axios.get(`/api/academy/sessions/${sessionId}/active-code`);
      if (res.data.status === 'active') {
        setCode(res.data.code);
        setExpIn(res.data.expires_in_seconds);
      }
    } catch { /* silent */ }
  }, [sessionId]);

  useEffect(() => {
    (async () => {
      await fetchSession();
      await fetchRoster();
      setLoading(false);
    })();
  }, [fetchSession, fetchRoster]);

  useEffect(() => {
    if (!canManage) return;
    if (isActive) fetchCode();
    timerRef.current = setInterval(() => { fetchRoster(); fetchSession(); if (isActive) fetchCode(); }, 3000);
    return () => clearInterval(timerRef.current);
  }, [canManage, isActive, fetchCode, fetchRoster, fetchSession]);

  const startCodeAttendance = async () => {
    try {
      await axios.post(`/api/academy/sessions/${sessionId}/start-attendance`);
      toast.success('Code attendance started');
      setShowCode(true);
      await fetchSession();
      await fetchRoster();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to start'); }
  };

  const endSession = async () => {
    try {
      const res = await axios.post(`/api/academy/sessions/${sessionId}/end-attendance`);
      toast.success(`Session ended — ${res.data.attendance_count} present / ${res.data.total_attendees} total`);
      await fetchSession();
      await fetchRoster();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to end'); }
  };

  const manualMark = async (userId, name) => {
    try {
      const res = await axios.post(`/api/academy/sessions/${sessionId}/manual-mark/${userId}`);
      if (res.data.status === 'already_marked') toast.info(`${name} is already marked`);
      else toast.success(`Marked ${name}`);
      fetchRoster();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to mark attendance'); }
  };

  const progressPct = Math.max(0, (expiresIn / 20) * 100);

  if (loading) return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '40px 0', textAlign: 'center' }}>
      <div className="pf-spinner" style={{ margin: '0 auto' }} />
    </div>
  );

  if (!session) return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '60px 0', textAlign: 'center' }}>
      <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>Session not found</p>
      <button onClick={() => navigate('/sessions')} className="pf-btn-secondary" style={{ marginTop: 16, fontSize: 13 }}>
        <ArrowLeft size={13} /> Back to Sessions
      </button>
    </div>
  );

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>

      <button onClick={() => navigate('/sessions')}
        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, marginBottom: 20, padding: 0 }}>
        <ArrowLeft size={14} /> Back to Sessions
      </button>

      {/* Session header */}
      <div className="pf-card" style={{ padding: '24px 28px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>
            {session.title}
          </h2>
          {isActive && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', animation: 'pulse 1.5s ease-in-out infinite' }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#10B981', textTransform: 'uppercase' }}>Live</span>
            </div>
          )}
          {isCompleted && (
            <span style={{ fontSize: 11, fontWeight: 700, color: '#64748B', background: '#F1F5F9', padding: '4px 10px', borderRadius: 99 }}>Completed</span>
          )}
        </div>

        {session.purpose && (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12, fontStyle: 'italic' }}>"{session.purpose}"</p>
        )}

        <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Calendar size={13} /> {fmtDate(session.scheduled_date)}{session.scheduled_time ? ` at ${fmtTime(session.scheduled_time)}` : ''}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Clock size={13} /> {session.duration_minutes} min</span>
          {session.venue && <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><MapPin size={13} /> {session.venue}</span>}
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Building2 size={13} /> {session.department === 'all' ? 'All Departments' : session.department}</span>
        </div>
      </div>

      {/* Completed notice */}
      {isCompleted && (
        <div className="pf-card" style={{ padding: '20px 24px', marginBottom: 20, background: '#F1F5F9', border: '1px solid var(--border-color)', textAlign: 'center' }}>
          <CheckCircle size={20} style={{ color: '#64748B', marginBottom: 6 }} />
          <p style={{ fontSize: 14, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>Session Completed</p>
          <p style={{ fontSize: 12, color: '#6B7280' }}>
            {stats.marked} present / {stats.total} total
          </p>
        </div>
      )}

      {/* Actions bar — when session is manageable */}
      {canManage && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          {!isActive && (
            <button onClick={startCodeAttendance} className="pf-btn-primary" style={{ flex: 1, justifyContent: 'center', fontSize: 13, padding: '11px 0', borderRadius: 10 }}>
              <KeyRound size={14} /> Start Code Attendance
            </button>
          )}
          {isActive && !showCode && (
            <button onClick={() => setShowCode(true)} className="pf-btn-secondary" style={{ flex: 1, justifyContent: 'center', fontSize: 13, padding: '11px 0', borderRadius: 10 }}>
              <KeyRound size={14} /> Show Code
            </button>
          )}
          <button onClick={endSession}
            style={{ flex: isActive ? 1 : undefined, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '11px 20px', borderRadius: 10, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#EF4444', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <WifiOff size={13} /> End Session
          </button>
        </div>
      )}

      {/* Code display — toggled */}
      {isActive && showCode && (
        <div style={{ background: '#0F172A', borderRadius: 16, padding: '28px 28px', textAlign: 'center', marginBottom: 20, position: 'relative' }}>
          <button onClick={() => setShowCode(false)}
            style={{ position: 'absolute', top: 10, right: 14, background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>&times;</button>
          <p style={{ fontSize: 11, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10 }}>
            Attendance Code
          </p>
          <div style={{
            fontFamily: "'Courier New', monospace", fontSize: 52, fontWeight: 900,
            letterSpacing: '0.3em', color: '#F8FAFC',
            textShadow: '0 0 30px rgba(16,185,129,0.35)',
            marginBottom: 14, userSelect: 'all',
          }}>
            {code || '-------'}
          </div>
          <div style={{ height: 4, background: '#1E293B', borderRadius: 99, overflow: 'hidden', marginBottom: 10, maxWidth: 320, margin: '0 auto 10px' }}>
            <div style={{ height: '100%', width: `${progressPct}%`, background: 'linear-gradient(90deg, #10B981, #059669)', borderRadius: 99, transition: 'width 1s linear' }} />
          </div>
          <p style={{ fontSize: 12, color: '#475569' }}>Refreshes every 20s</p>
        </div>
      )}

      {/* Roster — always visible, always tappable when session is manageable */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Users size={15} /> Invited Interns
          </p>
          <span style={{ fontSize: 12, fontWeight: 700, color: stats.marked > 0 ? '#059669' : 'var(--text-muted)', background: stats.marked > 0 ? '#ECFDF5' : '#F1F5F9', padding: '4px 12px', borderRadius: 99 }}>
            {stats.marked} / {stats.total} present
          </span>
        </div>

        {canManage && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
            Tap a name to mark attendance
          </p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {roster.map(emp => {
            const canTap = canManage && !emp.marked;
            return (
              <div key={emp.user_id}
                onClick={() => canTap && manualMark(emp.user_id, emp.full_name)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '12px 16px', borderRadius: 10,
                  background: emp.marked ? '#fff' : '#F8FAFC',
                  border: emp.marked ? '1px solid rgba(5,150,105,0.2)' : '1px solid #E2E8F0',
                  cursor: canTap ? 'pointer' : 'default',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={e => { if (canTap) { e.currentTarget.style.background = '#F0FDF4'; e.currentTarget.style.borderColor = '#86EFAC'; } }}
                onMouseLeave={e => { if (canTap) { e.currentTarget.style.background = '#F8FAFC'; e.currentTarget.style.borderColor = '#E2E8F0'; } }}
              >
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: emp.marked ? '#D1FAE5' : '#E2E8F0',
                  color: emp.marked ? '#059669' : '#94A3B8',
                  transition: 'all 0.3s',
                }}>
                  {emp.marked ? <CheckCircle size={16} /> : <User size={16} />}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 14, fontWeight: emp.marked ? 600 : 400, color: emp.marked ? '#0F172A' : '#64748B' }}>
                    {emp.full_name}
                  </p>
                  {emp.employee_id && (
                    <p style={{ fontSize: 11, color: emp.marked ? '#64748B' : '#CBD5E1' }}>{emp.employee_id}</p>
                  )}
                </div>

                {emp.marked ? (
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#059669', background: '#D1FAE5', padding: '4px 12px', borderRadius: 99 }}>
                    Present
                  </span>
                ) : canManage ? (
                  <span style={{ fontSize: 11, color: '#94A3B8', fontStyle: 'italic' }}>Tap to mark</span>
                ) : (
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#DC2626', background: '#FEF2F2', padding: '4px 12px', borderRadius: 99 }}>Absent</span>
                )}
              </div>
            );
          })}

          {roster.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-muted)', fontSize: 13 }}>
              No interns found for this department
            </div>
          )}
        </div>
      </div>

      <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
    </div>
  );
}
