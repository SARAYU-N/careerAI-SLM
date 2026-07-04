import React, { useContext, useEffect, useState } from 'react';
import { ResultContext } from '../../context/ResultContext';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, AlertCircle, BookOpen, ChevronRight, BarChart2 } from 'lucide-react';
import Card from '../../components/shared/Card';
import Badge from '../../components/shared/Badge';
import ScoreBreakdown from '../../components/resume/ScoreBreakdown';
import GapClassification from '../../components/resume/GapClassification';
import ExplanationCard from '../../components/resume/ExplanationCard';
import SkillVennDiagram from '../../components/resume/SkillVennDiagram';

function ScoreCircle({ score }) {
  const [displayed, setDisplayed] = useState(0);
  const R = 54, CIRC = 2 * Math.PI * R;
  const pct = Math.min(100, Math.max(0, score || 0));

  useEffect(() => {
    let frame; let start = null; const duration = 1400;
    const animate = (ts) => {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(eased * pct));
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [pct]);

  const strokeColor = pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--accent)' : 'var(--amber)';

  return (
    <div style={{ position: 'relative', width: 140, height: 140 }}>
      <svg width="140" height="140" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--border)" strokeWidth="10" />
        <circle cx="70" cy="70" r={R} fill="none" stroke={strokeColor} strokeWidth="10" strokeLinecap="round" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - displayed / 100)} style={{ transition: 'stroke-dashoffset 0.05s linear' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{displayed}</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>/ 100</span>
      </div>
    </div>
  );
}

function SkillChip({ skill, variant }) {
  return <Badge variant={variant} style={{ margin: 3 }}>{skill}</Badge>;
}

export default function ResumeDashboard() {
  const { result, loading } = useContext(ResultContext);
  const navigate = useNavigate();

  useEffect(() => {
    if (!result && !loading) navigate('/resume/upload');
  }, [result, loading, navigate]);

  if (loading) {
    return (
      <div className="pf-fade-up" style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '32px 36px', marginBottom: 20 }}>
          <div className="pf-skeleton" style={{ width: 110, height: 110, borderRadius: '50%', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div className="pf-skeleton" style={{ height: 20, width: '40%', marginBottom: 10 }} />
            <div className="pf-skeleton" style={{ height: 14, width: '70%', marginBottom: 8 }} />
            <div className="pf-skeleton" style={{ height: 14, width: '55%' }} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
          {[1, 2].map(i => (
            <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24 }}>
              <div className="pf-skeleton" style={{ height: 16, width: 120, marginBottom: 14 }} />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[1, 2, 3, 4, 5].map(j => <div key={j} className="pf-skeleton" style={{ width: 70 + j * 8, height: 26, borderRadius: 99 }} />)}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
          {[1, 2, 3, 4].map(i => (
            <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px' }}>
              <div className="pf-skeleton" style={{ height: 24, width: '50%', marginBottom: 8 }} />
              <div className="pf-skeleton" style={{ height: 10, width: '80%' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!result) return null;

  const score = result.final_readiness_score ?? 0;
  const matched = result.matched_skills ?? [];
  const missing = result.missing_skills ?? [];
  const resumeSkills = result.resume_skills ?? [];
  const jdSkills = result.jd_skills ?? [];
  const explanation = result.explanation ?? '';
  const skillStatus = result.skill_status ?? {};
  const hasUnverifiedSkills = Object.values(skillStatus).some(v => v.status === 'claimed');

  const sb = result.score_breakdown || {};
  const metricTiles = [
    { label: 'Skill Overlap',  value: sb.skill_overlap_percent       != null ? `${sb.skill_overlap_percent}%`       : '—', color: 'var(--accent)' },
    { label: 'Category Match', value: sb.category_overlap_percent    != null ? `${sb.category_overlap_percent}%`    : '—', color: 'var(--green)' },
    { label: 'TF-IDF Score',   value: sb.tfidf_similarity_percent    != null ? `${sb.tfidf_similarity_percent}%`    : '—', color: 'var(--amber)' },
    { label: 'Semantic Score', value: sb.semantic_similarity_percent != null ? `${sb.semantic_similarity_percent}%` : '—', color: 'var(--purple)' },
  ];

  const pathSteps = [...(result.critical_missing ?? []), ...(result.moderate_missing ?? [])].slice(0, 4).map((skill, i) => ({ num: i + 1, title: skill, active: i === 0 }));
  if (pathSteps.length === 0) pathSteps.push({ num: 1, title: 'Explore advanced topics', active: true });

  return (
    <div style={{ maxWidth: 1050, margin: '0 auto' }}>

      {/* Hero: Score */}
      <Card padding="32px" style={{ marginBottom: 20 }} className="pf-fade-up">
        <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
          <ScoreCircle score={score} />
          <div style={{ flex: 1 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Resume Match Score</h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: result.jd_title ? 4 : 20 }}>AI-computed match using skill overlap, semantic similarity, and category intelligence.</p>
            {result.jd_title && (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
                Analyzed against role: <b style={{ color: 'var(--text-secondary)' }}>{result.jd_title}</b>
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Badge variant="green"><CheckCircle size={12} style={{ marginRight: 5 }} />{matched.length} Matched Skills</Badge>
              <Badge variant="red"><AlertCircle size={12} style={{ marginRight: 5 }} />{missing.length} Missing Skills</Badge>
              <Badge variant="blue"><BarChart2 size={12} style={{ marginRight: 5 }} />Score: {score}/100</Badge>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button className="pf-btn-primary" onClick={() => navigate('/resume/recommendations')}>View Roadmap <ChevronRight size={14} /></button>
            {hasUnverifiedSkills && (
              <button className="pf-btn-secondary" onClick={() => navigate('/exams')}>Validate Skills</button>
            )}
            <button className="pf-btn-secondary" onClick={() => navigate('/resume/upload')}>New Analysis</button>
          </div>
        </div>
      </Card>

      {/* Two columns */}
      <div className="pf-fade-up pf-fade-up-delay-1" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
        {/* Left */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Skill Venn Diagram */}
          <Card padding="24px">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <BarChart2 size={16} style={{ color: 'var(--accent)' }} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>Skill Overlap Analysis</h3>
            </div>
            <SkillVennDiagram
              resumeSkills={resumeSkills}
              jdSkills={jdSkills}
              matchedSkills={matched}
              skillStatus={skillStatus}
              roleTitle={result.jd_title}
            />
          </Card>
          {/* Priority levels */}
          {(result.critical_missing?.length > 0 || result.moderate_missing?.length > 0) && (
            <Card padding="24px">
              <GapClassification critical={result.critical_missing} moderate={result.moderate_missing} optional={result.optional_missing} />
            </Card>
          )}
        </div>

        {/* Right */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* AI Insights */}
          <Card padding="24px">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <div style={{ width: 28, height: 28, background: 'var(--accent-light)', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <BookOpen size={14} style={{ color: 'var(--accent)' }} />
              </div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>AI Analysis</h3>
            </div>
            {explanation ? (
              <div style={{ borderLeft: '3px solid var(--accent)', background: 'var(--accent-light)', paddingLeft: 16, paddingTop: 12, paddingBottom: 12, paddingRight: 12, borderRadius: '0 var(--radius-sm) var(--radius-sm) 0', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
                {typeof explanation === 'string'
                  ? explanation.split('\n').filter(Boolean).map((para, i) => <p key={i} style={{ marginBottom: 10 }}>{para}</p>)
                  : <ExplanationCard explanation={explanation} />}
              </div>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No AI insights available.</p>
            )}
          </Card>

          {/* 2×2 metric tiles */}
          <Card padding="20px 24px">
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Score Breakdown</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {metricTiles.map((tile) => (
                <div key={tile.label} style={{ background: 'var(--bg-surface-2)', borderRadius: 'var(--radius-md)', padding: '14px 16px' }}>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>{tile.label}</p>
                  <p style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: tile.color }}>{tile.value}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Learning path */}
      <Card padding="28px" className="pf-fade-up pf-fade-up-delay-3">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
          <BookOpen size={16} style={{ color: 'var(--accent)' }} />
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>Recommended Learning Path</h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', overflowX: 'auto', paddingBottom: 8 }}>
          {pathSteps.map((step, i) => (
            <div key={i} className="pf-timeline-step" style={{ flex: 1, minWidth: 120 }}>
              <div className={`pf-timeline-dot ${step.active ? 'active' : ''}`}>{step.num}</div>
              <p style={{ fontSize: 11, fontWeight: step.active ? 600 : 400, color: step.active ? 'var(--text-primary)' : 'var(--text-muted)', textAlign: 'center', marginTop: 8, lineHeight: 1.4 }}>{step.title}</p>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 20, textAlign: 'center' }}>
          <button className="pf-btn-primary" onClick={() => navigate('/resume/recommendations')}>View Full Roadmap <ChevronRight size={14} /></button>
        </div>
      </Card>
    </div>
  );
}
