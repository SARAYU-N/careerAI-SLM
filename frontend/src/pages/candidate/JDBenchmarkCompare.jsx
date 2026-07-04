import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { Briefcase, CheckCircle, XCircle, Loader2, AlertCircle, ArrowLeft, TrendingUp } from 'lucide-react';
import Card from '../../components/shared/Card';

function MatchMeter({ pct }) {
  const color = pct >= 75 ? 'var(--green)' : pct >= 45 ? 'var(--amber)' : 'var(--red)';
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Skill Match</span>
        <span style={{ fontSize: 18, fontWeight: 700, color, fontFamily: 'var(--font-display)' }}>{pct}%</span>
      </div>
      <div style={{ height: 8, background: 'var(--bg-surface-3)', borderRadius: 100, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 100, transition: 'width 0.8s ease' }} />
      </div>
    </div>
  );
}

function SkillList({ skills, matched }) {
  if (!skills?.length) return <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>None</p>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {skills.map(s => (
        <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 100, fontSize: 12, fontWeight: 500, background: matched ? 'var(--green-light)' : 'var(--red-light)', color: matched ? 'var(--green)' : 'var(--red)', border: `1px solid ${matched ? 'var(--green)' : 'var(--red)'}20` }}>
          {matched ? <CheckCircle size={11} /> : <XCircle size={11} />} {s}
        </span>
      ))}
    </div>
  );
}

export default function JDBenchmarkCompare() {
  const navigate = useNavigate();
  const [benchmarks, setBenchmarks] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError]   = useState(null);
  const [selected, setSelected]     = useState(null);
  const [result, setResult]         = useState(null);
  const [comparing, setComparing]   = useState(false);
  const [compareError, setCompareError] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoadingList(true);
      setListError(null);
      try {
        const res = await axios.get('/api/candidate/jd-benchmarks');
        setBenchmarks(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setListError(err?.response?.data?.detail || 'Failed to load benchmarks');
      } finally {
        setLoadingList(false);
      }
    };
    load();
  }, []);

  const handleCompare = async (benchmark) => {
    setSelected(benchmark);
    setResult(null);
    setCompareError(null);
    setComparing(true);
    try {
      const res = await axios.get(`/api/candidate/jd-benchmarks/${benchmark.id}/compare`);
      setResult(res.data);
    } catch (err) {
      const msg = err?.response?.data?.detail || 'Comparison failed';
      setCompareError(msg);
      toast.error(msg);
    } finally {
      setComparing(false);
    }
  };

  const readinessColor = (label) =>
    label === 'Strong Match'  ? 'var(--green)' :
    label === 'Partial Match' ? 'var(--amber)' : 'var(--red)';

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <div className="pf-fade-up" style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
        <button onClick={() => navigate('/dashboard')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
          <ArrowLeft size={14} /> Back
        </button>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, marginBottom: 2 }}>Role Benchmark Comparison</h2>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Compare your skills against role expectations defined by your organisation.</p>
        </div>
      </div>

      {listError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'var(--red-light)', border: '1px solid rgba(192,57,43,0.2)', borderRadius: 'var(--radius-md)', marginBottom: 20, color: 'var(--red)', fontSize: 14 }}>
          <AlertCircle size={16} /> {listError}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: result ? '1fr 1.6fr' : '1fr', gap: 20 }}>
        {/* Benchmark list */}
        <div>
          <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 12 }}>Available Benchmarks</p>
          {loadingList ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
              <Loader2 size={24} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--accent)' }} />
            </div>
          ) : benchmarks.length === 0 ? (
            <Card padding="24px" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <Briefcase size={32} style={{ marginBottom: 8, opacity: 0.3 }} />
              <p style={{ fontSize: 14 }}>No benchmarks available yet.</p>
              <p style={{ fontSize: 12, marginTop: 4 }}>Ask your admin to create role benchmarks.</p>
            </Card>
          ) : (
            benchmarks.map(b => {
              const isSelected = selected?.id === b.id;
              return (
                <Card
                  key={b.id}
                  padding="16px 20px"
                  style={{ marginBottom: 10, cursor: 'pointer', border: `2px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`, background: isSelected ? 'var(--accent-light)' : 'var(--bg-surface)', transition: 'all 0.2s ease' }}
                  onClick={() => handleCompare(b)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-md)', background: isSelected ? 'var(--accent)' : 'var(--bg-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Briefcase size={16} style={{ color: isSelected ? '#fff' : 'var(--text-muted)' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 600, color: isSelected ? 'var(--accent)' : 'var(--text-primary)', marginBottom: 2 }}>{b.role}</p>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{b.required_skills?.length || 0} required skills{b.experience_years > 0 ? ` · ${b.experience_years}+ yrs` : ''}</p>
                    </div>
                    {comparing && isSelected && <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--accent)', flexShrink: 0 }} />}
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Comparison result */}
        {(result || comparing || compareError) && (
          <div className="pf-fade-up">
            <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 12 }}>Comparison Result</p>

            {comparing && (
              <Card padding="40px" style={{ textAlign: 'center' }}>
                <Loader2 size={28} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--accent)', marginBottom: 12 }} />
                <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Analysing your profile against this JD…</p>
              </Card>
            )}

            {compareError && !comparing && (
              <Card padding="20px">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--red)' }}>
                  <AlertCircle size={16} />
                  <p style={{ fontSize: 14 }}>{compareError}</p>
                </div>
              </Card>
            )}

            {result && !comparing && (
              <>
                {/* Summary card */}
                <Card padding="20px 24px" style={{ marginBottom: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                    <div>
                      <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{result.benchmark.role}</p>
                      <span style={{ display: 'inline-block', padding: '3px 12px', borderRadius: 100, fontSize: 12, fontWeight: 600, background: readinessColor(result.readiness_label) + '20', color: readinessColor(result.readiness_label) }}>
                        {result.readiness_label}
                      </span>
                    </div>
                    {result.candidate_score != null && (
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>Resume Score</p>
                        <p style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, color: 'var(--accent)' }}>{result.candidate_score}%</p>
                      </div>
                    )}
                  </div>
                  <MatchMeter pct={result.match_percentage} />
                  {result.benchmark.experience_years > 0 && (
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <TrendingUp size={12} /> Requires {result.benchmark.experience_years}+ years of experience
                    </p>
                  )}
                </Card>

                {/* Required skills breakdown */}
                <Card padding="20px 24px" style={{ marginBottom: 12 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 14 }}>Required Skills</p>
                  <div style={{ marginBottom: 14 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--green)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Matched ({result.matched_required?.length || 0})</p>
                    <SkillList skills={result.matched_required} matched />
                  </div>
                  <div>
                    <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--red)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Missing ({result.missing_required?.length || 0})</p>
                    <SkillList skills={result.missing_required} matched={false} />
                  </div>
                </Card>

                {/* Nice-to-have */}
                {(result.matched_nice_to_have?.length > 0 || result.missing_nice_to_have?.length > 0) && (
                  <Card padding="20px 24px">
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 14 }}>Nice-to-Have Skills</p>
                    {result.matched_nice_to_have?.length > 0 && (
                      <div style={{ marginBottom: 12 }}>
                        <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--green)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>You have ({result.matched_nice_to_have.length})</p>
                        <SkillList skills={result.matched_nice_to_have} matched />
                      </div>
                    )}
                    {result.missing_nice_to_have?.length > 0 && (
                      <div>
                        <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Could add ({result.missing_nice_to_have.length})</p>
                        <SkillList skills={result.missing_nice_to_have} matched={false} />
                      </div>
                    )}
                  </Card>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
