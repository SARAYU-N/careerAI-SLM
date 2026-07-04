import React from 'react';

function SkeletonBlock({ width = '100%', height = 14, radius = 6, style = {} }) {
  return (
    <div className="pf-skeleton" style={{ height, width, borderRadius: radius, ...style }} />
  );
}

function SkeletonCard({ rows = 3, hasIcon = false, style = {} }) {
  return (
    <div style={{
      background: 'var(--bg-surface)', border: '1px solid var(--border)',
      borderRadius: 14, padding: '20px 24px', ...style,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: rows > 1 ? 16 : 0 }}>
        {hasIcon && <SkeletonBlock width={40} height={40} radius={10} />}
        <div style={{ flex: 1 }}>
          <SkeletonBlock width="45%" height={16} style={{ marginBottom: 8 }} />
          <SkeletonBlock width="70%" height={12} />
        </div>
      </div>
      {rows > 1 && Array.from({ length: rows - 1 }).map((_, i) => (
        <SkeletonBlock
          key={i}
          width={`${85 - i * 15}%`}
          height={12}
          style={{ marginTop: 10 }}
        />
      ))}
    </div>
  );
}

export function StatsSkeleton({ count = 4 }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${count}, 1fr)`, gap: 14, marginBottom: 20 }}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} style={{
          background: 'var(--bg-surface)', border: '1px solid var(--border)',
          borderRadius: 14, padding: '18px 20px',
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <SkeletonBlock width={42} height={42} radius={10} />
          <div>
            <SkeletonBlock width={60} height={22} style={{ marginBottom: 6 }} />
            <SkeletonBlock width={80} height={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ count = 3, hasIcon = true }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} style={{
          background: 'var(--bg-surface)', border: '1px solid var(--border)',
          borderRadius: 12, padding: '14px 16px',
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          {hasIcon && <SkeletonBlock width={36} height={36} radius={8} />}
          <div style={{ flex: 1 }}>
            <SkeletonBlock width={`${60 + i * 10}%`} height={14} style={{ marginBottom: 6 }} />
            <SkeletonBlock width={`${40 + i * 5}%`} height={10} />
          </div>
          <SkeletonBlock width={48} height={24} radius={99} />
        </div>
      ))}
    </div>
  );
}

export default function PageSkeleton({ layout = 'default' }) {
  if (layout === 'cards') {
    return (
      <div className="pf-fade-up" style={{ maxWidth: 1100, margin: '0 auto' }}>
        <SkeletonBlock width={220} height={28} style={{ marginBottom: 8 }} />
        <SkeletonBlock width={380} height={14} style={{ marginBottom: 28 }} />
        <StatsSkeleton count={3} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <SkeletonCard rows={3} hasIcon />
          <SkeletonCard rows={3} hasIcon />
          <SkeletonCard rows={2} hasIcon />
          <SkeletonCard rows={2} hasIcon />
        </div>
      </div>
    );
  }

  if (layout === 'list') {
    return (
      <div className="pf-fade-up" style={{ maxWidth: 900, margin: '0 auto' }}>
        <SkeletonBlock width={200} height={28} style={{ marginBottom: 8 }} />
        <SkeletonBlock width={360} height={14} style={{ marginBottom: 28 }} />
        <ListSkeleton count={4} />
      </div>
    );
  }

  return (
    <div className="pf-fade-up" style={{ maxWidth: 1100, margin: '0 auto' }}>
      <SkeletonBlock width={260} height={28} style={{ marginBottom: 10 }} />
      <SkeletonBlock width={420} height={14} style={{ marginBottom: 28 }} />
      <StatsSkeleton count={4} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>
        <SkeletonCard rows={4} hasIcon />
        <SkeletonCard rows={3} />
      </div>
    </div>
  );
}
