import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Lock, KeyRound, AlertCircle, Loader2, ShieldCheck, LogOut } from 'lucide-react';
import MicrosoftLogo from '../../components/auth/MicrosoftLogo';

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
};

const handleFocus = e => {
  e.target.style.borderColor = 'var(--accent)';
  e.target.style.boxShadow = '0 0 0 3px rgba(37,99,235,0.08)';
};
const handleBlur = e => {
  e.target.style.borderColor = 'var(--border-md)';
  e.target.style.boxShadow = 'none';
};

export default function ChangePasswordPage() {
  const navigate = useNavigate();
  const {
    user, mustChangePassword, logout,
    requestPasswordOtp, changePasswordWithOtp,
  } = useAuth();

  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [loading, setLoading] = useState(false);

  const sendCode = async () => {
    setError('');
    setInfo('');
    setDevOtp('');
    setLoading(true);
    const result = await requestPasswordOtp();
    setLoading(false);
    if (!result.success) { setError(result.error); return; }
    setOtpSent(true);
    // Shown only while Microsoft Graph is not configured (EMAIL_DEV_MODE).
    setDevOtp(result.data?.dev_otp || '');
    setInfo(
      result.data?.dev_otp
        ? 'Email sending is not configured yet — use the local test code below.'
        : 'Check your Microsoft Outlook inbox for the verification code.'
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!otpSent) { setError('Request a verification code first'); return; }
    if (!otp.trim() || otp.trim().length < 6) { setError('Enter the 6-digit code from your email'); return; }
    if (password.length < 8) { setError('New password must be at least 8 characters'); return; }
    if (password !== confirm) { setError('Passwords do not match'); return; }

    setLoading(true);
    const result = await changePasswordWithOtp({
      otp: otp.trim(),
      newPassword: password,
      currentPassword: mustChangePassword ? undefined : (currentPassword || undefined),
    });
    setLoading(false);
    if (!result.success) { setError(result.error); return; }

    if (user?.role === 'admin') navigate('/admin', { replace: true });
    else if (user?.role === 'manager') navigate('/admin/manager', { replace: true });
    else navigate('/dashboard', { replace: true });
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-surface)', fontFamily: 'var(--font-body)', padding: 24,
    }}>
      <div style={{ width: '100%', maxWidth: 420, animation: 'pf-fade-up 0.35s ease both' }}>
        <div style={{
          width: 44, height: 44, borderRadius: 'var(--radius-md)',
          background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18,
        }}>
          <ShieldCheck size={20} style={{ color: 'var(--accent)' }} />
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700,
          color: 'var(--text-primary)', marginBottom: 6, letterSpacing: '-0.03em',
        }}>
          {mustChangePassword ? 'Set your new password' : 'Change password'}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8, lineHeight: 1.5 }}>
          {mustChangePassword
            ? 'For security, confirm the change with a one-time code sent to your Microsoft Outlook mailbox.'
            : 'We will email a one-time code via Microsoft 365 to approve this password change.'}
        </p>
        <p style={{
          fontSize: 12, color: 'var(--text-muted)', marginBottom: 22,
          display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
        }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border-md)',
            background: 'var(--bg-surface-2)',
          }}>
            <MicrosoftLogo size={12} /> Microsoft 365
          </span>
          Signed in as <strong style={{ color: 'var(--text-secondary)' }}>{user?.email}</strong>
        </p>

        {error && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
            background: 'var(--red-light)', border: '1px solid rgba(220,38,38,0.15)',
            borderRadius: 'var(--radius-md)', marginBottom: 16, color: 'var(--red)', fontSize: 13,
          }}>
            <AlertCircle size={14} /> {error}
          </div>
        )}

        {info && (
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 14px',
            background: 'rgba(37,99,235,0.06)', border: '1px solid rgba(37,99,235,0.15)',
            borderRadius: 'var(--radius-md)', marginBottom: 16, color: 'var(--accent)', fontSize: 13,
          }}>
            <MicrosoftLogo size={16} style={{ marginTop: 1, flexShrink: 0 }} />
            <span>
              {info}
              {devOtp && (
                <span style={{ display: 'block', marginTop: 8 }}>
                  <span style={{ fontSize: 11, opacity: 0.8 }}>Local test code</span>
                  <span style={{ display: 'block', marginTop: 2, fontFamily: 'monospace', fontWeight: 700, fontSize: 20, letterSpacing: '0.2em' }}>
                    {devOtp}
                  </span>
                </span>
              )}
            </span>
          </div>
        )}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!mustChangePassword && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>
                Current password (optional with OTP)
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="Current password" disabled={loading}
                  style={inputStyle} onFocus={handleFocus} onBlur={handleBlur} />
              </div>
            </div>
          )}

          <button type="button" onClick={sendCode} disabled={loading}
            className="pf-btn" style={{
              width: '100%', justifyContent: 'center', padding: 10,
              background: 'var(--bg-surface-2)', border: '1px solid var(--border-md)',
              color: 'var(--text-primary)',
            }}>
            {loading && !otpSent
              ? <><Loader2 size={14} className="spin" /> Sending…</>
              : <><MicrosoftLogo size={14} /> {otpSent ? 'Resend Outlook code' : 'Send code to Outlook'}</>}
          </button>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>
              Verification code
            </label>
            <div style={{ position: 'relative' }}>
              <KeyRound size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code" disabled={loading || !otpSent} inputMode="numeric"
                style={{ ...inputStyle, letterSpacing: '0.2em', fontWeight: 600 }}
                onFocus={handleFocus} onBlur={handleBlur} />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>
              New password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder="At least 8 characters" disabled={loading}
                style={inputStyle} onFocus={handleFocus} onBlur={handleBlur} />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>
              Confirm new password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)}
                placeholder="Repeat new password" disabled={loading}
                style={inputStyle} onFocus={handleFocus} onBlur={handleBlur} />
            </div>
          </div>

          <button type="submit" disabled={loading || !otpSent} className="pf-btn pf-btn-primary"
            style={{ width: '100%', justifyContent: 'center', padding: 10, opacity: otpSent ? 1 : 0.6 }}>
            {loading && otpSent
              ? <><Loader2 size={14} className="spin" /> Saving…</>
              : 'Confirm password change'}
          </button>
        </form>

        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {!mustChangePassword ? (
            <Link to="/profile" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none' }}>
              Cancel
            </Link>
          ) : <span />}
          <button type="button" onClick={() => logout()}
            style={{
              background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12,
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
            }}>
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
