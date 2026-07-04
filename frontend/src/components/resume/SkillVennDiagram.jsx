import React, { useState, useMemo } from 'react';

const ZONE = {
  matched: { bg: '#ecfdf5', border: '#86efac', text: '#16a34a', label: 'Matched Skills', dot: '#22c55e' },
  missing: { bg: '#fef2f2', border: '#fca5a5', text: '#dc2626', label: 'Missing from Resume', dot: '#ef4444' },
  extra:   { bg: '#eff6ff', border: '#93c5fd', text: '#2563eb', label: 'Extra Skills You Have', dot: '#3b82f6' },
};

/* skill_status is keyed by a normalized skill name — mirrors backend skill_key() in skill_taxonomy.py */
const skillKey = s => (s || '').toLowerCase().replace(/[()]/g, '').trim();
const VALIDATION_DOT = { verified: '#22c55e', claimed: '#f59e0b', assessed: '#ef4444' };

function truncate(s, max = 22) {
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

export default function SkillVennDiagram({ resumeSkills = [], jdSkills = [], matchedSkills = [], skillStatus = {}, extraLabel, roleTitle }) {
  const [hoveredZone, setHoveredZone] = useState(null);

  const { extraSkills, missingSkills, matched } = useMemo(() => {
    const jdSet = new Set(jdSkills.map(s => s.toLowerCase()));
    const resumeSet = new Set(resumeSkills.map(s => s.toLowerCase()));

    const extra = resumeSkills.filter(s => !jdSet.has(s.toLowerCase()));
    const missing = jdSkills.filter(s => !resumeSet.has(s.toLowerCase()));
    const match = matchedSkills.length > 0
      ? matchedSkills
      : resumeSkills.filter(s => jdSet.has(s.toLowerCase()));

    return { extraSkills: extra, missingSkills: missing, matched: match };
  }, [resumeSkills, jdSkills, matchedSkills]);

  const total = matched.length + missingSkills.length + extraSkills.length;
  const matchPct = total > 0 ? Math.round((matched.length / (matched.length + missingSkills.length)) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Venn visual + stats */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
        <VennCircles
          matched={matched.length}
          missing={missingSkills.length}
          extra={extraSkills.length}
          hoveredZone={hoveredZone}
          onHoverZone={setHoveredZone}
        />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 28, fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1 }}>
            {matchPct}%
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.3 }}>
            {roleTitle ? `Skill coverage for ${roleTitle}` : 'Role skill coverage'}
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 6, flexWrap: 'wrap' }}>
            <StatChip zone="matched" count={matched.length} hovered={hoveredZone === 'matched'} onHover={setHoveredZone} />
            <StatChip zone="missing" count={missingSkills.length} hovered={hoveredZone === 'missing'} onHover={setHoveredZone} />
            <StatChip zone="extra" count={extraSkills.length} hovered={hoveredZone === 'extra'} onHover={setHoveredZone} />
          </div>
        </div>
      </div>

      {/* Skill lists */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
        <SkillZone zone="matched" skills={matched} skillStatus={skillStatus} highlight={hoveredZone === 'matched'} onHover={setHoveredZone} />
        <SkillZone zone="missing" skills={missingSkills} highlight={hoveredZone === 'missing'} onHover={setHoveredZone} />
        <SkillZone zone="extra" skills={extraSkills} labelOverride={extraLabel} highlight={hoveredZone === 'extra'} onHover={setHoveredZone} />
      </div>
    </div>
  );
}

function VennCircles({ matched, missing, extra, hoveredZone, onHoverZone }) {
  const W = 200, H = 160;
  const R = 58;
  const lx = W / 2 - 28, rx = W / 2 + 28, cy = H / 2;

  const leftOp = hoveredZone === 'extra' ? 0.35 : hoveredZone === 'missing' ? 0.08 : 0.18;
  const rightOp = hoveredZone === 'missing' ? 0.35 : hoveredZone === 'extra' ? 0.08 : 0.18;
  const overlapOp = hoveredZone === 'matched' ? 0.5 : 0.22;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={200} height={160} style={{ flexShrink: 0 }}>
      <defs>
        <clipPath id="clip-right">
          <circle cx={rx} cy={cy} r={R} />
        </clipPath>
        <clipPath id="clip-left">
          <circle cx={lx} cy={cy} r={R} />
        </clipPath>
      </defs>

      {/* Left circle */}
      <circle
        cx={lx} cy={cy} r={R}
        fill={`rgba(59,130,246,${leftOp})`}
        stroke="rgba(59,130,246,0.5)" strokeWidth={1.5}
        style={{ transition: 'fill 0.3s', cursor: 'pointer' }}
        onMouseEnter={() => onHoverZone('extra')}
        onMouseLeave={() => onHoverZone(null)}
      />

      {/* Right circle */}
      <circle
        cx={rx} cy={cy} r={R}
        fill={`rgba(239,68,68,${rightOp})`}
        stroke="rgba(239,68,68,0.5)" strokeWidth={1.5}
        style={{ transition: 'fill 0.3s', cursor: 'pointer' }}
        onMouseEnter={() => onHoverZone('missing')}
        onMouseLeave={() => onHoverZone(null)}
      />

      {/* Overlap highlight */}
      <circle
        cx={lx} cy={cy} r={R}
        clipPath="url(#clip-right)"
        fill={`rgba(34,197,94,${overlapOp})`}
        style={{ transition: 'fill 0.3s', cursor: 'pointer' }}
        onMouseEnter={() => onHoverZone('matched')}
        onMouseLeave={() => onHoverZone(null)}
      />

      {/* Numbers inside circles */}
      <text x={lx - 22} y={cy + 5} textAnchor="middle" style={{ fontSize: 20, fontWeight: 800, fill: 'rgba(37,99,235,0.7)', fontFamily: 'var(--font-display)' }}>
        {extra}
      </text>
      <text x={W / 2} y={cy + 5} textAnchor="middle" style={{ fontSize: 20, fontWeight: 800, fill: 'rgba(22,163,74,0.8)', fontFamily: 'var(--font-display)' }}>
        {matched}
      </text>
      <text x={rx + 22} y={cy + 5} textAnchor="middle" style={{ fontSize: 20, fontWeight: 800, fill: 'rgba(220,38,38,0.7)', fontFamily: 'var(--font-display)' }}>
        {missing}
      </text>

      {/* Labels */}
      <text x={lx - 22} y={20} textAnchor="middle" style={{ fontSize: 9, fontWeight: 600, fill: '#6b7280', letterSpacing: '0.05em' }}>
        YOURS
      </text>
      <text x={rx + 22} y={20} textAnchor="middle" style={{ fontSize: 9, fontWeight: 600, fill: '#6b7280', letterSpacing: '0.05em' }}>
        REQUIRED
      </text>
      <text x={W / 2} y={H - 10} textAnchor="middle" style={{ fontSize: 9, fontWeight: 600, fill: '#6b7280', letterSpacing: '0.05em' }}>
        OVERLAP
      </text>
    </svg>
  );
}

function StatChip({ zone, count, hovered, onHover }) {
  const z = ZONE[zone];
  return (
    <div
      onMouseEnter={() => onHover(zone)}
      onMouseLeave={() => onHover(null)}
      style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '4px 10px', borderRadius: 99,
        background: hovered ? z.bg : 'transparent',
        border: `1px solid ${hovered ? z.border : 'transparent'}`,
        transition: 'all 0.2s', cursor: 'default',
      }}
    >
      <div style={{ width: 7, height: 7, borderRadius: '50%', background: z.dot, flexShrink: 0 }} />
      <span style={{ fontSize: 11, fontWeight: 600, color: z.text }}>{count}</span>
      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{zone}</span>
    </div>
  );
}

function SkillZone({ zone, skills, skillStatus = {}, labelOverride, highlight, onHover }) {
  const [expanded, setExpanded] = useState(false);
  const z = ZONE[zone];
  const MAX_VISIBLE = 6;
  const visible = expanded ? skills : skills.slice(0, MAX_VISIBLE);
  const overflow = skills.length - MAX_VISIBLE;

  return (
    <div
      onMouseEnter={() => onHover(zone)}
      onMouseLeave={() => onHover(null)}
      style={{
        background: highlight ? z.bg : 'var(--bg-surface-2, #f9fafb)',
        border: `1px solid ${highlight ? z.border : 'var(--border, #e5e7eb)'}`,
        borderRadius: 10,
        padding: '10px 12px',
        transition: 'all 0.25s',
        minHeight: 90,
      }}
    >
      <div style={{
        fontSize: 10, fontWeight: 700, color: z.text,
        letterSpacing: '0.06em', textTransform: 'uppercase',
        marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5,
      }}>
        <div style={{ width: 6, height: 6, borderRadius: '50%', background: z.dot }} />
        {labelOverride || z.label}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {visible.map((skill, i) => (
          <SkillPill key={i} skill={skill} zone={zone} status={skillStatus[skillKey(skill)]?.status} />
        ))}
        {overflow > 0 && (
          <span
            onClick={() => setExpanded(!expanded)}
            style={{
              fontSize: 10, color: z.text, fontWeight: 600,
              padding: '4px 9px', borderRadius: 6,
              background: z.bg, border: `1px dashed ${z.border}`,
              cursor: 'pointer', userSelect: 'none',
              transition: 'all 0.15s',
            }}
          >
            {expanded ? 'Show less' : `+${overflow} more`}
          </span>
        )}
        {skills.length === 0 && (
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>
            None
          </span>
        )}
      </div>
    </div>
  );
}

function SkillPill({ skill, zone, status }) {
  const [hovered, setHovered] = useState(false);
  const z = ZONE[zone];
  const dot = VALIDATION_DOT[status];
  return (
    <span
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={dot ? `${skill} — ${status}` : skill}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        fontSize: 11, fontWeight: 500, lineHeight: 1,
        padding: '4px 9px',
        borderRadius: 6,
        background: hovered ? z.text : 'white',
        color: hovered ? 'white' : z.text,
        border: `1px solid ${z.border}`,
        cursor: 'default',
        transition: 'all 0.15s',
        maxWidth: 140,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {dot && <span style={{ width: 5, height: 5, borderRadius: '50%', background: dot, flexShrink: 0 }} />}
      {truncate(skill)}
    </span>
  );
}
