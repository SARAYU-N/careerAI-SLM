import { AlertTriangle, AlertCircle, Info, ChevronRight, BookOpen, Target, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const SEVERITY = {
  critical: {
    label:       'Critical',
    impact:      'Directly blocks deployment readiness',
    action:      'Address first — these are core requirements for this role',
    icon:        AlertTriangle,
    color:       'var(--red)',
    bg:          'var(--red-light)',
    borderColor: 'var(--red)',
    dot:         '#EF4444',
  },
  moderate: {
    label:       'Moderate',
    impact:      'Reduces match score significantly',
    action:      'Plan within next 30 days for best results',
    icon:        AlertCircle,
    color:       'var(--amber)',
    bg:          'var(--amber-light)',
    borderColor: 'var(--amber)',
    dot:         '#D97706',
  },
  optional: {
    label:       'Nice to Have',
    impact:      'Differentiates from competing candidates',
    action:      'Learn when primary gaps are closed',
    icon:        Info,
    color:       'var(--text-secondary)',
    bg:          'var(--bg-surface-2)',
    borderColor: 'var(--border-md)',
    dot:         '#94A3B8',
  },
};

function SkillTag({ label, color, bg }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '3px 10px', borderRadius: 6,
      fontSize: 12, fontWeight: 500,
      color, background: bg,
      border: `1px solid ${color}30`,
      fontFamily: 'var(--font-body)',
      lineHeight: 1.5,
      margin: '2px 3px',
      whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  );
}

function GapSection({ title, skills = [], severity, onLearnMore }) {
  const cfg = SEVERITY[severity];
  const Icon = cfg.icon;
  if (!skills || skills.length === 0) return null;
  return (
    <div style={{
      background: 'var(--bg-surface)',
      border: '1px solid var(--border)',
      borderLeft: `3px solid ${cfg.borderColor}`,
      borderRadius: 'var(--radius-md)',
      padding: '16px 18px',
      transition: 'box-shadow 0.2s ease',
    }}
      onMouseEnter={e => e.currentTarget.style.boxShadow = 'var(--shadow-md)'}
      onMouseLeave={e => e.currentTarget.style.boxShadow = 'none'}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 26, height: 26, borderRadius: 6, background: cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon size={13} style={{ color: cfg.color }} />
          </div>
          <div>
            <p style={{ fontSize: 12, fontWeight: 700, color: cfg.color, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 1 }}>
              {cfg.label}
            </p>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.3 }}>{cfg.impact}</p>
          </div>
        </div>
        <span style={{
          fontSize: 11, fontWeight: 700,
          color: cfg.color, background: cfg.bg,
          padding: '2px 9px', borderRadius: 99,
          flexShrink: 0,
        }}>
          {skills.length} skill{skills.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Skill tags */}
      <div style={{ display: 'flex', flexWrap: 'wrap', margin: '0 -3px', marginBottom: 10 }}>
        {skills.map((skill, i) => (
          <SkillTag key={i} label={skill} color={cfg.color} bg={cfg.bg} />
        ))}
      </div>

      {/* Recommended action */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
          <Target size={11} />
          {cfg.action}
        </p>
        {onLearnMore && (
          <button onClick={onLearnMore} style={{
            display: 'flex', alignItems: 'center', gap: 4,
            background: 'none', border: 'none', cursor: 'pointer',
            color: cfg.color, fontSize: 11, fontWeight: 600,
            padding: '3px 0', transition: 'opacity 0.15s ease',
            fontFamily: 'var(--font-body)',
          }}
            onMouseEnter={e => e.currentTarget.style.opacity = '0.7'}
            onMouseLeave={e => e.currentTarget.style.opacity = '1'}
          >
            <BookOpen size={11} /> View Plan <ChevronRight size={10} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function GapClassification({ critical = [], moderate = [], optional = [] }) {
  const navigate = useNavigate();
  const total = (critical?.length ?? 0) + (moderate?.length ?? 0) + (optional?.length ?? 0);
  const criticalCount = critical?.length ?? 0;

  if (total === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--text-muted)' }}>
        <TrendingUp size={28} style={{ marginBottom: 8, color: 'var(--green)' }} />
        <p style={{ fontSize: 13, fontWeight: 500 }}>No skill gaps detected — strong profile match.</p>
      </div>
    );
  }

  return (
    <div>
      {/* Summary bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 14px', marginBottom: 14,
        background: criticalCount > 0 ? 'var(--red-light)' : 'var(--amber-light)',
        border: `1px solid ${criticalCount > 0 ? 'var(--red)' : 'var(--amber)'}30`,
        borderRadius: 'var(--radius-md)',
      }}>
        <AlertTriangle size={13} style={{ color: criticalCount > 0 ? 'var(--red)' : 'var(--amber)', flexShrink: 0 }} />
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1 }}>
          <strong style={{ color: criticalCount > 0 ? 'var(--red)' : 'var(--amber)' }}>
            {total} skill gap{total !== 1 ? 's' : ''}
          </strong>
          {criticalCount > 0 && ` · ${criticalCount} critical — prioritize these immediately`}
          {criticalCount === 0 && ' — no blocking gaps, good profile fit'}
        </p>
        <button
          onClick={() => navigate('/resume/recommendations')}
          style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '5px 12px', borderRadius: 7,
            background: 'var(--accent)', color: '#fff',
            border: 'none', cursor: 'pointer',
            fontSize: 11, fontWeight: 600,
            fontFamily: 'var(--font-body)',
            flexShrink: 0,
            transition: 'opacity 0.15s ease',
          }}
          onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
          onMouseLeave={e => e.currentTarget.style.opacity = '1'}
        >
          Full Roadmap <ChevronRight size={11} />
        </button>
      </div>

      {/* Gap sections */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <GapSection severity="critical" skills={critical} onLearnMore={() => navigate('/resume/recommendations')} />
        <GapSection severity="moderate" skills={moderate} onLearnMore={() => navigate('/resume/recommendations')} />
        <GapSection severity="optional" skills={optional} />
      </div>
    </div>
  );
}
