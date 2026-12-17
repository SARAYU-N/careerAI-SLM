import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Lock, AlertCircle, Loader2, Eye, EyeOff, ArrowRight, Shield, Brain, Mic } from 'lucide-react';
import MicrosoftLogo from '../../components/auth/MicrosoftLogo';

const features = [
  { icon: Brain,  text: "AI-powered resume analysis & skill gap detection" },
  { icon: Mic,    text: "Voice-enabled mock interviews with real-time feedback" },
  { icon: Shield, text: "Enterprise admin dashboards & team analytics" },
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

export const LoginPage = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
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
      if (result.must_change_password) {
        navigate('/change-password', { replace: true });
      } else if (result.role === 'admin') {
        navigate('/admin');
      } else if (result.role === 'manager') {
        navigate('/admin/manager');
      } else {
        navigate('/dashboard');
      }
    } else {
      setError(result.error || 'Login failed');
    }
    setLoading(false);
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      fontFamily: 'var(--font-body)',
    }}>
      {/* ── Left panel ── */}
      <div style={{
        width: '44%',
        background: '#09090B',
        display: 'flex', flexDirection: 'column', justifyContent: 'center',
        padding: '56px 52px', position: 'relative', overflow: 'hidden',
      }}>
        <MeetingRoomBg />
        <div style={{
          position: 'absolute', inset: 0, zIndex: 1,
          background: 'linear-gradient(160deg, rgba(9,9,11,0.88) 0%, rgba(9,9,11,0.72) 50%, rgba(9,9,11,0.60) 100%)',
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
            <span style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 22,
              color: '#FAFAFA',
              letterSpacing: '-0.03em',
            }}>
            CareerAI
          </span>
        </div>

          <p style={{ fontSize: 10, color: '#3B82F6', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 10 }}>
            Workforce Intelligence Platform
          </p>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, color: '#FAFAFA', lineHeight: 1.15, marginBottom: 14, letterSpacing: '-0.035em' }}>
            Accelerate your career growth with AI
          </h1>
          <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.5, marginBottom: 40, maxWidth: 340, letterSpacing: '-0.006em' }}>
            Resume analysis, AI interviews, adaptive assessments, and enterprise skill tracking — all in one platform.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, animation: `pf-fade-up 0.35s ease ${0.08 + i * 0.08}s both` }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 'var(--radius-sm)',
                    background: 'rgba(59,130,246,0.10)', border: '1px solid rgba(59,130,246,0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>
                    <Icon size={14} style={{ color: '#60A5FA' }} />
                  </div>
                  <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.4, letterSpacing: '-0.006em' }}>{f.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Right panel ── */}
      <div style={{
        flex: 1,
        background: 'var(--bg-surface)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '40px 48px',
      }}>
        <div style={{ width: '100%', maxWidth: 380, animation: 'pf-fade-up 0.35s ease both' }}>

          <div style={{ marginBottom: 32 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6, letterSpacing: '-0.03em' }}>
              Welcome back
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', letterSpacing: '-0.006em', marginBottom: 14 }}>
              Sign in to your CareerAI account.
            </p>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '6px 10px', borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-md)', background: 'var(--bg-surface-2)',
            }}>
              <MicrosoftLogo size={16} />
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
                Secured with Microsoft
              </span>
            </div>
          </div>

          {error && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 14px',
              background: 'var(--red-light)', border: '1px solid rgba(220,38,38,0.15)',
              borderRadius: 'var(--radius-md)', marginBottom: 16,
              color: 'var(--red)', fontSize: 13,
              animation: 'pf-scale-in 0.2s ease both',
            }}>
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>
                Email Address
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', display: 'flex', pointerEvents: 'none' }}>
                  <MicrosoftLogo size={14} />
                </span>
                <input id="login-email" type="email"
                  value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com" disabled={loading}
                  style={inputStyle}
                  onFocus={handleFocus} onBlur={handleBlur}
                />
              </div>
            </div>

            <div>
              <div style={{ marginBottom: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>Password</label>
                <Link to="/forgot-password" style={{ fontSize: 12, color: 'var(--accent)', textDecoration: 'none' }}>
                  Forgot password?
                </Link>
              </div>
              <div style={{ position: 'relative' }}>
                <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input id="login-password" type={showPwd ? 'text' : 'password'}
                  value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••" disabled={loading}
                  style={{ ...inputStyle, paddingRight: 40 }}
                  onFocus={handleFocus} onBlur={handleBlur}
                />
                <button type="button" onClick={() => setShowPwd(!showPwd)}
                  style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                  {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input id="remember" type="checkbox" disabled={loading}
                style={{ width: 14, height: 14, accentColor: 'var(--accent)' }} />
              <label htmlFor="remember" style={{ fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                Keep me signed in
              </label>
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
                : <>Sign In <ArrowRight size={14} /></>}
            </button>
          </form>

          <p style={{ marginTop: 20, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
            Don't have an account?{' '}
            <span style={{ color: 'var(--text-secondary)' }}>Contact your administrator.</span>
          </p>

          <div style={{ marginTop: 12, textAlign: 'center' }}>
            <Link to="/admin/login" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, transition: 'color 0.12s' }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}>
              Administrator? Use Admin Portal →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
