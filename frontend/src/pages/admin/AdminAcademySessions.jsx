import { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'sonner';
import axios from 'axios';
import ConfirmModal from '../../components/shared/ConfirmModal';
import {
  Plus, Calendar, Clock, Trash2,
  Radio, CheckCircle, Upload, X, ChevronDown, ChevronUp,
  Wifi, WifiOff, Monitor, MapPin, RefreshCw, Layers,
  FileSpreadsheet, UserCheck, Ban, User, LocateFixed, ShieldCheck,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';

const DEPARTMENTS_FALLBACK = ['All Departments'];
const VENUES = ['Kadamba', 'Nalanda', 'Vijayanagara', 'Kaveri', 'Ganga', 'Mourya', 'Moksha', 'Boardroom', 'Sahyadri', 'Indus', 'Maitri'];
const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240];

const fmtDate = ts => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch { return '—'; }
};
const fmtTime = t => {
  if (!t) return '';
  try { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; }
  catch { return t; }
};

const STATUS_STYLES = {
  pending_approval: { color: '#D97706', bg: '#FFFBEB', label: 'Pending Approval' },
  scheduled:  { color: '#0EA5E9', bg: '#E0F2FE', label: 'Scheduled' },
  active:     { color: '#059669', bg: '#ECFDF5', label: 'Live' },
  completed:  { color: '#64748B', bg: '#F1F5F9', label: 'Completed' },
  cancelled:  { color: '#DC2626', bg: '#FEF2F2', label: 'Cancelled' },
  rejected:   { color: '#DC2626', bg: '#FEF2F2', label: 'Rejected' },
};

/* ══════════════════════════════════════════════════════════════════
   LIVE CODE + ROSTER
   ══════════════════════════════════════════════════════════════════ */
function LiveCodeWithRoster({ sessionId, onEnd }) {
  const [code, setCode]         = useState('-------');
  const [expiresIn, setExpIn]   = useState(20);
  const [roster, setRoster]     = useState([]);
  const [rosterStats, setStats] = useState({ total: 0, marked: 0 });
  const timerRef = useRef(null);

  const fetchCode = useCallback(async () => {
    try {
      const res = await axios.get(`/api/academy/sessions/${sessionId}/active-code`);
      if (res.data.status === 'active') {
        setCode(res.data.code);
        setExpIn(res.data.expires_in_seconds);
      }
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
    fetchCode();
    fetchRoster();
    timerRef.current = setInterval(() => { fetchCode(); fetchRoster(); }, 3000);
    return () => clearInterval(timerRef.current);
  }, [fetchCode, fetchRoster]);

  const manualMark = async (userId, name) => {
    try {
      const res = await axios.post(`/api/academy/sessions/${sessionId}/manual-mark/${userId}`);
      if (res.data.status === 'already_marked') {
        toast.info(`${name} is already marked`);
      } else {
        toast.success(`Marked ${name}`);
      }
      fetchRoster();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to mark attendance'); }
  };

  const progressPct = Math.max(0, (expiresIn / 20) * 100);

  return (
    <div>
      {/* Code display */}
      <div style={{ background: '#0F172A', borderRadius: 14, padding: '24px 28px', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 12, right: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', animation: 'pulse 1.5s ease-in-out infinite' }} />
          <span style={{ fontSize: 10, fontWeight: 700, color: '#10B981', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Live</span>
        </div>

        <p style={{ fontSize: 11, color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 12 }}>Attendance Code</p>

        <div style={{ fontFamily: "'Courier New', monospace", fontSize: 48, fontWeight: 900, letterSpacing: '0.25em', color: '#F8FAFC', textShadow: '0 0 24px rgba(16,185,129,0.3)', marginBottom: 14, userSelect: 'all' }}>
          {code}
        </div>

        <div style={{ height: 4, background: '#1E293B', borderRadius: 99, overflow: 'hidden', marginBottom: 12 }}>
          <div style={{ height: '100%', width: `${progressPct}%`, background: 'linear-gradient(90deg, #10B981, #059669)', borderRadius: 99, transition: 'width 1s linear' }} />
        </div>

        <p style={{ fontSize: 11, color: '#475569', marginBottom: 4 }}>
          {rosterStats.marked}/{rosterStats.total} marked · Code refreshes every 20s
        </p>

        <button onClick={onEnd}
          style={{ marginTop: 12, padding: '10px 24px', borderRadius: 10, background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#F87171', fontSize: 13, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.25)'}
          onMouseLeave={e => e.currentTarget.style.background = 'rgba(239,68,68,0.15)'}
        >
          <WifiOff size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} /> End Attendance
        </button>
        <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
      </div>

      {/* Live roster */}
      {roster.length > 0 && (
        <div style={{ marginTop: 14, maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
            Employee Roster ({rosterStats.marked}/{rosterStats.total})
          </p>
          {roster.map(emp => (
            <div key={emp.user_id}
              onClick={() => !emp.marked && manualMark(emp.user_id, emp.full_name)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
                borderRadius: 8, border: '1px solid var(--border)',
                background: emp.marked ? 'var(--bg-surface)' : 'var(--bg-surface-2)',
                opacity: emp.marked ? 1 : 0.5,
                cursor: emp.marked ? 'default' : 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={e => { if (!emp.marked) e.currentTarget.style.opacity = '0.8'; }}
              onMouseLeave={e => { if (!emp.marked) e.currentTarget.style.opacity = '0.5'; }}
              title={emp.marked ? 'Already marked' : 'Click to mark attendance manually'}
            >
              <div style={{
                width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
                background: emp.marked ? '#ECFDF5' : '#F1F5F9',
                color: emp.marked ? '#059669' : '#CBD5E1',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {emp.marked ? <CheckCircle size={12} /> : <User size={12} />}
              </div>
              <span style={{
                flex: 1, fontSize: 12,
                fontWeight: emp.marked ? 600 : 400,
                color: emp.marked ? 'var(--text-primary)' : 'var(--text-muted)',
              }}>
                {emp.full_name}
              </span>
              {emp.employee_id && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{emp.employee_id}</span>}
              {emp.marked && (
                <span style={{ fontSize: 9, fontWeight: 700, color: '#059669', background: '#ECFDF5', padding: '2px 6px', borderRadius: 99 }}>Present</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


/* ══════════════════════════════════════════════════════════════════
   TEAMS EXCEL UPLOAD
   ══════════════════════════════════════════════════════════════════ */
function TeamsUpload({ sessionId, sessionDept, onDone, deptList }) {
  const [file, setFile]           = useState(null);
  const [minMin, setMinMin]       = useState('15');
  const [dept, setDept]           = useState(sessionDept || 'All Departments');
  const [uploading, setUploading] = useState(false);
  const [result, setResult]       = useState(null);
  const inputRef = useRef(null);

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('min_presence_minutes', parseInt(minMin, 10) || 15);
      fd.append('min_presence_pct', 0);
      fd.append('department', dept === 'All Departments' ? 'all' : dept);
      const res = await axios.post(`/api/academy/sessions/${sessionId}/upload-teams`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setResult(res.data);
      toast.success(`Done — ${res.data.present} present, ${res.data.absent} absent`);
      onDone();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Upload failed');
    } finally { setUploading(false); }
  };

  const labelStyle = { display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 5 };

  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 18, marginTop: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <FileSpreadsheet size={14} style={{ color: '#0EA5E9' }} />
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Upload Online Meeting Attendance</span>
      </div>

      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.5 }}>
        CSV/Excel with columns: <strong>Name, Join Time, Leave Time, Duration, Email, Role</strong>
      </p>

      {/* File drop */}
      {!file ? (
        <div onClick={() => inputRef.current?.click()}
          style={{ border: '2px dashed var(--border)', borderRadius: 8, padding: '16px 14px', textAlign: 'center', cursor: 'pointer', transition: 'border-color 0.15s' }}
          onMouseEnter={e => e.currentTarget.style.borderColor = '#0EA5E9'}
          onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
        >
          <Upload size={18} style={{ color: '#94A3B8', marginBottom: 4 }} />
          <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Click to upload CSV or Excel</p>
          <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={e => setFile(e.target.files?.[0] || null)} />
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: '#E0F2FE', borderRadius: 8, marginBottom: 10 }}>
          <FileSpreadsheet size={14} style={{ color: '#0EA5E9' }} />
          <span style={{ flex: 1, fontSize: 12, fontWeight: 500, color: '#0F172A' }}>{file.name}</span>
          <button onClick={() => { setFile(null); setResult(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8', padding: 2 }}><X size={14} /></button>
        </div>
      )}

      {file && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
            <div>
              <label style={labelStyle}>Department</label>
              <select className="pf-input" value={dept} onChange={e => setDept(e.target.value)} style={{ fontSize: 12, padding: '7px 10px' }}>
                {deptList.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Min. presence (minutes)</label>
              <input className="pf-input" type="number" min={1} max={480} value={minMin} onChange={e => setMinMin(e.target.value)} onBlur={() => { const n = parseInt(minMin, 10); setMinMin(n > 0 ? String(n) : ''); }} style={{ fontSize: 12, padding: '7px 10px' }} />
            </div>
          </div>

          <button onClick={handleUpload} disabled={uploading} className="pf-btn-primary" style={{ width: '100%', marginTop: 12, fontSize: 13, justifyContent: 'center', opacity: uploading ? 0.7 : 1 }}>
            {uploading ? 'Processing…' : 'Upload & Process'}
          </button>
        </>
      )}

      {result && (
        <div style={{ marginTop: 12, padding: '10px 12px', background: 'var(--bg-surface-2, #F8FAFC)', borderRadius: 8, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
          <strong>{result.matched_interns}</strong> interns matched, <strong>{result.skipped}</strong> skipped (hosts/guests) &middot;
          <strong style={{ color: '#059669' }}> {result.present}</strong> present,
          <strong style={{ color: '#DC2626' }}> {result.absent}</strong> absent &middot;
          Threshold: {result.threshold_minutes} min
        </div>
      )}
    </div>
  );
}


/* ══════════════════════════════════════════════════════════════════
   VENUE LOCATIONS — one-time GPS setup per physical room, used to
   geofence attendance so employees must be on-site to mark present.
   ══════════════════════════════════════════════════════════════════ */
function VenueLocationsPanel() {
  const [open, setOpen]         = useState(false);
  const [locations, setLocations] = useState({}); // venue -> {lat, lng, radius_m, updated_at, updated_by}
  const [radii, setRadii]       = useState({});   // venue -> pending radius input value
  const [capturing, setCapturing] = useState(null);

  const load = async () => {
    try {
      const res = await axios.get('/api/academy/venue-locations');
      const map = {};
      (res.data ?? []).forEach(v => { map[v.venue] = v; });
      setLocations(map);
    } catch { /* silent */ }
  };

  useEffect(() => { if (open) load(); }, [open]);

  const captureLocation = (venue) => {
    if (!navigator.geolocation) { toast.error('Geolocation is not supported by this browser'); return; }
    setCapturing(venue);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await axios.post('/api/academy/venue-locations', {
            venue,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            radius_m: Number(radii[venue]) || locations[venue]?.radius_m || 175,
          });
          toast.success(`Location saved for ${venue}`);
          load();
        } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to save location'); }
        finally { setCapturing(null); }
      },
      () => { toast.error('Could not get your location — check browser location permissions'); setCapturing(null); },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, marginBottom: 24, overflow: 'hidden' }}>
      <div onClick={() => setOpen(p => !p)} style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: '#EDE9FE', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <ShieldCheck size={16} style={{ color: '#7C3AED' }} />
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Venue Locations</p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Set each room's GPS location once to enable location-verified attendance.</p>
        </div>
        <ChevronDown size={16} style={{ color: 'var(--text-muted)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
            Stand inside the room and tap "Capture Here" — your browser's GPS position is saved as that venue's location. Attendance for sessions with location verification enabled will be checked against this.
          </p>
          {VENUES.map(v => {
            const loc = locations[v];
            return (
              <div key={v} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)' }}>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{v}</span>
                {loc ? (
                  <span style={{ fontSize: 11, color: '#059669', fontWeight: 600 }}>Set · {loc.radius_m}m radius</span>
                ) : (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Not configured</span>
                )}
                <input
                  type="number" min={20} max={1000}
                  value={radii[v] ?? loc?.radius_m ?? 175}
                  onChange={e => setRadii(r => ({ ...r, [v]: e.target.value }))}
                  title="Geofence radius (meters)"
                  style={{ width: 64, fontSize: 12, padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border)' }}
                />
                <button onClick={() => captureLocation(v)} disabled={capturing === v}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: '#EDE9FE', color: '#7C3AED', border: 'none', fontSize: 12, fontWeight: 600, cursor: capturing === v ? 'default' : 'pointer', opacity: capturing === v ? 0.6 : 1 }}>
                  <LocateFixed size={12} /> {capturing === v ? 'Capturing…' : 'Capture Here'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


/* ══════════════════════════════════════════════════════════════════
   SESSION CARD
   ══════════════════════════════════════════════════════════════════ */
function SessionCard({ session, onRefresh, deptList }) {
  const [expanded, setExpanded]     = useState(false);
  const [attendance, setAttendance] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // {type, title, message, variant, action}
  const [loadingAtt, setLoadingAtt] = useState(false);
  const [showUpload, setShowUpload] = useState(false);

  const st = STATUS_STYLES[session.status] || STATUS_STYLES.scheduled;
  const isPhysical  = session.session_type === 'physical';
  const isActive    = session.status === 'active';
  const isScheduled = session.status === 'scheduled';
  const isCancelled = session.status === 'cancelled';
  const isPending   = session.status === 'pending_approval';
  const isTraining  = session.session_category !== 'quick_connect';
  const isRejected  = session.status === 'rejected';

  const approveSession = async () => {
    try { await axios.patch(`/api/academy/sessions/${session.id}/approve`); toast.success('Session approved'); onRefresh(); }
    catch (err) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };
  const rejectSession = async () => {
    try { await axios.patch(`/api/academy/sessions/${session.id}/reject`); toast.success('Session rejected'); onRefresh(); setConfirmAction(null); }
    catch (err) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };

  const toggleAttendance = async () => {
    if (expanded) { setExpanded(false); return; }
    setExpanded(true);
    setLoadingAtt(true);
    try {
      const res = await axios.get(`/api/academy/sessions/${session.id}/attendance`);
      setAttendance(res.data);
    } catch { setAttendance([]); }
    finally { setLoadingAtt(false); }
  };

  const startAttendance = async () => {
    try {
      await axios.post(`/api/academy/sessions/${session.id}/start-attendance`);
      toast.success('Attendance started — code is now live');
      onRefresh();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to start'); }
  };

  const endAttendance = async () => {
    try {
      const res = await axios.post(`/api/academy/sessions/${session.id}/end-attendance`);
      toast.success(`Attendance ended — ${res.data.attendance_count} present / ${res.data.total_attendees} total`);
      onRefresh();
    } catch (err) { toast.error(err?.response?.data?.detail || 'Failed to end'); }
  };

  const cancelSession = async () => {
    try { await axios.patch(`/api/academy/sessions/${session.id}/cancel`); toast.success('Session cancelled'); onRefresh(); setConfirmAction(null); }
    catch (err) { toast.error(err?.response?.data?.detail || 'Cancel failed'); }
  };

  const deleteSession = async () => {
    try { await axios.delete(`/api/academy/sessions/${session.id}`); toast.success('Session deleted'); onRefresh(); setConfirmAction(null); }
    catch { toast.error('Delete failed'); }
  };

  return (
    <div style={{
      background: 'var(--bg-surface)',
      border: isActive ? '2px solid #10B981' : isPending ? '2px solid #D97706' : (isCancelled || isRejected) ? '1px solid rgba(220,38,38,0.2)' : '1px solid var(--border)',
      borderRadius: 16, overflow: 'hidden',
      boxShadow: isActive ? '0 0 0 3px rgba(16,185,129,0.12)' : isPending ? '0 0 0 3px rgba(217,119,6,0.1)' : 'var(--shadow-sm)',
      opacity: (isCancelled || isRejected) ? 0.6 : 1,
      transition: 'all 0.2s',
    }}>
      {/* Header */}
      <div style={{ padding: '20px 22px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h4 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {session.title}
            </h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {/* Category badge */}
              <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: isTraining ? '#DBEAFE' : '#FEF3C7', color: isTraining ? '#1D4ED8' : '#92400E' }}>
                {isTraining ? 'Training' : 'Quick Connect'}
              </span>
              {isTraining && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: isPhysical ? '#EDE9FE' : '#E0F2FE', color: isPhysical ? '#7C3AED' : '#0284C7' }}>
                  {isPhysical ? <MapPin size={9} /> : <Monitor size={9} />}
                  {isPhysical ? 'Physical' : 'Online'}
                </span>
              )}
              {session.geofence_enabled && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: '#EDE9FE', color: '#7C3AED' }}>
                  <ShieldCheck size={9} /> Location Verified
                </span>
              )}
              <span style={{ fontSize: 10, fontWeight: 600, padding: '3px 8px', borderRadius: 99, background: '#F1F5F9', color: '#475569' }}>
                {session.department === 'all' ? 'All Depts' : session.department}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: st.bg, color: st.color }}>
                {isActive && <Radio size={9} />}
                {st.label}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {(isScheduled || isActive) && (
              <button onClick={() => setConfirmAction({ type: 'cancel', title: 'Cancel Session?', message: `"${session.title}" will be cancelled and participants will be notified.`, variant: 'warning', action: cancelSession, label: 'Cancel Session' })} title="Cancel session"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#CBD5E1', padding: 4 }}
                onMouseEnter={e => e.currentTarget.style.color = '#F59E0B'}
                onMouseLeave={e => e.currentTarget.style.color = '#CBD5E1'}
              ><Ban size={14} /></button>
            )}
            <button onClick={() => setConfirmAction({ type: 'delete', title: 'Delete Session?', message: `"${session.title}" and all its attendance records will be permanently removed.`, variant: 'danger', action: deleteSession, label: 'Delete' })} title="Delete session"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#CBD5E1', padding: 4 }}
              onMouseEnter={e => e.currentTarget.style.color = '#EF4444'}
              onMouseLeave={e => e.currentTarget.style.color = '#CBD5E1'}
            ><Trash2 size={14} /></button>
          </div>
        </div>

        {/* Purpose */}
        {session.purpose && (
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.5, fontStyle: 'italic' }}>
            "{session.purpose}"
          </p>
        )}

        {/* Created by (for non-admin-created sessions) */}
        {session.created_by_role && session.created_by_role !== 'admin' && (
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
            Requested by <strong style={{ color: 'var(--text-secondary)' }}>{session.created_by_name}</strong> ({session.created_by_role})
          </p>
        )}

        {/* Meta row */}
        <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Calendar size={11} /> {fmtDate(session.scheduled_date)}{session.scheduled_time ? ` · ${fmtTime(session.scheduled_time)}` : ''}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={11} /> {session.duration_minutes}m</span>
          {isTraining && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><UserCheck size={11} /> {session.attendance_count ?? 0}{session.total_attendees ? ` / ${session.total_attendees}` : ''}</span>}
          {session.venue && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={11} /> {session.venue}</span>}
          {session.batches?.length > 0 && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Layers size={11} /> {session.batches.length} batches</span>}
        </div>
      </div>

      {/* Approve/Reject for pending sessions */}
      {isPending && (
        <div style={{ padding: '0 22px 18px', display: 'flex', gap: 10 }}>
          <button onClick={approveSession}
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px 0', borderRadius: 10, background: '#059669', color: '#fff', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <CheckCircle size={14} /> Approve
          </button>
          <button onClick={() => setConfirmAction({ type: 'reject', title: 'Reject Session?', message: `"${session.title}" requested by ${session.created_by_name} will be rejected.`, variant: 'danger', action: rejectSession, label: 'Reject' })}
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px 0', borderRadius: 10, background: '#FEF2F2', color: '#DC2626', border: '1px solid rgba(220,38,38,0.2)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <X size={14} /> Reject
          </button>
        </div>
      )}

      {/* Actions — only for approved, non-cancelled sessions */}
      {!isCancelled && !isPending && !isRejected && isTraining && (() => {
        const isAdminHost = session.created_by_role === 'admin';
        return (
        <div style={{ padding: '0 22px 18px' }}>
          {/* Start attendance — admin can start any session */}
          {isPhysical && isScheduled && (
            <div>
              <button onClick={startAttendance} className="pf-btn-primary" style={{ width: '100%', justifyContent: 'center', fontSize: 13, padding: '10px 0', borderRadius: 10, marginTop: 4 }}>
                <Wifi size={14} /> Start Attendance
              </button>
              {!isAdminHost && (
                <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 6 }}>
                  Hosted by {session.created_by_name}
                </p>
              )}
            </div>
          )}

          {isPhysical && isActive && (
            <LiveCodeWithRoster sessionId={session.id} onEnd={endAttendance} />
          )}

          {!isPhysical && (isScheduled || session.status === 'completed') && (
            <>
              <button onClick={() => setShowUpload(p => !p)} className="pf-btn-secondary" style={{ width: '100%', justifyContent: 'center', fontSize: 13, marginTop: 4 }}>
                <Upload size={14} /> {session.status === 'completed' ? 'Re-upload Teams Excel' : 'Upload Teams Excel'}
              </button>
              {showUpload && <TeamsUpload sessionId={session.id} sessionDept={session.department === 'all' ? 'All Departments' : session.department} onDone={onRefresh} deptList={deptList} />}
            </>
          )}

          {!isActive && (
            <button onClick={toggleAttendance}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px 0', marginTop: 10, background: 'none', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.borderColor = '#0EA5E9'}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
            >
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {expanded ? 'Hide' : 'View'} Attendance ({session.attendance_count ?? 0}{session.total_attendees ? ` / ${session.total_attendees}` : ''})
            </button>
          )}
        </div>
        );
      })()}

      {/* Attendance list (for completed/scheduled - not active, active uses roster) */}
      {expanded && !isActive && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '14px 22px', maxHeight: 260, overflowY: 'auto', background: 'var(--bg-surface-2)' }}>
          {loadingAtt ? (
            <div style={{ textAlign: 'center', padding: 16 }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
          ) : !attendance?.length ? (
            <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', padding: 12 }}>No attendance records</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {attendance.map((a, i) => (
                <div key={a.id || i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: 'var(--bg-surface)', borderRadius: 8, border: '1px solid var(--border)' }}>
                  <div style={{ width: 26, height: 26, borderRadius: '50%', background: a.is_present ? '#ECFDF5' : '#FEF2F2', color: a.is_present ? '#059669' : '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {a.is_present ? <CheckCircle size={12} /> : <X size={12} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.user_name || a.name_from_excel || '—'}</p>
                    {a.source && (
                      <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        via {a.source}
                        {a.distance_m != null && ` · ${Math.round(a.distance_m)}m from venue`}
                        {a.location_unverified && ' · location unverified'}
                      </p>
                    )}
                  </div>
                  {a.duration_minutes != null && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{a.duration_minutes}m</span>}
                  <span style={{ fontSize: 10, fontWeight: 700, color: a.is_present ? '#059669' : '#DC2626', background: a.is_present ? '#ECFDF5' : '#FEF2F2', padding: '2px 7px', borderRadius: 99 }}>
                    {a.is_present ? 'Present' : 'Absent'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {confirmAction && (
        <ConfirmModal
          open
          title={confirmAction.title}
          message={confirmAction.message}
          variant={confirmAction.variant}
          confirmLabel={confirmAction.label}
          onClose={() => setConfirmAction(null)}
          onConfirm={confirmAction.action}
        />
      )}
    </div>
  );
}


/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE
   ══════════════════════════════════════════════════════════════════ */
export default function AdminAcademySessions() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [deptList, setDeptList]  = useState(DEPARTMENTS_FALLBACK);

  // Form
  const [title, setTitle]             = useState('');
  const [type, setType]               = useState('physical');
  const [dept, setDept]               = useState('All Departments');
  const [duration, setDuration]       = useState(60);
  const [schedDate, setSchedDate]     = useState('');
  const [schedTime, setSchedTime]     = useState('10:00');
  const [venue, setVenue]             = useState('');
  const [customVenue, setCustomVenue] = useState('');
  const [batchEnabled, setBatchEnabled] = useState(false);
  const [batchCount, setBatchCount]   = useState(2);
  const [geofenceEnabled, setGeofenceEnabled] = useState(false);
  const [submitting, setSubmitting]   = useState(false);

  const loadedOnce = useRef(false);
  const load = async () => {
    if (!loadedOnce.current) setLoading(true);
    try {
      const res = await axios.get('/api/academy/sessions');
      setSessions(res.data ?? []);
    } catch { /* silent */ }
    finally { setLoading(false); loadedOnce.current = true; }
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);


  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get('/api/departments');
        const deps = res.data?.departments ?? res.data ?? [];
        const names = deps.filter(d => d.is_active !== false).map(d => d.name).sort();
        if (names.length) setDeptList(['All Departments', ...names]);
      } catch { /* silent */ }
    })();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) { toast.error('Session title is required'); return; }

    const selectedVenue = venue === '__custom__' ? customVenue.trim() : (venue || null);

    setSubmitting(true);
    try {
      await axios.post('/api/academy/sessions', {
        title: title.trim(),
        session_type: type,
        department: dept === 'All Departments' ? 'all' : dept,
        duration_minutes: duration,
        scheduled_date: schedDate || null,
        scheduled_time: schedTime || '10:00',
        venue: type === 'physical' ? selectedVenue : null,
        batch_count: batchEnabled ? batchCount : 0,
        geofence_enabled: type === 'physical' ? geofenceEnabled : false,
      });
      toast.success('Session created');
      setTitle(''); setType('physical'); setDept('All Departments');
      setDuration(60); setSchedDate(''); setVenue(''); setCustomVenue('');
      setBatchEnabled(false); setGeofenceEnabled(false); setShowForm(false);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create session');
    } finally { setSubmitting(false); }
  };

  const stats = {
    total: sessions.filter(s => s.status !== 'cancelled').length,
    active: sessions.filter(s => s.status === 'active').length,
    completed: sessions.filter(s => s.status === 'completed').length,
    totalAttendance: sessions.reduce((sum, s) => sum + (s.attendance_count || 0), 0),
  };

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1100, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>Academy Sessions</h1>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Create training sessions, track attendance with live codes or Teams Excel uploads.</p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="pf-btn-secondary" style={{ fontSize: 13 }} onClick={load}><RefreshCw size={13} /> Refresh</button>
            <button className="pf-btn-primary" style={{ fontSize: 13, background: '#0F172A' }} onClick={() => setShowForm(p => !p)}>
              <Plus size={14} /> {showForm ? 'Cancel' : 'Create Session'}
            </button>
          </div>
        </div>

        {/* Stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
          {[
            { label: 'Total Sessions', value: stats.total,           color: '#0EA5E9', bg: '#E0F2FE', icon: Calendar },
            { label: 'Live Now',       value: stats.active,          color: '#059669', bg: '#ECFDF5', icon: Radio },
            { label: 'Completed',      value: stats.completed,       color: '#64748B', bg: '#F1F5F9', icon: CheckCircle },
            { label: 'Total Marked',   value: stats.totalAttendance, color: '#8B5CF6', bg: '#EDE9FE', icon: UserCheck },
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

        <VenueLocationsPanel />

        {/* Create form */}
        {showForm && (
          <form onSubmit={handleCreate} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 28, marginBottom: 24, boxShadow: 'var(--shadow-sm)' }}>
            <p style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 20 }}>New Session</p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Session Title</label>
                <input className="pf-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Python Fundamentals — Batch 1" style={{ fontSize: 13 }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Type</label>
                <div style={{ position: 'relative' }}>
                  <select className="pf-input" value={type} onChange={e => { setType(e.target.value); if (e.target.value === 'online') { setVenue(''); setCustomVenue(''); setGeofenceEnabled(false); } }}
                    style={{ appearance: 'none', paddingRight: 32, cursor: 'pointer', fontSize: 13 }}>
                    <option value="physical">Physical (Code Attendance)</option>
                    <option value="online">Online (Teams Excel)</option>
                  </select>
                  <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Department</label>
                <div style={{ position: 'relative' }}>
                  <select className="pf-input" value={dept} onChange={e => setDept(e.target.value)} style={{ appearance: 'none', paddingRight: 32, cursor: 'pointer', fontSize: 13 }}>
                    {deptList.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Duration</label>
                <div style={{ position: 'relative' }}>
                  <select className="pf-input" value={duration} onChange={e => setDuration(Number(e.target.value))} style={{ appearance: 'none', paddingRight: 32, cursor: 'pointer', fontSize: 13 }}>
                    {DURATION_OPTIONS.map(m => (
                      <option key={m} value={m}>{m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} min`}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Scheduled Date</label>
                <input className="pf-input" type="date" required value={schedDate} onChange={e => setSchedDate(e.target.value)} style={{ fontSize: 13 }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Start Time</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <select className="pf-input" value={(() => { const h = parseInt(schedTime.split(':')[0], 10); return h === 0 ? 12 : h > 12 ? h - 12 : h; })()} onChange={e => {
                      const hr12 = Number(e.target.value);
                      const [, mm] = schedTime.split(':');
                      const curH = parseInt(schedTime.split(':')[0], 10);
                      const isPM = curH >= 12;
                      const h24 = isPM ? (hr12 === 12 ? 12 : hr12 + 12) : (hr12 === 12 ? 0 : hr12);
                      setSchedTime(`${String(h24).padStart(2, '0')}:${mm}`);
                    }} style={{ appearance: 'none', paddingRight: 24, cursor: 'pointer', fontSize: 13, textAlign: 'center' }}>
                      {[12,1,2,3,4,5,6,7,8,9,10,11].map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                    <ChevronDown size={12} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                  </div>
                  <span style={{ display: 'flex', alignItems: 'center', fontWeight: 700, color: 'var(--text-muted)', fontSize: 16 }}>:</span>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <select className="pf-input" value={schedTime.split(':')[1]} onChange={e => {
                      const hh = schedTime.split(':')[0];
                      setSchedTime(`${hh}:${e.target.value}`);
                    }} style={{ appearance: 'none', paddingRight: 24, cursor: 'pointer', fontSize: 13, textAlign: 'center' }}>
                      {['00','05','10','15','20','25','30','35','40','45','50','55'].map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <ChevronDown size={12} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                  </div>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <select className="pf-input" value={parseInt(schedTime.split(':')[0], 10) >= 12 ? 'PM' : 'AM'} onChange={e => {
                      const [hhStr, mm] = schedTime.split(':');
                      let h = parseInt(hhStr, 10);
                      if (e.target.value === 'PM' && h < 12) h += 12;
                      if (e.target.value === 'AM' && h >= 12) h -= 12;
                      setSchedTime(`${String(h).padStart(2, '0')}:${mm}`);
                    }} style={{ appearance: 'none', paddingRight: 24, cursor: 'pointer', fontSize: 13, textAlign: 'center', fontWeight: 600 }}>
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                    <ChevronDown size={12} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Venue — only for physical */}
            {type === 'physical' && (
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                  <MapPin size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />Venue
                </label>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <select className="pf-input" value={venue} onChange={e => { setVenue(e.target.value); setCustomVenue(''); setGeofenceEnabled(false); }}
                      style={{ appearance: 'none', paddingRight: 32, cursor: 'pointer', fontSize: 13 }}>
                      <option value="">Select venue...</option>
                      {VENUES.map(v => <option key={v} value={v}>{v}</option>)}
                      <option value="__custom__">Other (type manually)</option>
                    </select>
                    <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                  </div>
                  {venue === '__custom__' && (
                    <input className="pf-input" value={customVenue} onChange={e => setCustomVenue(e.target.value)}
                      placeholder="Enter venue name" style={{ fontSize: 13, flex: 1 }} />
                  )}
                </div>
              </div>
            )}

            {/* Batch toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, padding: '12px 16px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                <input type="checkbox" checked={batchEnabled} onChange={e => setBatchEnabled(e.target.checked)} style={{ accentColor: '#0EA5E9', width: 16, height: 16 }} />
                <Layers size={14} style={{ color: '#8B5CF6' }} />
                Split into batches
              </label>
              {batchEnabled && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 16 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Count:</span>
                  <input className="pf-input" type="number" min={2} max={5} value={batchCount} onChange={e => setBatchCount(Number(e.target.value))}
                    style={{ width: 60, fontSize: 13, padding: '6px 10px' }} />
                </div>
              )}
            </div>

            {/* Geofence toggle — only for physical sessions with a known venue */}
            {type === 'physical' && venue && venue !== '__custom__' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, padding: '12px 16px', background: 'var(--bg-surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                  <input type="checkbox" checked={geofenceEnabled} onChange={e => setGeofenceEnabled(e.target.checked)} style={{ accentColor: '#7C3AED', width: 16, height: 16 }} />
                  <ShieldCheck size={14} style={{ color: '#7C3AED' }} />
                  Require location verification
                </label>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Employees must be near {venue} to mark attendance. Requires the venue's location to be set below.
                </span>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="pf-btn-primary" disabled={submitting} style={{ fontSize: 13, opacity: submitting ? 0.7 : 1 }}>
                {submitting ? 'Creating…' : 'Create Session'}
              </button>
              <button type="button" className="pf-btn-secondary" onClick={() => setShowForm(false)} style={{ fontSize: 13 }}>Cancel</button>
            </div>
          </form>
        )}

        {/* Sessions grid */}
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><div className="pf-spinner" /></div>
        ) : sessions.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '60px 20px', background: 'var(--bg-surface)', borderRadius: 16, border: '1px solid var(--border)' }}>
            <Calendar size={40} style={{ color: '#CBD5E1', marginBottom: 12 }} />
            <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)' }}>No sessions yet</p>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>Create your first academy session to start tracking attendance.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 16, alignItems: 'start' }}>
            {sessions.map(s => <SessionCard key={s.id} session={s} onRefresh={load} deptList={deptList} />)}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
