import { useContext, useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import { ResultContext } from '../../context/ResultContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle, ChevronDown, ChevronUp, Clock, TrendingUp, ExternalLink, AlertTriangle } from 'lucide-react';
import Card from '../../components/shared/Card';
import Badge from '../../components/shared/Badge';

function getPriorityVariant(p) { return p === 'High' ? 'red' : p === 'Medium' ? 'amber' : 'gray'; }
function getPriorityLabel(p)   { return p === 'High' ? 'Critical' : p === 'Medium' ? 'Moderate' : 'Optional'; }
function getPriorityDotColor(p){ return p === 'High' ? 'var(--red)' : p === 'Medium' ? 'var(--amber)' : 'var(--text-muted)'; }

/* ── Confirmation modal ── */
function ConfirmDialog({ onConfirm, onCancel }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', padding: 32, maxWidth: 420, width: '100%', boxShadow: 'var(--shadow-xl)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--amber-bg,#FEF3C7)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <AlertTriangle size={22} style={{ color: 'var(--amber,#D97706)' }} />
          </div>
          <div>
            <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>Replace Current Roadmap?</p>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>You already have an active learning roadmap.</p>
          </div>
        </div>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
          Following this new plan will replace your existing roadmap and progress. This action cannot be undone.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={{ padding: '9px 20px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            Keep Current
          </button>
          <button onClick={onConfirm} style={{ padding: '9px 20px', borderRadius: 9, border: 'none', background: 'var(--red,#DC2626)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            Replace Roadmap
          </button>
        </div>
      </div>
    </div>
  );
}

function RoadmapCard({ plan, isLast, completedSkills, toggleComplete }) {
  const [open, setOpen] = useState(false);
  const isCompleted = completedSkills.includes(plan.skill);
  const dotColor = isCompleted ? 'var(--green)' : getPriorityDotColor(plan.priority);

  return (
    <div style={{ display: 'flex', gap: 20, position: 'relative' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
        <div style={{ width: 14, height: 14, borderRadius: '50%', marginTop: 20, background: dotColor, border: '3px solid var(--bg-base)', outline: `2px solid ${dotColor}`, flexShrink: 0, transition: 'background 0.3s ease' }} />
        {!isLast && <div style={{ width: 2, flex: 1, background: 'var(--border)', marginTop: 6, minHeight: 32 }} />}
      </div>
      <Card padding="20px 24px" style={{ flex: 1, marginBottom: 16, opacity: isCompleted ? 0.75 : 1 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
          <div style={{ flex: 1 }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 500, color: 'var(--text-primary)', textDecoration: isCompleted ? 'line-through' : 'none', marginBottom: 6 }}>
              {plan.skill}
              {isCompleted && <CheckCircle size={14} style={{ color: 'var(--green)', marginLeft: 8, display: 'inline', verticalAlign: 'middle' }} />}
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {isCompleted ? <Badge variant="green">Completed</Badge> : <Badge variant={getPriorityVariant(plan.priority)}>{getPriorityLabel(plan.priority)}</Badge>}
              {plan.estimated_time && <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 3 }}><Clock size={11} />{plan.estimated_time}</span>}
            </div>
          </div>
          <button onClick={() => toggleComplete(plan.skill)} className="pf-btn-secondary" style={{ fontSize: 12, padding: '6px 14px', flexShrink: 0, ...(isCompleted ? { borderColor: 'var(--green)', color: 'var(--green)' } : {}) }}>
            {isCompleted ? 'Undo' : 'Mark Complete'}
          </button>
        </div>
        {plan.recommendation && <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 12 }}>{plan.recommendation}</p>}
        {plan.roadmap_steps?.length > 0 && (
          <>
            <button onClick={() => setOpen(!open)} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent)', fontSize: 12, fontWeight: 600, padding: 0 }}>
              {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {open ? 'Hide Roadmap' : 'View Detailed Roadmap'}
            </button>
            {open && (
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                  {plan.roadmap_steps.map((step, i) => (
                    <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <div style={{ width: 24, height: 24, borderRadius: '50%', flexShrink: 0, background: 'var(--accent-light)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>{i + 1}</div>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, paddingTop: 3 }}>{step}</p>
                    </div>
                  ))}
                </div>
                {plan.career_impact && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 4 }}><TrendingUp size={12} style={{ color: 'var(--green)' }} /> Career Impact: {plan.career_impact}</p>}
                {plan.resources?.web?.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Courses & Docs</p>
                    {plan.resources.web.map((res, i) => {
                      const domain = { GeeksforGeeks: 'geeksforgeeks.org', W3Schools: 'w3schools.com', Udemy: 'udemy.com', Coursera: 'coursera.org' }[res.platform] || '';
                      const favicon = domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=32` : res.thumbnail;
                      return (
                        <a key={i} href={res.url} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', textDecoration: 'none', marginBottom: 6, transition: 'border-color 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border-md)'}
                          onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}>
                          <img src={favicon} alt={res.platform} style={{ width: 20, height: 20, borderRadius: 4, objectFit: 'contain' }} />
                          <span style={{ flex: 1, fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{res.platform}</span>
                          <ExternalLink size={12} style={{ color: 'var(--text-muted)' }} />
                        </a>
                      );
                    })}
                  </div>
                )}
                {plan.resources?.youtube?.length > 0 && (
                  <div>
                    <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Video Tutorials</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      {plan.resources.youtube.map((video, i) => (
                        <a key={i} href={video.url} target="_blank" rel="noopener noreferrer" style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border)', textDecoration: 'none', background: 'var(--bg-surface-2)' }}>
                          <div style={{ position: 'relative', aspectRatio: '16/9', overflow: 'hidden' }}>
                            <img src={video.thumbnail} alt={video.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--red)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ color: '#fff', fontSize: 12 }}>▶</span></div>
                            </div>
                          </div>
                          <div style={{ padding: '8px 10px' }}>
                            <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.4 }}>{video.title}</p>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{video.channel}</p>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

export default function Recommendations() {
  const { result, setResult, loading } = useContext(ResultContext);
  const navigate = useNavigate();
  const [completedSkills,  setCompletedSkills]  = useState([]);
  const [showConfirm,      setShowConfirm]      = useState(false);
  const [saving,           setSaving]           = useState(false);
  const [hasSavedRoadmap,  setHasSavedRoadmap]  = useState(false);

  useEffect(() => {
    if (!result && !loading) navigate('/resume/upload');
  }, [result, loading, navigate]);

  // Poll for AI-generated learning plans when status is "generating"
  useEffect(() => {
    if (!result || result.learning_plans_status !== 'generating') return;
    const interval = setInterval(async () => {
      try {
        const res = await axios.get('/api/analysis/latest');
        if (res.data?.learning_plans_status === 'ready') {
          setResult(prev => ({ ...prev, learning_plan: res.data.learning_plan, learning_plans_status: 'ready' }));
          clearInterval(interval);
        }
      } catch { /* keep polling */ }
    }, 10000);
    return () => clearInterval(interval);
  }, [result?.learning_plans_status, setResult]);

  // Load persisted completion state from MongoDB on mount
  useEffect(() => {
    if (!result) return;
    const loadProgress = async () => {
      try {
        const res = await axios.get('/api/candidate/roadmap');
        const steps = res.data?.roadmap?.steps;
        if (Array.isArray(steps) && steps.length > 0) {
          setHasSavedRoadmap(true);
          const completed = steps.filter(s => s.completed).map(s => s.title);
          setCompletedSkills(completed);
        }
      } catch {
        // No roadmap saved yet — fine, completedSkills stays []
      }
    };
    loadProgress();
  }, [result]);

  const increaseMap = useMemo(() => {
    if (!result?.score_simulation) return {};
    const map = {};
    result.score_simulation.forEach(item => { map[item.skill_if_learned] = Number(item.score_increase); });
    return map;
  }, [result?.score_simulation]);

  if (loading) {
    return (
      <div className="pf-fade-up" style={{ maxWidth: 900, margin: '0 auto' }}>
        <div className="pf-skeleton" style={{ height: 28, width: 220, marginBottom: 8 }} />
        <div className="pf-skeleton" style={{ height: 14, width: 400, marginBottom: 28 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[1, 2, 3, 4].map(i => (
            <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '20px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <div className="pf-skeleton" style={{ width: 36, height: 36, borderRadius: 8 }} />
                <div className="pf-skeleton" style={{ height: 16, width: `${40 + i * 8}%` }} />
              </div>
              <div className="pf-skeleton" style={{ height: 12, width: '90%', marginBottom: 8 }} />
              <div className="pf-skeleton" style={{ height: 12, width: '60%' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!result) return null;

  const toggleComplete = async (skill) => {
    const isNowComplete = !completedSkills.includes(skill);
    setCompletedSkills(prev =>
      isNowComplete ? [...prev, skill] : prev.filter(s => s !== skill)
    );

    if (hasSavedRoadmap) {
      const idx = result.learning_plan?.findIndex(p => p.skill === skill) ?? -1;
      if (idx !== -1) {
        const stepId = `step-${idx + 1}`;
        try {
          await axios.patch(`/api/candidate/roadmap/progress?step_id=${encodeURIComponent(stepId)}&completed=${isNowComplete}`);
        } catch (err) {
          toast.error(err.response?.data?.detail || 'Failed to save progress');
          setCompletedSkills(prev =>
            isNowComplete ? prev.filter(s => s !== skill) : [...prev, skill]
          );
        }
      }
    }
  };

  const totalSkills      = result.learning_plan?.length || 0;
  const progressPercent  = totalSkills > 0 ? Math.min(100, (completedSkills.length / totalSkills) * 100) : 0;
  const baseScore        = Number(result.final_readiness_score);

  const totalIncreaseRaw = completedSkills.reduce((acc, skill) => acc + (increaseMap[skill] || 0), 0);
  let updatedScoreRaw    = baseScore + totalIncreaseRaw;
  if (completedSkills.length === totalSkills) updatedScoreRaw = 100;
  if (updatedScoreRaw >= 99) updatedScoreRaw = 100;
  const updatedScore  = Math.min(100, Number(updatedScoreRaw.toFixed(2)));
  const totalIncrease = updatedScore === 100 ? Number((100 - baseScore).toFixed(2)) : Number(totalIncreaseRaw.toFixed(2));

  /* ── Build roadmap steps payload ── */
  const buildSteps = () =>
    (result.learning_plan || []).map((plan, i) => ({
      id:          `step-${i + 1}`,
      title:       plan.skill,
      description: plan.recommendation || '',
      completed:   completedSkills.includes(plan.skill),
    }));

  const doSave = async () => {
    setSaving(true);
    try {
      await axios.post('/api/candidate/roadmap', {
        title:       result.jd_title ? `Roadmap for ${result.jd_title}` : 'Skill Roadmap',
        description: `Generated from resume analysis — ${totalSkills} skills to learn`,
        steps:       buildSteps(),
      });
      setHasSavedRoadmap(true);
      toast.success('Roadmap saved to your profile!');
      navigate('/profile');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to save roadmap');
    } finally {
      setSaving(false);
      setShowConfirm(false);
    }
  };

  const handleFollowPlan = async () => {
    try {
      const res = await axios.get('/api/candidate/roadmap');
      const steps = res.data?.roadmap?.steps;
      if (Array.isArray(steps) && steps.length > 0) {
        setShowConfirm(true);
      } else {
        await doSave();
      }
    } catch {
      await doSave();
    }
  };

  const handleConfirmReplace = async () => {
    try { await axios.delete('/api/candidate/roadmap'); } catch { /* ignore if none */ }
    await doSave();
  };

  return (
    <>
      {showConfirm && <ConfirmDialog onConfirm={handleConfirmReplace} onCancel={() => setShowConfirm(false)} />}

      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        {/* Header */}
        <div className="pf-fade-up" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24, marginBottom: 28 }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 600, marginBottom: 4 }}>
              {result.jd_title ? `Your Learning Roadmap for ${result.jd_title}` : 'Your Learning Roadmap'}
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Complete each skill to watch your readiness score climb in real-time.</p>
          </div>
        </div>

        {/* Journey bar */}
        <Card padding="20px 24px" style={{ marginBottom: 20 }} className="pf-fade-up pf-fade-up-delay-1">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, marginBottom: 2 }}>Learning Journey</h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{completedSkills.length} of {totalSkills} skills mastered</p>
            </div>
            <button className="pf-btn-primary" onClick={handleFollowPlan} disabled={saving} style={{ fontSize: 13, padding: '8px 18px' }}>
              {saving ? 'Saving…' : 'Follow This Plan'}
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>START</span>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{Math.round(progressPercent)}% Complete</span>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>GOAL</span>
          </div>
          <div style={{ width: '100%', height: 8, background: 'var(--bg-surface-3)', borderRadius: 100, overflow: 'hidden' }}>
            <div style={{ width: `${progressPercent}%`, height: '100%', background: 'var(--accent)', borderRadius: 100, transition: 'width 0.8s cubic-bezier(0.4,0,0.2,1)' }} />
          </div>
        </Card>

        {/* AI plans loading hint */}
        {result.learning_plans_status === 'generating' && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', marginBottom: 12 }}>
            Personalizing plans with AI — they'll refresh automatically.
          </p>
        )}

        {/* Roadmap */}
        <div className="pf-fade-up pf-fade-up-delay-2">
          {result.learning_plan?.map((plan, index) => (
            <RoadmapCard key={index} plan={plan} isLast={index === totalSkills - 1} completedSkills={completedSkills} toggleComplete={toggleComplete} />
          ))}
        </div>

        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <button className="pf-btn-secondary" onClick={() => navigate('/resume/dashboard')}>← Back to Dashboard</button>
        </div>
      </div>
    </>
  );
}
