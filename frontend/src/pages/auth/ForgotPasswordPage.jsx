import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Lock, KeyRound, AlertCircle, Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';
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

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { forgotPassword, resetPasswordWithOtp } = useAuth();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [loading, setLoading] = useState(false);

  const sendCode = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setDevOtp('');
    if (!email.trim()) { setError('Enter your Relanto email'); return; }
    setLoading(true);
    const result = await forgotPassword(email.trim());
    setLoading(false);
    if (!result.success) { setError(result.error); return; }
    setDevOtp(result.data?.dev_otp || '');
    setInfo(
      result.data?.dev_otp
        ? 'Email sending is not configured yet — use the local test code below.'
        : 'If an account exists, a verification code was sent to your Microsoft Outlook inbox.'
    );
    setStep(2);
  };

  const submitReset = async (e) => {
    e.preventDefault();
    setError('');
    if (!otp.trim() || otp.trim().length < 6) { setError('Enter the 6-digit code from your email'); return; }
    if (password.length < 8) { setError('New password must be at least 8 characters'); return; }
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setLoading(true);
    const result = await resetPasswordWithOtp({ email: email.trim(), otp: otp.trim(), newPassword: password });
    setLoading(false);
    if (!result.success) { setError(result.error); return; }
    setStep(3);
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-surface)', fontFamily: 'var(--font-body)', padding: 24,
    }}>
      <div style={{ width: '100%', maxWidth: 400, animation: 'pf-fade-up 0.35s ease both' }}>
        <Link to="/login" style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12,
          color: 'var(--text-muted)', textDecoration: 'none', marginBottom: 24,
        }}>
          <ArrowLeft size={14} /> Back to sign in
        </Link>

        <h1 style={{
          fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700,
          color: 'var(--text-primary)', marginBottom: 6, letterSpacing: '-0.03em',
        }}>
          {step === 3 ? 'Password updated' : 'Reset password'}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 24 }}>
          {step === 1 && 'We will email a one-time code to your Relanto mailbox.'}
          {step === 2 && `Enter the code sent to ${email}.`}
          {step === 3 && 'You can now sign in with your new password.'}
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

        {info && step === 2 && (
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

        {step === 1 && (
          <form onSubmit={sendCode} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>
                Relanto email
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', display: 'flex' }}>
                  <MicrosoftLogo size={14} />
                </span>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="you@relanto.ai" disabled={loading}
                  style={inputStyle} onFocus={handleFocus} onBlur={handleBlur} />
              </div>
            </div>
            <button type="submit" disabled={loading} className="pf-btn pf-btn-primary" style={{ width: '100%', justifyContent: 'center', padding: 10, gap: 8 }}>
              {loading
                ? <><Loader2 size={14} className="spin" /> Sending…</>
                : <><MicrosoftLogo size={14} /> Send Outlook code</>}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submitReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Code</label>
              <div style={{ position: 'relative' }}>
                <KeyRound size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit code" disabled={loading} inputMode="numeric"
                  style={{ ...inputStyle, letterSpacing: '0.2em', fontWeight: 600 }}
                  onFocus={handleFocus} onBlur={handleBlur} />
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>New password</label>
              <div style={{ position: 'relative' }}>
                <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="At least 8 characters" disabled={loading}
                  style={inputStyle} onFocus={handleFocus} onBlur={handleBlur} />
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Confirm password</label>
              <div style={{ position: 'relative' }}>
                <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)}
                  placeholder="Repeat new password" disabled={loading}
                  style={inputStyle} onFocus={handleFocus} onBlur={handleBlur} />
              </div>
            </div>
            <button type="submit" disabled={loading} className="pf-btn pf-btn-primary" style={{ width: '100%', justifyContent: 'center', padding: 10 }}>
              {loading ? <><Loader2 size={14} className="spin" /> Updating…</> : 'Update password'}
            </button>
            <button type="button" disabled={loading} onClick={sendCode}
              style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: 12, cursor: 'pointer' }}>
              Resend code
            </button>
          </form>
        )}

        {step === 3 && (
          <div>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px',
              background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.2)',
              borderRadius: 'var(--radius-md)', marginBottom: 20, color: 'var(--green)', fontSize: 13,
            }}>
              <CheckCircle2 size={16} /> Password changed successfully.
            </div>
            <button type="button" className="pf-btn pf-btn-primary" style={{ width: '100%', justifyContent: 'center', padding: 10 }}
              onClick={() => navigate('/login')}>
              Go to sign in
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
