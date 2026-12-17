import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Mail, Lock, AlertCircle, Loader2, Eye, EyeOff, Shield, ArrowRight, BarChart2, Users, ClipboardList } from 'lucide-react';

const FEATURES = [
  { icon: BarChart2,     text: 'Real-time employee performance analytics' },
  { icon: Users,         text: 'Full user management — create, deactivate, monitor' },
  { icon: ClipboardList, text: 'Assign and track AI assessments across teams' },
];

const MeetingRoomBg = () => (
  <div style={{
    position: 'absolute', inset: 0,
    background: '#09090B',
    backgroundImage: 'url(/meeting_room.webp)',
    backgroundSize: 'cover',
    backgroundPosition: 'center top',
    filter: 'blur(3px)',
    transform: 'scale(1.06)',
  }} />
);

const inputStyle = {
  width: '100%',
  padding: '9px 12px 9px 36px',
  border: '1px solid var(--border-md)',
  borderRadius: 'var(--radius-md)',
  fontFamily: 'var(--font-body)',
  fontSize: 13,
  color: 'var(--text-primary)',
  background: 'var(--bg-surface-2)',
  outline: 'none',
  letterSpacing: '-0.006em',
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
};

const handleFocus = e => {
  e.target.style.borderColor = 'var(--accent)';
  e.target.style.boxShadow = '0 0 0 3px rgba(37,99,235,0.08)';
};
const handleBlur = e => {
  e.target.style.borderColor = 'var(--border-md)';
  e.target.style.boxShadow = 'none';
};

export default function AdminLoginPage() {
  const navigate  = useNavigate();
  const { login, logout } = useAuth();
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const [showPwd,  setShowPwd]  = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) { setError('Please fill in all fields'); return; }
    setLoading(true);

    const result = await login(email, password);
    if (result.success) {
      const stored = (() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } })();
      if (stored?.role !== 'admin') {
        await logout();
        setError('This portal is for administrators only. Please use the employee login.');
        setLoading(false);
        return;
      }
      if (result.must_change_password) {
        navigate('/change-password', { replace: true });
      } else {
        navigate('/admin');
      }
    } else {
      setError(result.error || 'Login failed');
    }
    setLoading(false);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', fontFamily: 'var(--font-body)' }}>

      {/* ── Left panel ── */}
      <div style={{
        width: '42%',
        background: '#09090B',
        display: 'flex', flexDirection: 'column', justifyContent: 'center',
        padding: '56px 52px', position: 'relative', overflow: 'hidden',
      }}>
        <MeetingRoomBg />
        <div style={{
          position: 'absolute', inset: 0, zIndex: 1,
          background: 'linear-gradient(160deg, rgba(9,9,11,0.90) 0%, rgba(9,9,11,0.75) 50%, rgba(9,9,11,0.65) 100%)',
        }} />

        <div style={{ position: 'relative', zIndex: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 48 }}>
              <img
                src="/careerai-logo.png"
                alt="CareerAI"
                style={{
                  width: 44,
                  height: 44,
                  objectFit: 'contain',
                  flexShrink: 0,
                }}
              />
              <div>
                <span style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  fontSize: 22,
                  color: '#FAFAFA',
                  letterSpacing: '-0.03em',
                }}>
                  CareerAI
                </span>
                <p style={{
                  fontSize: 10,
                  color: 'rgba(255,255,255,0.30)',
                  marginTop: 1,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  fontWeight: 500,
                }}>
                  Admin Portal
                </p>
              </div>
            </div>

          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, color: '#FAFAFA', lineHeight: 1.15, marginBottom: 12, letterSpacing: '-0.035em' }}>
            Administration Panel
          </h1>
          <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.40)', lineHeight: 1.5, marginBottom: 40, maxWidth: 320, letterSpacing: '-0.006em' }}>
            Restricted access. This portal is for administrators only. Employee logins use a separate login page.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 'var(--radius-sm)',
                    background: 'rgba(59,130,246,0.10)', border: '1px solid rgba(59,130,246,0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>
                    <Icon size={14} style={{ color: '#60A5FA' }} />
                  </div>
                  <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.50)', lineHeight: 1.4, letterSpacing: '-0.006em' }}>{f.text}</span>
                </div>
              );
            })}
          </div>

          <div style={{
            marginTop: 40, display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 14px',
            background: 'rgba(239,68,68,0.06)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid rgba(239,68,68,0.12)',
          }}>
            <AlertCircle size={12} style={{ color: '#F87171', flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.40)', letterSpacing: '-0.006em' }}>
              Unauthorized access attempts are logged and monitored.
            </span>
          </div>
        </div>
      </div>

      {/* ── Right panel ── */}
      <div style={{ flex: 1, background: 'var(--bg-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 48px' }}>
        <div style={{ width: '100%', maxWidth: 380, animation: 'pf-fade-up 0.35s ease both' }}>

          <div style={{ marginBottom: 32 }}>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              background: 'var(--accent-light)', color: 'var(--accent)',
              fontSize: 10, fontWeight: 600,
              padding: '3px 10px', borderRadius: 'var(--radius-sm)',
              letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 12,
            }}>
              <Shield size={10} /> Admin Access
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6, letterSpacing: '-0.03em' }}>
              Sign in as Administrator
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', letterSpacing: '-0.006em' }}>Restricted portal — admin credentials required.</p>
          </div>

          {error && (
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 8,
              padding: '10px 14px',
              background: 'var(--red-light)', border: '1px solid rgba(220,38,38,0.15)',
              borderRadius: 'var(--radius-md)', marginBottom: 16,
              color: 'var(--red)', fontSize: 13,
            }}>
              <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Admin Email</label>
              <div style={{ position: 'relative' }}>
                <Mail size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="admin@example.com" disabled={loading}
                  style={inputStyle}
                  onFocus={handleFocus} onBlur={handleBlur}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Password</label>
              <div style={{ position: 'relative' }}>
                <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input type={showPwd ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••" disabled={loading}
                  style={{ ...inputStyle, paddingRight: 40 }}
                  onFocus={handleFocus} onBlur={handleBlur}
                />
                <button type="button" onClick={() => setShowPwd(!showPwd)}
                  style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
                  {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                padding: '10px', marginTop: 2,
                background: loading ? 'var(--text-muted)' : 'var(--accent)',
                color: '#fff',
                border: 'none', borderRadius: 'var(--radius-md)',
                fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 500,
                letterSpacing: '-0.006em',
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'opacity 0.15s ease',
              }}
              onMouseEnter={e => { if (!loading) e.currentTarget.style.opacity = '0.85'; }}
              onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
            >
              {loading
                ? <><Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> Signing in…</>
                : <>Sign In to Admin <ArrowRight size={14} /></>}
            </button>
          </form>

          <div style={{ marginTop: 24, textAlign: 'center' }}>
            <Link to="/login" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, transition: 'color 0.12s' }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}>
              ← Employee Login
            </Link>
          </div>
          <p style={{ marginTop: 16, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
            Unauthorized access attempts are logged and monitored.
          </p>
        </div>
      </div>
    </div>
  );
}
