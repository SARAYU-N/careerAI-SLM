import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, FileText, MessageSquare, Mic, ChevronRight, AlertCircle, Loader2, Lightbulb } from 'lucide-react';
import { useInterview } from '../../context/InterviewContext';
import { useAuth } from '../../context/AuthContext';
import { interviewApi } from '../../services/interviewApi';
import Card from '../../components/shared/Card';

const LEVELS = ['Junior', 'Mid-Level', 'Senior', 'Lead', 'Principal'];

export default function InterviewSetup() {
  const navigate = useNavigate();
  const { setSessionData, setErrorMessage } = useInterview();
  const { user } = useAuth();
  const [interviewType, setInterviewType] = useState(null);
  const [role,          setRole]          = useState('');
  const [seniority,     setSeniority]     = useState('Mid-Level');
  const [resumeFile,    setResumeFile]    = useState(null);
  const [resumeSummary, setResumeSummary] = useState('');
  const [mode,          setMode]          = useState('text');
  const [maxQuestions,  setMaxQuestions]  = useState(6);
  const [loading,       setLoading]       = useState(false);
  const [localError,    setLocalError]    = useState(null);
  const fileRef = useRef(null);

  const handleStartRole = async () => {
    if (!role.trim()) { setLocalError('Please enter a job role.'); return; }
    setLoading(true); setLocalError(null);
    try {
      const fullRole = `${role.trim()} (${seniority})`;
      const response = await interviewApi.startRoleInterview(fullRole, mode, maxQuestions, user?.user_id);
      setSessionData(response.session);
      navigate('/interview/session');
    } catch (err) { setLocalError(err.message); setErrorMessage(err.message); }
    finally { setLoading(false); }
  };

  const handleStartResume = async () => {
    if (!resumeFile) { setLocalError('Please upload your resume.'); return; }
    if (!resumeSummary.trim()) { setLocalError('Please add your professional background.'); return; }
    setLoading(true); setLocalError(null);
    try {
      const response = await interviewApi.startResumeInterview(resumeFile, resumeSummary, mode, maxQuestions, user?.user_id);
      setSessionData(response.session);
      navigate('/interview/session');
    } catch (err) { setLocalError(err.message); setErrorMessage(err.message); }
    finally { setLoading(false); }
  };

  const ModeCard = ({ icon: Icon, title, desc, selected, onSelect }) => (
    <button
      onClick={onSelect}
      style={{
        flex: 1, padding: '28px 24px', textAlign: 'left', cursor: 'pointer',
        background: selected ? 'var(--accent-light)' : 'var(--bg-surface)',
        border: `2px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: 'var(--radius-lg)', transition: 'all 0.2s ease', outline: 'none',
      }}
    >
      <div style={{ width: 48, height: 48, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16, background: selected ? 'var(--accent)' : 'var(--bg-surface-2)', transition: 'all 0.2s ease' }}>
        <Icon size={22} style={{ color: selected ? '#fff' : 'var(--text-muted)' }} />
      </div>
      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, color: selected ? 'var(--accent)' : 'var(--text-primary)', marginBottom: 6 }}>{title}</h3>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.55 }}>{desc}</p>
    </button>
  );

  const canStart = interviewType === 'role' ? role.trim() : (resumeFile && resumeSummary.trim());

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      <div className="pf-fade-up" style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, marginBottom: 6 }}>AI Interview Setup</h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Choose your interview mode and configure the session below.</p>
      </div>

      {localError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'var(--red-light)', border: '1px solid rgba(192,57,43,0.2)', borderRadius: 'var(--radius-md)', marginBottom: 20, color: 'var(--red)', fontSize: 14 }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />{localError}
        </div>
      )}

      {/* Mode selector */}
      <Card padding="24px" style={{ marginBottom: 20 }} className="pf-fade-up pf-fade-up-delay-1">
        <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 14 }}>Interview Type</p>
        <div style={{ display: 'flex', gap: 16 }}>
          <ModeCard icon={Briefcase} title="Role-Based Interview" desc="Practice questions tailored to a specific job title and seniority level." selected={interviewType === 'role'} onSelect={() => { setInterviewType('role'); setLocalError(null); }} />
          <ModeCard icon={FileText}  title="Resume-Based Interview" desc="Get questions generated directly from your resume and experience." selected={interviewType === 'resume'} onSelect={() => { setInterviewType('resume'); setLocalError(null); }} />
        </div>
      </Card>

      {/* Role form */}
      {interviewType === 'role' && (
        <Card padding="24px" style={{ marginBottom: 20 }} className="pf-fade-up">
          <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 14, color: 'var(--text-primary)' }}>Role Details</p>
          <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Job Title</label>
              <input className="pf-input" value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Senior Software Engineer" />
            </div>
            <div style={{ width: 160 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Seniority Level</label>
              <select className="pf-input" value={seniority} onChange={(e) => setSeniority(e.target.value)}>
                {LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </div>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}><Lightbulb size={12} style={{ flexShrink: 0 }} /> The AI will generate domain-specific questions for this role and seniority.</p>
        </Card>
      )}

      {/* Resume form */}
      {interviewType === 'resume' && (
        <Card padding="24px" style={{ marginBottom: 20 }} className="pf-fade-up">
          <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 14, color: 'var(--text-primary)' }}>Resume Details</p>
          <div className={`pf-upload-zone ${resumeFile ? 'has-file' : ''}`} style={{ marginBottom: 16, minHeight: 100, gap: 8, cursor: 'pointer' }} onClick={() => !resumeFile && fileRef.current?.click()}>
            {resumeFile ? (
              <><FileText size={20} style={{ color: 'var(--green)' }} /><span style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>{resumeFile.name}</span><button type="button" onClick={(e) => { e.stopPropagation(); setResumeFile(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--red)', fontSize: 12 }}>Remove</button></>
            ) : (
              <><FileText size={20} style={{ color: 'var(--accent)' }} /><p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Drop PDF/DOCX here or click to browse</p></>
            )}
            <input ref={fileRef} type="file" style={{ display: 'none' }} accept=".pdf,.doc,.docx,.txt" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} />
          </div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Professional Background</label>
          <textarea className="pf-textarea" value={resumeSummary} onChange={(e) => setResumeSummary(e.target.value)} placeholder="Briefly describe your experience, skills, and achievements…" rows={4} />
        </Card>
      )}

      {/* Answer mode */}
      {interviewType && (
        <Card padding="24px" style={{ marginBottom: 24 }} className="pf-fade-up">
          <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 12 }}>Answer Mode</p>
          <div style={{ display: 'flex', gap: 12 }}>
            {[{ val: 'text', icon: MessageSquare, label: 'Text Mode', desc: 'Type your answers' }, { val: 'voice', icon: Mic, label: 'Voice Mode', desc: 'Speak your answers' }].map((m) => {
              const Icon = m.icon; const sel = mode === m.val;
              return (
                <button key={m.val} onClick={() => setMode(m.val)} style={{ flex: 1, padding: '14px 16px', background: sel ? 'var(--accent-light)' : 'var(--bg-surface-2)', border: `2px solid ${sel ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 'var(--radius-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, transition: 'all 0.2s ease' }}>
                  <Icon size={18} style={{ color: sel ? 'var(--accent)' : 'var(--text-muted)' }} />
                  <div style={{ textAlign: 'left' }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: sel ? 'var(--accent)' : 'var(--text-primary)' }}>{m.label}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* Question count */}
      {interviewType && (
        <Card padding="24px" style={{ marginBottom: 24 }} className="pf-fade-up">
          <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 12 }}>Session Length</p>
          <div style={{ display: 'flex', gap: 10 }}>
            {[
              { count: 4, label: '4 Questions', sub: '~12 min' },
              { count: 6, label: '6 Questions', sub: '~18 min' },
              { count: 8, label: '8 Questions', sub: '~24 min' },
              { count: 10, label: '10 Questions', sub: '~30 min' },
            ].map(({ count, label, sub }) => {
              const sel = maxQuestions === count;
              return (
                <button
                  key={count}
                  onClick={() => setMaxQuestions(count)}
                  style={{
                    flex: 1, padding: '12px 8px', textAlign: 'center', cursor: 'pointer',
                    background: sel ? 'var(--accent-light)' : 'var(--bg-surface-2)',
                    border: `2px solid ${sel ? 'var(--accent)' : 'var(--border)'}`,
                    borderRadius: 'var(--radius-md)', transition: 'all 0.18s ease', outline: 'none',
                  }}
                >
                  <p style={{ fontSize: 13, fontWeight: 700, color: sel ? 'var(--accent)' : 'var(--text-primary)', marginBottom: 2 }}>{label}</p>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{sub}</p>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* Start button */}
      {interviewType && (
        <button className="pf-btn-primary pf-fade-up" onClick={interviewType === 'role' ? handleStartRole : handleStartResume} disabled={loading || !canStart} style={{ width: '100%', justifyContent: 'center', padding: '15px', fontSize: 15, fontWeight: 700 }}>
          {loading ? <><Loader2 size={18} style={{ animation: 'spin 0.8s linear infinite' }} /> Starting…</> : <>Start Interview <ChevronRight size={16} /></>}
        </button>
      )}
    </div>
  );
}