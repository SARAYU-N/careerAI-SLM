import React from 'react';

export default function EmptyState({ icon: Icon, title, description, action, actionLabel, color = 'var(--accent)', size = 'md' }) {
  const sizes = {
    sm: { pad: '32px 16px', iconBox: 40, iconSize: 18, titleSize: 14, descSize: 12 },
    md: { pad: '52px 24px', iconBox: 56, iconSize: 24, titleSize: 16, descSize: 13 },
    lg: { pad: '72px 32px', iconBox: 64, iconSize: 28, titleSize: 18, descSize: 14 },
  };
  const s = sizes[size] || sizes.md;

  return (
    <div style={{ textAlign: 'center', padding: s.pad }}>
      {Icon && (
        <div style={{
          width: s.iconBox, height: s.iconBox, borderRadius: 16,
          background: `color-mix(in srgb, ${color} 10%, transparent)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 16px',
        }}>
          <Icon size={s.iconSize} color={color} strokeWidth={1.6} />
        </div>
      )}
      <p style={{
        fontSize: s.titleSize, fontWeight: 600,
        color: 'var(--text-primary)', marginBottom: 6,
        fontFamily: 'var(--font-display)',
      }}>
        {title}
      </p>
      {description && (
        <p style={{ fontSize: s.descSize, color: 'var(--text-muted)', maxWidth: 320, margin: '0 auto', lineHeight: 1.5 }}>
          {description}
        </p>
      )}
      {action && actionLabel && (
        <button
          onClick={action}
          className="pf-btn-primary"
          style={{ marginTop: 18, fontSize: 13, padding: '9px 18px' }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
