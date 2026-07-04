import React from 'react';

const VARIANT_MAP = {
  green:  { color: 'var(--green)',  bg: 'var(--green-light)'  },
  amber:  { color: 'var(--amber)',  bg: 'var(--amber-light)'  },
  red:    { color: 'var(--red)',    bg: 'var(--red-light)'    },
  purple: { color: 'var(--purple)', bg: 'var(--purple-light)' },
  blue:   { color: 'var(--accent)', bg: 'var(--accent-light)' },
  gray:   { color: 'var(--text-secondary)', bg: 'var(--bg-surface-3)' },
};

/**
 * Universal Badge/Tag component
 * Props: variant (green|amber|red|purple|blue|gray), children, style
 */
export default function Badge({ variant = 'blue', children, style = {} }) {
  const v = VARIANT_MAP[variant] || VARIANT_MAP.blue;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '4px 10px',
      borderRadius: 100,
      fontSize: 12,
      fontWeight: 500,
      fontFamily: 'var(--font-body)',
      color: v.color,
      background: v.bg,
      lineHeight: 1.5,
      ...style,
    }}>
      {children}
    </span>
  );
}
