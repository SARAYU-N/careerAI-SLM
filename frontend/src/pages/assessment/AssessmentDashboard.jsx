import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { FileUp, Brain, ArrowRight, CheckCircle2, Zap, BookOpen } from 'lucide-react';
import Card from '../../components/shared/Card';

const QUESTION_COUNTS = [5, 10, 15, 20];
const DIFFICULTIES     = ['Easy', 'Medium', 'Hard'];
const SOURCE_MODES     = [
  { key: 'document', label: 'Upload Document', icon: FileUp, desc: 'Generate from PDF, DOCX, PPTX' },
  { key: 'topic',    label: 'Enter Topic',     icon: BookOpen, desc: 'Generate from any topic' },
];

const TIPS_DOC = [
  'Upload PDFs or DOCX for best accuracy.',
  'Choose higher difficulty to test advanced understanding.',
  'More questions give a more thorough assessment.',
];
const TIPS_TOPIC = [
  'Be specific: "React useEffect Hook" works better than just "React".',
  'Harder difficulty generates scenario-based and edge-case questions.',
  'The AI draws from real-world industry knowledge.',
];

export default function AssessmentDashboard() {
  const navigate  = useNavigate();
  const fileRef   = useRef(null);
  const [sourceMode, setSourceMode] = useState('document');
  const [file,    setFile]    = useState(null);
  const [topic,   setTopic]   = useState('');
  const [loading, setLoading] = useState(false);
  const [drag,    setDrag]    = useState(false);
  const [config,  setConfig]  = useState({ mcq_count: 10, difficulty: 'Medium' });

  const handleFileChange = (e) => { const f = e.target.files?.[0]; if (f) setFile(f); };
  const handleDrop = (e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) setFile(f); };

  const isReady = sourceMode === 'document' ? !!file : topic.trim().length >= 2;

  const handleStart = async (e) => {
    e.preventDefault();
    if (sourceMode === 'document' && !file) { toast.error('Please upload a document first.'); return; }
    if (sourceMode === 'topic' && !topic.trim()) { toast.error('Please enter a topic.'); return; }
    setLoading(true);

    try {
      const token = localStorage.getItem('access_token');
      let res;
      if (sourceMode === 'document') {
        const formData = new FormData();
        formData.append('document', file);
        formData.append('mcq_count', config.mcq_count);
        formData.append('difficulty', config.difficulty.toLowerCase());
        formData.append('mode', 'quiz');
        res = await fetch('/api/assessment/generate/adaptive', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      } else {
        res = await fetch('/api/assessment/generate/topic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            topic:      topic.trim(),
            mcq_count:  config.mcq_count,
            difficulty: config.difficulty.toLowerCase(),
            mode:       'quiz',
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to generate assessment');
      if (data.status === 'queued_for_review') { toast.success('Assessment queued for review.'); }
      else { localStorage.setItem('current_assessment', JSON.stringify(data)); navigate('/assessment/take'); }
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  };

  const TIPS = sourceMode === 'document' ? TIPS_DOC : TIPS_TOPIC;

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <div className="pf-fade-up" style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, marginBottom: 6 }}>Self Assessment</h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Upload any study document and generate personalized MCQ questions.</p>
      </div>

      <form onSubmit={handleStart} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Source mode toggle */}
        <Card padding="24px" className="pf-fade-up pf-fade-up-delay-1">
          <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 14, color: 'var(--text-primary)' }}>Step 1 — Choose Source</p>
          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden', marginBottom: 20 }}>
            {SOURCE_MODES.map((m, i) => {
              const sel = sourceMode === m.key;
              const Icon = m.icon;
              return (
                <button key={m.key} type="button" onClick={() => setSourceMode(m.key)}
                  style={{
                    flex: 1, padding: '12px 16px', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    background: sel ? 'var(--accent)' : 'var(--bg-surface-2)',
                    color: sel ? '#fff' : 'var(--text-secondary)',
                    border: 'none',
                    borderLeft: i > 0 ? '1px solid var(--border)' : 'none',
                    transition: 'all 0.18s ease',
                    fontSize: 13, fontWeight: 600,
                  }}>
                  <Icon size={16} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {sourceMode === 'document' ? (
            <div
              className={`pf-upload-zone ${drag ? 'drag-over' : ''} ${file ? 'has-file' : ''}`}
              style={{ minHeight: 140, gap: 10, cursor: 'pointer' }}
              onClick={() => !file && fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={handleDrop}>
              {file ? (
                <>
                  <CheckCircle2 size={32} style={{ color: 'var(--green)' }} />
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--green)' }}>{file.name}</p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{(file.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <button type="button" onClick={(e) => { e.stopPropagation(); setFile(null); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--red)', fontSize: 12, fontWeight: 600 }}>
                    Remove file
                  </button>
                </>
              ) : (
                <>
                  <div style={{ width: 52, height: 52, background: 'var(--accent-light)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <FileUp size={24} style={{ color: 'var(--accent)' }} />
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                      Drop PDF/DOCX here <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>or click to browse</span>
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>PDF, DOCX, PPTX, or TXT (max 10 MB)</p>
                  </div>
                </>
              )}
              <input ref={fileRef} type="file" style={{ display: 'none' }} accept=".pdf,.docx,.pptx,.txt" onChange={handleFileChange} />
            </div>
          ) : (
            <div>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. React Hooks, Java Multithreading, Python Decorators..."
                maxLength={200}
                style={{
                  width: '100%', padding: '14px 16px', fontSize: 15,
                  border: '1.5px solid var(--border)', borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface)', color: 'var(--text-primary)',
                  fontFamily: 'var(--font-body)', outline: 'none',
                  transition: 'border-color 0.2s',
                }}
                onFocus={(e) => e.target.style.borderColor = 'var(--accent)'}
                onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
              />
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                The AI generates questions from its own knowledge — no document needed.
              </p>
            </div>
          )}
        </Card>

        {/* Configuration */}
        <Card padding="24px" className="pf-fade-up pf-fade-up-delay-2">
          <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 20, color: 'var(--text-primary)' }}>Step 2 — Assessment Configuration</p>

          {/* Number of questions */}
          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10 }}>
              Number of Questions
            </label>
            <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              {QUESTION_COUNTS.map((n, i) => {
                const sel = config.mcq_count === n;
                return (
                  <button key={n} type="button" onClick={() => setConfig({ ...config, mcq_count: n })}
                    style={{
                      flex: 1, padding: '10px 0', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                      background: sel ? 'var(--accent)' : 'var(--bg-surface-2)',
                      color: sel ? '#fff' : 'var(--text-secondary)',
                      border: 'none',
                      borderLeft: i > 0 ? '1px solid var(--border)' : 'none',
                      transition: 'all 0.18s ease',
                    }}>
                    {n}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10 }}>
              Difficulty
            </label>
            <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              {DIFFICULTIES.map((d, i) => {
                const sel = config.difficulty === d;
                const selColor = d === 'Easy' ? '#059669' : d === 'Medium' ? '#D97706' : '#DC2626';
                return (
                  <button key={d} type="button" onClick={() => setConfig({ ...config, difficulty: d })}
                    style={{
                      flex: 1, padding: '10px 0', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                      background: sel ? selColor : 'var(--bg-surface-2)',
                      color: sel ? '#fff' : 'var(--text-secondary)',
                      border: 'none',
                      borderLeft: i > 0 ? '1px solid var(--border)' : 'none',
                      transition: 'all 0.18s ease',
                    }}>
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Tips */}
        <Card padding="18px 24px" className="pf-fade-up pf-fade-up-delay-3" style={{ background: 'var(--accent-light)', border: '1px solid rgba(44,95,138,0.15)' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Zap size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Pro Tips</p>
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                {TIPS.map((t, i) => (
                  <p key={i} style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                    <CheckCircle2 size={13} style={{ marginTop: 2, flexShrink: 0, color: 'var(--accent)' }} />{t}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Submit */}
        <button type="submit" disabled={loading || !isReady} className="pf-btn-primary"
          style={{ width: '100%', justifyContent: 'center', padding: '15px', fontSize: 15, fontWeight: 700 }}>
          {loading
            ? <><div className="pf-spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> Generating…</>
            : <><Brain size={18} /> Generate {config.mcq_count} {config.difficulty} Questions {sourceMode === 'topic' && topic.trim() ? `on "${topic.trim().slice(0, 30)}${topic.trim().length > 30 ? '…' : ''}"` : ''} <ArrowRight size={16} /></>}
        </button>
      </form>
    </div>
  );
}
