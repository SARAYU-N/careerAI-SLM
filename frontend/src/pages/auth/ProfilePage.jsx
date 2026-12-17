import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import axios from 'axios';
import {
  Edit3, Save, X, Plus, MapPin, Briefcase,
  FileText, Mic, Brain, Award, TrendingUp, BookOpen,
  CheckSquare, Square, ChevronRight, LogOut, Trash2,
  Building2, Users, KeyRound,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/shared/Card';
import Badge from '../../components/shared/Badge';

const fmtDate = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; } catch { return '—'; } };
const scoreColor = s => s >= 75 ? 'var(--green)' : s >= 50 ? 'var(--accent)' : 'var(--red)';

function SkillChip({ skill, onRemove, editable, variant = 'blue' }) {
  return (
    <Badge variant={variant} style={{ margin: 3, gap: 5 }}>
      {skill}
      {editable && (
        <button onClick={() => onRemove(skill)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', display: 'flex', alignItems: 'center', padding: 0, opacity: 0.6, lineHeight: 1 }}>
          <X size={11} />
        </button>
      )}
    </Badge>
  );
}

function StatTile({ icon: Icon, label, value, color, bg }) {
  return (
    <div style={{ padding: '14px 18px', background: bg, borderRadius: 'var(--radius-md)', textAlign: 'center', flex: 1, border: '1px solid var(--border)' }}>
      <Icon size={15} style={{ color, marginBottom: 6 }} />
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{label}</div>
    </div>
  );
}

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [editing,  setEditing]  = useState(false);
  const [name,     setName]     = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [location, setLocation] = useState('');
  const [bio,      setBio]      = useState('');

  const [skills,       setSkills]       = useState([]);
  const [newSkill,     setNewSkill]     = useState('');
  const [savingSkill,  setSavingSkill]  = useState(false);

  const [resumeScores,  setResumeScores]  = useState([]);
  const [latestAnalysis, setLatestAnalysis] = useState(null);
  const [extractedSkills, setExtractedSkills] = useState([]);
  const [missingSkills,   setMissingSkills]   = useState([]);

  const [roadmap,       setRoadmap]       = useState(null);
  const [orgInfo, setOrgInfo] = useState(null);
  const [interviewHistory,  setInterviewHistory]  = useState([]);
  const [assessmentHistory, setAssessmentHistory] = useState([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const profileRes = await axios.get('/api/candidate/profile');
        const p = profileRes.data;
        setName(p.full_name || '');
        setJobTitle(p.job_title || '');
        setLocation(p.location || '');
        setBio(p.bio || '');
        setSkills(p.skills || []);
        setExtractedSkills(p.extracted_skills || []);
        setMissingSkills(p.missing_skills || []);
      } catch {}

      try {
        const scoresRes = await axios.get('/api/candidate/resume-scores');
        setResumeScores(scoresRes.data.resume_scores || []);
        setLatestAnalysis(scoresRes.data.latest_analysis || null);
      } catch {}

      try {
        const roadmapRes = await axios.get('/api/candidate/roadmap');
        setRoadmap(roadmapRes.data.roadmap || null);
      } catch {}

      try {
        const ivRes = await axios.get('/api/interview/sessions');
        setInterviewHistory(ivRes.data?.sessions || ivRes.data || []);
      } catch {}

      try {
        const assRes = await axios.get('/api/admin-exams/candidate/assignments');
        setAssessmentHistory(assRes.data || []);
      } catch {}

      try {
        const orgRes = await axios.get('/api/candidate/org-info');
        setOrgInfo(orgRes.data?.data ?? null);
      } catch {}
    })();
  }, [user]);

  const initials = (name || user?.full_name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const avgScore = resumeScores.length
    ? (resumeScores.reduce((s, r) => s + (Number(r.score) || 0), 0) / resumeScores.length).toFixed(0)
    : '—';

  const planSteps      = roadmap?.steps || [];
  const completedCount = planSteps.filter(s => s.completed).length;
  const planProgress   = planSteps.length > 0 ? Math.round((completedCount / planSteps.length) * 100) : 0;

  const handleSave = async () => {
    try {
      await axios.patch('/api/candidate/profile', { full_name: name, job_title: jobTitle, location, bio });
      setEditing(false);
      toast.success('Profile updated!');
    } catch { toast.error('Failed to save profile'); }
  };

  const handleCancel = () => setEditing(false);

  const handleAddSkill = async () => {
    const s = newSkill.trim();
    if (!s) return;
    setSavingSkill(true);
    try {
      const res = await axios.post('/api/candidate/skills', { name: s });
      setSkills(res.data.skills || []);
      setNewSkill('');
      toast.success(`Skill "${s}" added`);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to add skill');
    } finally { setSavingSkill(false); }
  };

  const handleRemoveSkill = async skill => {
    try {
      const res = await axios.delete(`/api/candidate/skills/${encodeURIComponent(skill)}`);
      setSkills(res.data.skills || []);
      toast.success(`Skill "${skill}" removed`);
    } catch { toast.error('Failed to remove skill'); }
  };

  const toggleStep = useCallback(async (stepId, completed) => {
    try {
      await axios.patch(`/api/candidate/roadmap/progress?step_id=${stepId}&completed=${!completed}`);
      setRoadmap(prev => {
        if (!prev) return prev;
        return { ...prev, steps: prev.steps.map(s => s.id === stepId ? { ...s, completed: !s.completed } : s) };
      });
    } catch { toast.error('Failed to update step'); }
  }, []);

  const handleLogout = async () => { await logout(); navigate('/login'); };

  return (
    <div style={{ maxWidth: 1050, margin: '0 auto' }}>

      {/* ── Profile Header ── */}
      <Card padding="0" style={{ marginBottom: 20, overflow: 'hidden' }} className="pf-fade-up">
        <div style={{ height: 90, background: 'var(--bg-surface-2)', position: 'relative', borderBottom: '1px solid var(--border)' }}>
          <div style={{ position: 'absolute', top: 14, right: 16, display: 'flex', gap: 8, zIndex: 2 }}>
            {editing ? (
              <>
                <button className="pf-btn-primary" onClick={handleSave} style={{ fontSize: 12, padding: '6px 14px' }}>
                  <Save size={13} /> Save
                </button>
                <button className="pf-btn-secondary" onClick={handleCancel} style={{ fontSize: 12, padding: '6px 12px' }}>
                  <X size={13} /> Cancel
                </button>
              </>
            ) : (
              <>
                <button className="pf-btn-secondary" onClick={() => setEditing(true)} style={{ fontSize: 12, padding: '6px 12px' }}>
                  <Edit3 size={13} /> Edit Profile
                </button>
                <button className="pf-btn-secondary" onClick={() => navigate('/change-password')} style={{ fontSize: 12, padding: '6px 12px' }}>
                  <KeyRound size={13} /> Change Password
                </button>
                <button className="pf-btn-danger" onClick={handleLogout} style={{ fontSize: 12, padding: '6px 12px' }}>
                  <LogOut size={13} /> Sign Out
                </button>
              </>
            )}
          </div>
        </div>
        <div style={{ padding: '0 28px 24px', display: 'flex', alignItems: 'flex-end', gap: 20, marginTop: 12 }}>
          <div style={{ width: 72, height: 72, background: 'var(--accent)', border: '3px solid var(--bg-surface)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, color: '#fff', letterSpacing: '-0.02em', flexShrink: 0, marginTop: -42, zIndex: 1, position: 'relative' }}>
            {initials}
          </div>
          <div style={{ flex: 1, paddingTop: 20 }}>
            {editing ? (
              <input className="pf-input" value={name} onChange={e => setName(e.target.value)} style={{ fontSize: 17, fontWeight: 700, padding: '5px 10px', maxWidth: 300, marginBottom: 6, letterSpacing: '-0.02em' }} />
            ) : (
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4, letterSpacing: '-0.025em' }}>{name || user?.full_name || 'Your Name'}</h2>
            )}
            {editing ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input className="pf-input" value={jobTitle} onChange={e => setJobTitle(e.target.value)} style={{ fontSize: 13, padding: '5px 10px', maxWidth: 220 }} placeholder="Job title" />
                <input className="pf-input" value={location} onChange={e => setLocation(e.target.value)} style={{ fontSize: 13, padding: '5px 10px', maxWidth: 200 }} placeholder="Location" />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                  {jobTitle && <span style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}><Briefcase size={12} />{jobTitle}</span>}
                  {location && <span style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={12} />{location}</span>}
                  {orgInfo?.employee_id && <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{orgInfo.employee_id}</span>}
                </div>
                {(orgInfo?.department_name || orgInfo?.manager_name) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {orgInfo.department_name && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', padding: '3px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                        <Building2 size={10} /> {orgInfo.department_name}
                      </span>
                    )}
                    {orgInfo.manager_name && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', padding: '3px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                        <Users size={10} /> Reports to: {orgInfo.manager_name}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {(editing || bio) && (
          <div style={{ padding: '0 28px 24px' }}>
            {editing ? (
              <textarea className="pf-textarea" value={bio} onChange={e => setBio(e.target.value)} rows={3} placeholder="Write your bio…" />
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: 640, letterSpacing: '-0.006em' }}>{bio}</p>
            )}
          </div>
        )}
      </Card>

      {/* ── Stats Row ── */}
      <div className="pf-fade-up pf-fade-up-delay-1" style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        <StatTile icon={FileText} label="Resume Analyses" value={resumeScores.length}    color="var(--accent)" bg="var(--accent-light)" />
        <StatTile icon={Mic}      label="Interviews"      value={interviewHistory.length} color="var(--purple)" bg="var(--purple-light)" />
        <StatTile icon={Brain}    label="Assessments"     value={assessmentHistory.length} color="var(--green)"  bg="var(--green-light)" />
        <StatTile icon={Award}    label="Avg Resume Score" value={avgScore !== '—' ? `${avgScore}%` : '—'} color="var(--accent)" bg="var(--accent-light)" />
      </div>

      {/* ── Two-column layout ── */}
      <div className="pf-fade-up pf-fade-up-delay-2" style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 16, marginBottom: 20 }}>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          <Card padding="24px">
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, marginBottom: 16, letterSpacing: '-0.02em' }}>Skills</h3>

            {extractedSkills.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>From your resume ({extractedSkills.length})</p>
                <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                  {extractedSkills.map(s => <SkillChip key={s} skill={s} variant="green" editable={false} />)}
                </div>
              </div>
            )}

            <div>
              {extractedSkills.length > 0 && <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>Added manually</p>}
              <div style={{ display: 'flex', flexWrap: 'wrap', marginBottom: editing ? 12 : 0 }}>
                {skills.length > 0 ? (
                  skills.map(s => <SkillChip key={s} skill={s} variant="blue" onRemove={handleRemoveSkill} editable={true} />)
                ) : !extractedSkills.length && (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic' }}>No skills added yet.</p>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input className="pf-input" value={newSkill} onChange={e => setNewSkill(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); handleAddSkill(); } }}
                  placeholder="Type skill + Enter" style={{ fontSize: 13 }} />
                <button className="pf-btn-primary" onClick={handleAddSkill} disabled={savingSkill || !newSkill.trim()}>
                  <Plus size={14} /> Add
                </button>
              </div>
            </div>
          </Card>

          {resumeScores.length > 0 && (
            <Card padding="24px">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                <TrendingUp size={15} style={{ color: 'var(--accent)' }} />
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em' }}>Resume Score History</h3>
              </div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                {resumeScores.map((s, i) => (
                  <div key={i} style={{ textAlign: 'center', flex: 1, minWidth: 80, padding: '14px 12px', background: i === resumeScores.length - 1 ? 'var(--accent-light)' : 'var(--bg-surface-2)', borderRadius: 'var(--radius-md)', border: i === resumeScores.length - 1 ? '1px solid var(--border-md)' : '1px solid var(--border)' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: scoreColor(s.score), letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{s.score}%</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{fmtDate(s.analyzed_at)}</div>
                    {i === resumeScores.length - 1 && <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--accent)', marginTop: 2 }}>Latest</div>}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {latestAnalysis && (
            <Card padding="24px">
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, marginBottom: 16, letterSpacing: '-0.02em' }}>Latest Resume Analysis</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
                {[
                  { label: 'Score',          value: `${latestAnalysis.score}%`, color: scoreColor(latestAnalysis.score) },
                  { label: 'Matched Skills', value: latestAnalysis.matched_skills?.length ?? 0, color: 'var(--green)' },
                  { label: 'Missing Skills', value: latestAnalysis.missing_skills?.length ?? 0,  color: 'var(--red)' },
                ].map(it => (
                  <div key={it.label} style={{ padding: '10px 12px', background: 'var(--bg-surface-2)', borderRadius: 'var(--radius-md)', textAlign: 'center', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700, color: it.color, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{it.value}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{it.label}</div>
                  </div>
                ))}
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                File: {latestAnalysis.resume_filename} · {fmtDate(latestAnalysis.analyzed_at)}
              </p>
            </Card>
          )}

        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {missingSkills.length > 0 && (
            <Card padding="20px">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <FileText size={15} style={{ color: 'var(--red)' }} />
                <h4 style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 600, letterSpacing: '-0.015em' }}>Skill Gaps</h4>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {missingSkills.slice(0, 10).map((s, i) => <Badge key={i} variant="red">{s}</Badge>)}
              </div>
            </Card>
          )}

          <Card padding="20px" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)' }}>
            <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: 8 }}>Recommended Next Step</p>
            {!interviewHistory.length ? (
              <>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 12, letterSpacing: '-0.006em' }}>Try the AI Interview to assess your communication skills.</p>
                <button className="pf-btn-primary" onClick={() => navigate('/interview')} style={{ fontSize: 12, padding: '7px 16px', width: '100%', justifyContent: 'center' }}>
                  Start Interview <ChevronRight size={13} />
                </button>
              </>
            ) : !resumeScores.length ? (
              <>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 12, letterSpacing: '-0.006em' }}>Upload a resume to get a skill gap analysis against your role expectations.</p>
                <button className="pf-btn-primary" onClick={() => navigate('/resume/upload')} style={{ fontSize: 12, padding: '7px 16px', width: '100%', justifyContent: 'center' }}>
                  Upload Resume <ChevronRight size={13} />
                </button>
              </>
            ) : roadmap ? (
              <>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 12, letterSpacing: '-0.006em' }}>Continue your "{roadmap.title}" learning path.</p>
                <button className="pf-btn-primary" onClick={() => navigate('/resume/recommendations')} style={{ fontSize: 12, padding: '7px 16px', width: '100%', justifyContent: 'center' }}>
                  View Roadmap <ChevronRight size={13} />
                </button>
              </>
            ) : (
              <>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 12, letterSpacing: '-0.006em' }}>Complete your assigned exams to benchmark your knowledge.</p>
                <button className="pf-btn-primary" onClick={() => navigate('/exams')} style={{ fontSize: 12, padding: '7px 16px', width: '100%', justifyContent: 'center' }}>
                  View Exams <ChevronRight size={13} />
                </button>
              </>
            )}
          </Card>

          {interviewHistory.length > 0 && (
            <Card padding="20px">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Mic size={15} style={{ color: 'var(--purple)' }} />
                <h4 style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 600, letterSpacing: '-0.015em' }}>Recent Interviews</h4>
              </div>
              {interviewHistory.slice(0, 4).map((iv, i) => {
                const score = iv.overall_score ?? iv.final_report?.overall_score;
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: i < 3 ? '1px solid var(--border)' : 'none' }}>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{iv.role || iv.job_role || 'AI Interview'}</p>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{fmtDate(iv.created_at)}</p>
                    </div>
                    {score != null && <span style={{ fontSize: 12, fontWeight: 700, color: scoreColor(score), fontVariantNumeric: 'tabular-nums' }}>{Math.round(score)}%</span>}
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      </div>

      {/* ── Active Learning Roadmap ── */}
      <Card padding="24px" className="pf-fade-up pf-fade-up-delay-3">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={15} style={{ color: 'var(--accent)' }} />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em' }}>Active Learning Roadmap</h3>
          </div>
          {roadmap && (
            <button className="pf-btn-secondary" style={{ fontSize: 12, padding: '6px 12px', color: 'var(--red)' }}
              onClick={async () => {
                try {
                  await axios.delete('/api/candidate/roadmap');
                  setRoadmap(null);
                  toast.success('Roadmap removed');
                } catch { toast.error('Failed to remove roadmap'); }
              }}>
              <Trash2 size={12} /> Remove
            </button>
          )}
        </div>

        {roadmap ? (
          <>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4, letterSpacing: '-0.01em' }}>{roadmap.title}</p>
            {roadmap.description && <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.5, letterSpacing: '-0.006em' }}>{roadmap.description}</p>}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{completedCount} of {planSteps.length} steps completed</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>{planProgress}%</span>
            </div>
            <div className="pf-progress-track" style={{ marginBottom: 20 }}>
              <div className="pf-progress-fill" style={{ width: `${planProgress}%`, background: 'var(--accent)' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {planSteps.map(step => (
                <div key={step.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: step.completed ? 'var(--green-light)' : 'var(--bg-surface-2)', borderRadius: 'var(--radius-md)', cursor: 'pointer', transition: 'background 0.15s ease', border: step.completed ? '1px solid rgba(22,163,74,0.15)' : '1px solid transparent' }}
                  onClick={() => toggleStep(step.id, step.completed)}>
                  {step.completed
                    ? <CheckSquare size={17} style={{ color: 'var(--green)', flexShrink: 0 }} />
                    : <Square      size={17} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}
                  <p style={{ flex: 1, fontSize: 13, color: step.completed ? 'var(--green)' : 'var(--text-primary)', textDecoration: step.completed ? 'line-through' : 'none', lineHeight: 1.4, letterSpacing: '-0.006em' }}>{step.title}</p>
                  {step.priority && <Badge variant={step.priority === 'High' ? 'red' : step.priority === 'Medium' ? 'blue' : 'gray'}>{step.priority}</Badge>}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '32px 0', textAlign: 'center' }}>
            <BookOpen size={32} style={{ color: 'var(--text-muted)', opacity: 0.3 }} />
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, maxWidth: 360, letterSpacing: '-0.006em' }}>
              No active roadmap. Analyse a resume and click <strong>"Follow This Plan"</strong> to start tracking here.
            </p>
            <button className="pf-btn-primary" onClick={() => navigate('/resume/upload')} style={{ fontSize: 13 }}>
              Analyse Resume
            </button>
          </div>
        )}
      </Card>

    </div>
  );
}
