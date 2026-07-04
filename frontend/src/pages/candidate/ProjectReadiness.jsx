import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import {
  Briefcase, CheckCircle, XCircle, Loader2, AlertCircle,
  ArrowLeft, ChevronRight, Sparkles, BookOpen,
} from 'lucide-react';
import Card from '../../components/shared/Card';

const matchColor = pct => pct >= 75 ? 'var(--green)' : pct >= 45 ? 'var(--amber)' : 'var(--red)';
const matchBg = pct => pct >= 75 ? 'var(--green-light)' : pct >= 45 ? 'var(--amber-light)' : 'var(--red-light)';

function MatchMeter({ pct }) {
  const color = matchColor(pct);
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Skill Match</span>
        <span style={{ fontSize: 18, fontWeight: 700, color, fontFamily: 'var(--font-display)' }}>{pct}%</span>
      </div>
      <div style={{ height: 8, background: 'var(--bg-surface-3)', borderRadius: 100, overflow: 'hidden' }}>
        <div style={{
          width: `${pct}%`, height: '100%', background: color,
          borderRadius: 100, transition: 'width 0.8s cubic-bezier(0.4,0,0.2,1)',
        }} />
      </div>
    </div>
  );
}

function SkillBreakdown({ breakdown }) {
  if (!breakdown?.length) return null;
  const matched = breakdown.filter(s => s.has_skill);
  const missing = breakdown.filter(s => !s.has_skill);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      <div>
        <p style={{
          fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10,
        }}>
          Skills You Have ({matched.length})
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {matched.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic' }}>None matched</p>
          )}
          {matched.map(s => (
            <div key={s.skill} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 12px', borderRadius: 8,
              background: 'var(--green-light)',
              border: '1px solid rgba(22,163,74,0.12)',
            }}>
              <CheckCircle size={14} color="var(--green)" />
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', flex: 1 }}>{s.skill}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p style={{
          fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10,
        }}>
          Skills to Develop ({missing.length})
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {missing.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--green)', fontWeight: 500 }}>All skills covered!</p>
          )}
          {missing.map(s => (
            <div key={s.skill} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 12px', borderRadius: 8,
              background: 'var(--red-light)',
              border: '1px solid rgba(220,38,38,0.12)',
            }}>
              <XCircle size={14} color="var(--red)" />
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', flex: 1 }}>{s.skill}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function NiceToHaveSection({ matched, missing }) {
  if (!matched?.length && !missing?.length) return null;
  return (
    <div style={{ marginTop: 20 }}>
      <p style={{
        fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10,
      }}>
        Nice-to-Have Skills
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {(matched || []).map(s => (
          <span key={s} style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '3px 10px', borderRadius: 100, fontSize: 12, fontWeight: 500,
            background: 'var(--green-light)', color: 'var(--green)',
            border: '1px solid rgba(22,163,74,0.15)',
          }}>
            <CheckCircle size={11} /> {s}
          </span>
        ))}
        {(missing || []).map(s => (
          <span key={s} style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '3px 10px', borderRadius: 100, fontSize: 12, fontWeight: 500,
            background: 'var(--bg-surface-3)', color: 'var(--text-muted)',
          }}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}


export default function CandidateProjectReadiness() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoadingList(true);
      setListError(null);
      try {
        const res = await axios.get('/api/candidate/project-readiness');
        setProjects(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setListError(err?.response?.data?.detail || 'Failed to load projects');
      } finally {
        setLoadingList(false);
      }
    };
    load();
  }, []);

  const handleCompare = async (project) => {
    setSelected(project);
    setResult(null);
    setCompareError(null);
    setComparing(true);
    try {
      const res = await axios.get(`/api/candidate/project-readiness/${project.id}/readiness`);
      setResult(res.data);
    } catch (err) {
      setCompareError(err?.response?.data?.detail || 'Failed to check readiness');
    } finally {
      setComparing(false);
    }
  };

  const handleBack = () => {
    setSelected(null);
    setResult(null);
    setCompareError(null);
  };

  // ── Detail view ──
  if (selected) {
    return (
      <div style={{ maxWidth: 800, margin: '0 auto' }}>
        <button onClick={handleBack} className="pf-btn-ghost" style={{ marginBottom: 20, fontSize: 13 }}>
          <ArrowLeft size={14} /> Back to projects
        </button>

        <div style={{ marginBottom: 24 }}>
          <h1 style={{
            fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700,
            color: 'var(--text-primary)', marginBottom: 4,
          }}>
            {selected.title}
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {selected.seniority_level && `${selected.seniority_level.charAt(0).toUpperCase() + selected.seniority_level.slice(1)} level`}
            {(selected.department_name || selected.department) && ` · ${selected.department_name || selected.department}`}
            {` · ${(selected.required_skills || []).length} required skills`}
          </p>
        </div>

        {comparing && (
          <div className="pf-fade-up">
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '28px', marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 20 }}>
                <div className="pf-skeleton" style={{ width: 56, height: 56, borderRadius: 14 }} />
                <div style={{ flex: 1 }}>
                  <div className="pf-skeleton" style={{ height: 16, width: '35%', marginBottom: 8 }} />
                  <div className="pf-skeleton" style={{ height: 24, width: '55%' }} />
                </div>
              </div>
              <div className="pf-skeleton" style={{ height: 8, borderRadius: 99, width: '100%' }} />
            </div>
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '24px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                {[1, 2].map(col => (
                  <div key={col}>
                    <div className="pf-skeleton" style={{ height: 12, width: 120, marginBottom: 14 }} />
                    {[1, 2, 3].map(i => <div key={i} className="pf-skeleton" style={{ height: 40, borderRadius: 8, marginBottom: 6 }} />)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {compareError && (
          <Card padding="24px">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <AlertCircle size={20} color="var(--amber)" />
              <div>
                <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                  Can't check readiness yet
                </p>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{compareError}</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/resume/upload')}
              className="pf-btn-primary"
              style={{ marginTop: 16, fontSize: 13 }}
            >
              Upload Resume
            </button>
          </Card>
        )}

        {result && (
          <>
            {/* Score summary */}
            <Card padding="24px" style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 20 }}>
                <div style={{
                  width: 56, height: 56, borderRadius: 14,
                  background: matchBg(result.match_percentage),
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <Sparkles size={24} color={matchColor(result.match_percentage)} />
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{
                    fontSize: 13, fontWeight: 600,
                    color: matchColor(result.match_percentage),
                    marginBottom: 2,
                  }}>
                    {result.readiness_label}
                  </p>
                  <p style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}>
                    {result.match_percentage}% Skill Match
                  </p>
                </div>
                {result.candidate_score != null && (
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>Resume Score</p>
                    <p style={{
                      fontSize: 20, fontWeight: 700, fontFamily: 'var(--font-display)',
                      color: 'var(--text-primary)',
                    }}>
                      {Math.round(result.candidate_score)}
                    </p>
                  </div>
                )}
              </div>
              <MatchMeter pct={result.match_percentage} />
            </Card>

            {/* Skill breakdown */}
            <Card padding="24px" style={{ marginBottom: 20 }}>
              <SkillBreakdown breakdown={result.skill_breakdown} />
              <NiceToHaveSection
                matched={result.matched_nice_to_have}
                missing={result.missing_nice_to_have}
              />
            </Card>

            {/* Action CTA */}
            {result.skill_breakdown?.some(s => !s.has_skill) && (
              <Card padding="20px 24px" style={{
                display: 'flex', alignItems: 'center', gap: 16,
                background: 'var(--accent-light)', border: '1px solid rgba(37,99,235,0.12)',
              }}>
                <BookOpen size={20} color="var(--accent)" />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>
                    Close your skill gaps
                  </p>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    View personalised learning paths to build the missing skills.
                  </p>
                </div>
                <button
                  onClick={() => navigate('/resume/recommendations')}
                  className="pf-btn-primary"
                  style={{ fontSize: 12, padding: '8px 14px', flexShrink: 0 }}
                >
                  Learning Paths <ChevronRight size={13} />
                </button>
              </Card>
            )}
          </>
        )}
      </div>
    );
  }

  // ── List view ──
  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{
          fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700,
          color: 'var(--text-primary)', marginBottom: 4,
        }}>
          Project Readiness
        </h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          See how your skills stack up against your organisation's project requirements.
        </p>
      </div>

      {loadingList && (
        <div className="pf-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
              <div className="pf-skeleton" style={{ width: 44, height: 44, borderRadius: 10 }} />
              <div style={{ flex: 1 }}>
                <div className="pf-skeleton" style={{ height: 16, width: `${40 + i * 12}%`, marginBottom: 8 }} />
                <div className="pf-skeleton" style={{ height: 11, width: `${30 + i * 8}%` }} />
              </div>
              <div className="pf-skeleton" style={{ width: 100, height: 28, borderRadius: 99 }} />
            </div>
          ))}
        </div>
      )}

      {listError && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '12px 16px', background: 'var(--red-light)',
          border: '1px solid rgba(220,38,38,0.15)', borderRadius: 'var(--radius-md)',
          color: 'var(--red)', fontSize: 14,
        }}>
          <AlertCircle size={16} /> {listError}
        </div>
      )}

      {!loadingList && !listError && projects.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
          <Briefcase size={40} style={{ marginBottom: 12, opacity: 0.4 }} />
          <p style={{ fontSize: 15, fontWeight: 500 }}>No projects available</p>
          <p style={{ fontSize: 13, marginTop: 4 }}>
            Your organisation hasn't defined any project requirements yet. Check back later.
          </p>
        </div>
      )}

      {!loadingList && projects.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {projects.map(p => {
            const reqCount = (p.required_skills || []).length;
            const niceCount = (p.nice_to_have_skills || []).length;
            return (
              <div
                key={p.id}
                onClick={() => handleCompare(p)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 16,
                  padding: '16px 20px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--border-md)';
                  e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div style={{
                  width: 44, height: 44, borderRadius: 10,
                  background: 'var(--accent-light)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <Briefcase size={20} color="var(--accent)" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3 }}>
                    {p.title}
                  </p>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {reqCount} required skill{reqCount !== 1 ? 's' : ''}
                    {niceCount > 0 && ` · ${niceCount} nice-to-have`}
                    {p.seniority_level && ` · ${p.seniority_level}`}
                    {p.department_name && ` · ${p.department_name}`}
                  </p>
                </div>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  fontSize: 12, fontWeight: 600, color: 'var(--accent)',
                }}>
                  Check Readiness <ChevronRight size={14} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
