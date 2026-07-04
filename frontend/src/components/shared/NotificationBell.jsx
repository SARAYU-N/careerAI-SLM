import { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import {
  Bell, CheckCheck, ClipboardList, Trophy, BookOpen,
  Map, AlertCircle, X, ExternalLink,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/* ── icon & color per notification type ── */
const TYPE_META = {
  exam_assigned:              { icon: ClipboardList, color: '#3B82F6', bg: '#EFF6FF' },
  exam_reminder:              { icon: ClipboardList, color: '#F59E0B', bg: '#FFFBEB' },
  assessment_completed:       { icon: Trophy,        color: '#059669', bg: '#ECFDF5' },
  resume_reminder:            { icon: BookOpen,      color: '#8B5CF6', bg: '#EDE9FE' },
  readiness_warn:             { icon: BookOpen,      color: '#8B5CF6', bg: '#EDE9FE' },
  roadmap_reminder:           { icon: Map,           color: '#06B6D4', bg: '#ECFEFF' },
  roadmap_completed:          { icon: Trophy,        color: '#059669', bg: '#ECFDF5' },
  roadmap_stagnation_reminder:{ icon: Map,           color: '#F59E0B', bg: '#FFFBEB' },
  low_score_alert:            { icon: AlertCircle,   color: '#EF4444', bg: '#FEF2F2' },
  readiness_drop_alert:       { icon: AlertCircle,   color: '#EF4444', bg: '#FEF2F2' },
  readiness_improvement:      { icon: Trophy,        color: '#059669', bg: '#ECFDF5' },
  project_ready_milestone:    { icon: Trophy,        color: '#059669', bg: '#ECFDF5' },
  project_assigned:           { icon: ClipboardList, color: '#3B82F6', bg: '#EFF6FF' },
  auto_staffed:               { icon: ClipboardList, color: '#3B82F6', bg: '#EFF6FF' },
  interview_completed:        { icon: Trophy,        color: '#059669', bg: '#ECFDF5' },
  task_assigned:              { icon: ClipboardList, color: '#6366F1', bg: '#EEF2FF' },
  learning_overdue:           { icon: Map,           color: '#EF4444', bg: '#FEF2F2' },
  staffing_gap_alert:         { icon: AlertCircle,   color: '#F59E0B', bg: '#FFFBEB' },
  bench_duration_alert:       { icon: AlertCircle,   color: '#F59E0B', bg: '#FFFBEB' },
  admin_message:              { icon: Bell,          color: '#64748B', bg: '#F1F5F9' },
};

const fmtTime = ts => {
  if (!ts) return '';
  try {
    const diff = (Date.now() - new Date(ts).getTime()) / 1000;
    if (diff < 60)  return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch { return ''; }
};

export default function NotificationBell() {
  const [open,        setOpen]        = useState(false);
  const [notifs,      setNotifs]      = useState([]);
  const [unread,      setUnread]      = useState(0);
  const [loading,     setLoading]     = useState(false);
  const panelRef  = useRef(null);
  const navigate  = useNavigate();

  const fetchNotifs = useCallback(async () => {
    // Don't fire if we have no token — avoids 403 during logout/login transitions
    if (!localStorage.getItem('access_token')) return;
    try {
      const res = await axios.get('/api/notifications');
      const data = res.data || [];
      setNotifs(data);
      setUnread(data.filter(n => !n.read).length);
    } catch { /* silently fail */ }
  }, []);

  /* fetch on mount + every 30s */
  useEffect(() => {
    fetchNotifs();
    const id = setInterval(fetchNotifs, 30_000);
    return () => clearInterval(id);
  }, [fetchNotifs]);

  /* close on outside click */
  useEffect(() => {
    if (!open) return;
    const handler = e => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const markRead = async id => {
    try {
      await axios.patch(`/api/notifications/${id}/read`);
      setNotifs(p => p.map(n => n.id === id ? { ...n, read: true } : n));
      setUnread(p => Math.max(0, p - 1));
    } catch {}
  };

  const markAllRead = async () => {
    setLoading(true);
    try {
      await axios.patch('/api/notifications/read-all/mark');
      setNotifs(p => p.map(n => ({ ...n, read: true })));
      setUnread(0);
    } catch {}
    setLoading(false);
  };

  const handleNotifClick = async notif => {
    if (!notif.read) await markRead(notif.id);
    setOpen(false);
    // Prefer action_url from the notification, fall back to type-based routing
    if (notif.action_url) {
      navigate(notif.action_url);
    } else if (notif.type === 'exam_assigned' || notif.type === 'exam_reminder') {
      navigate('/exams');
    } else if (notif.type === 'resume_reminder' || notif.type === 'readiness_warn') {
      navigate('/resume/upload');
    } else if (notif.type === 'roadmap_reminder' || notif.type === 'roadmap_stagnation_reminder') {
      navigate('/resume/recommendations');
    } else if (notif.type === 'assessment_completed' || notif.type === 'interview_completed') {
      navigate('/dashboard');
    }
  };

  return (
    <div ref={panelRef} style={{ position: 'relative' }}>
      {/* Bell button */}
      <button
        onClick={() => setOpen(o => !o)}
        title="Notifications"
        style={{
          position: 'relative', width: 36, height: 36,
          borderRadius: 'var(--radius-md)',
          background: open ? 'var(--accent-light)' : 'transparent',
          border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: open ? 'var(--accent)' : 'var(--text-secondary)',
          transition: 'all 0.18s ease',
        }}
        onMouseEnter={e => { if (!open) e.currentTarget.style.background = 'var(--bg-surface-2)'; }}
        onMouseLeave={e => { if (!open) e.currentTarget.style.background = 'transparent'; }}
      >
        <Bell size={16} strokeWidth={open ? 2.2 : 1.8} />
        {unread > 0 && (
          <span style={{
            position: 'absolute', top: 4, right: 4,
            width: 16, height: 16, borderRadius: '50%',
            background: '#EF4444', color: '#fff',
            fontSize: 9, fontWeight: 800,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '2px solid var(--bg-surface)',
            lineHeight: 1,
          }}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {open && (
        <div style={{
          position: 'absolute', bottom: 'calc(100% + 8px)', left: '50%',
          transform: 'translateX(-50%)',
          width: 320, maxHeight: 480,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-lg)',
          overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
          animation: 'pf-scale-in 0.18s ease both',
          zIndex: 200,
        }}>
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0,
          }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
              Notifications {unread > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: '#EF4444', marginLeft: 4 }}>({unread} new)</span>}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {unread > 0 && (
                <button onClick={markAllRead} disabled={loading} title="Mark all read" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '3px 6px', borderRadius: 6, fontFamily: 'var(--font-body)' }}>
                  <CheckCheck size={13} />All read
                </button>
              )}
              <button onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 3, borderRadius: 6 }}>
                <X size={13} />
              </button>
            </div>
          </div>

          {/* List */}
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {notifs.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center' }}>
                <Bell size={28} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>No notifications yet</p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>You'll see exam assignments and updates here.</p>
              </div>
            ) : notifs.map(n => {
              const meta = TYPE_META[n.type] || TYPE_META.admin_message;
              const Icon = meta.icon;
              return (
                <div
                  key={n.id}
                  onClick={() => handleNotifClick(n)}
                  style={{
                    display: 'flex', gap: 12, padding: '12px 16px',
                    background: n.read ? 'transparent' : 'var(--accent-light)',
                    borderBottom: '1px solid var(--border)',
                    cursor: 'pointer', transition: 'background 0.15s ease',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                  onMouseLeave={e => e.currentTarget.style.background = n.read ? 'transparent' : 'var(--accent-light)'}
                >
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: meta.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={14} style={{ color: meta.color }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 12, fontWeight: n.read ? 500 : 700, color: 'var(--text-primary)', marginBottom: 2, lineHeight: 1.4 }}>{n.title}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.message}</p>
                    <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{fmtTime(n.created_at)}</p>
                  </div>
                  {!n.read && (
                    <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)', flexShrink: 0, marginTop: 4 }} />
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer */}
          {notifs.length > 0 && (
            <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
              <button onClick={() => setOpen(false)} style={{ width: '100%', padding: '7px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: 'all 0.15s ease' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <ExternalLink size={11} />View all
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
