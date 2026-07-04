import { useEffect, useRef } from 'react';
import { AlertTriangle, Trash2, X, LogOut, CheckCircle } from 'lucide-react';

const VARIANTS = {
  danger:  { icon: Trash2,        iconColor: '#DC2626', confirmBg: '#DC2626', confirmHover: '#B91C1C', confirmText: '#fff' },
  warning: { icon: AlertTriangle,  iconColor: '#D97706', confirmBg: '#D97706', confirmHover: '#B45309', confirmText: '#fff' },
  exit:    { icon: LogOut,         iconColor: '#DC2626', confirmBg: '#DC2626', confirmHover: '#B91C1C', confirmText: '#fff' },
  confirm: { icon: CheckCircle,    iconColor: '#059669', confirmBg: '#059669', confirmHover: '#047857', confirmText: '#fff' },
};

export default function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
}) {
  const confirmRef = useRef(null);
  const v = VARIANTS[variant] || VARIANTS.danger;
  const Icon = v.icon;

  useEffect(() => {
    if (open) confirmRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 20,
    }} onClick={onClose}>

      <div onClick={e => e.stopPropagation()} style={{
        position: 'relative',
        background: 'var(--bg-surface, #fff)',
        borderRadius: 12,
        display: 'inline-flex',
        flexDirection: 'column',
        maxWidth: 340,
        boxShadow: '0 16px 32px rgba(0,0,0,0.2)',
        animation: 'confirmSlideUp 0.15s ease-out',
        outline: 'none',
        border: 'none',
        padding: '16px 18px',
      }}>
        <button onClick={onClose} style={{
          position: 'absolute', top: 8, right: 8,
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--text-muted, #94A3B8)', padding: 2, borderRadius: 4,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          outline: 'none',
        }}
          onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary, #0F172A)'}
          onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted, #94A3B8)'}
        >
          <X size={14} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Icon size={16} style={{ color: v.iconColor, flexShrink: 0 }} />
          <h3 style={{
            fontFamily: 'var(--font-display, inherit)',
            fontSize: 14, fontWeight: 700,
            color: 'var(--text-primary, #0F172A)',
            margin: 0,
          }}>{title}</h3>
        </div>

        {message && (
          <p style={{
            fontSize: 12, color: 'var(--text-secondary, #64748B)',
            lineHeight: 1.5, margin: '0 0 12px 24px',
          }}>{message}</p>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button onClick={onClose} style={{
            padding: '6px 14px', borderRadius: 7,
            border: '1px solid var(--border, #E2E8F0)',
            background: 'var(--bg-surface, #fff)',
            color: 'var(--text-secondary, #475569)',
            fontSize: 12, fontWeight: 600, cursor: 'pointer',
            fontFamily: 'var(--font-body, inherit)',
            outline: 'none',
            transition: 'all 0.15s',
          }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-surface-2, #F8FAFC)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-surface, #fff)'; }}
          >{cancelLabel}</button>

          <button ref={confirmRef} onClick={onConfirm} disabled={loading} style={{
            padding: '6px 14px', borderRadius: 7,
            border: 'none',
            background: v.confirmBg, color: v.confirmText,
            fontSize: 12, fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
            fontFamily: 'var(--font-body, inherit)',
            outline: 'none',
            transition: 'all 0.15s',
          }}
            onMouseEnter={e => { if (!loading) e.currentTarget.style.background = v.confirmHover; }}
            onMouseLeave={e => { e.currentTarget.style.background = v.confirmBg; }}
          >{loading ? 'Please wait…' : confirmLabel}</button>
        </div>
      </div>

      <style>{`
        @keyframes confirmSlideUp {
          from { opacity: 0; transform: translateY(8px) scale(0.98); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}
