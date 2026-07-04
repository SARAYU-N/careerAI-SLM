import React, { useState, useEffect, useRef } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { Trophy, Clock, ArrowLeft, Download, RefreshCw, CheckCircle2, XCircle, AlertCircle, ChevronDown, ChevronUp, Brain, Zap, BookOpen, TrendingUp } from 'lucide-react';
import { CircularProgressbar, buildStyles } from 'react-circular-progressbar';
import 'react-circular-progressbar/dist/styles.css';
import Card from '../../components/shared/Card';
import Badge from '../../components/shared/Badge';

const scoreColor  = (s) => s >= 80 ? 'var(--green)' : s >= 60 ? 'var(--accent)' : s >= 40 ? 'var(--amber)' : 'var(--red)';
const scoreVariant = (s) => s >= 80 ? 'green' : s >= 60 ? 'blue' : s >= 40 ? 'amber' : 'red';

export default function AssessmentResults() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [results,     setResults]     = useState(null);
  const [expanded,    setExpanded]    = useState(null);
  const [downloading, setDownloading] = useState(false);
  const reportRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem('assessment_results');
    if (!saved) { navigate('/assessment'); return; }
    setResults(JSON.parse(saved));
  }, [navigate]);

  if (!results) return null;

  const {
    performance_analytics   = {},
    learning_analytics      = { knowledge_area_analysis: {} },
    adaptive_recommendations = { focus_areas: [], study_suggestions: [] },
    detailed_results        = [],
  } = results;

  const overallScore     = performance_analytics.overall_score     ?? 0;
  const questionsCorrect = performance_analytics.questions_correct ?? 0;
  const questionsTotal   = performance_analytics.questions_total   ?? 0;
  const timeTaken        = performance_analytics.time_taken_minutes ?? 0;
  const accuracy         = questionsTotal > 0 ? Math.round((questionsCorrect / questionsTotal) * 100) : 0;

  const kaMap = learning_analytics.knowledge_area_analysis || {};
  const kaEntries = Object.entries(kaMap);

  const knowledgeData = kaEntries.map(([area, stats]) => ({
    subject: area,
    A: typeof stats.success_rate === 'number'
      ? Math.min(100, Math.max(0, stats.success_rate > 1 ? stats.success_rate : Math.round(stats.success_rate * 100)))
      : 0,
    fullMark: 100,
  }));

  let radarData;
  if (kaEntries.length >= 2) {
    radarData = kaEntries.slice(0, 6).map(([area, stats]) => ({
      subject: area.length > 18 ? area.slice(0, 16) + '…' : area,
      A: typeof stats.success_rate === 'number'
        ? Math.min(100, Math.max(0, stats.success_rate > 1 ? stats.success_rate : Math.round(stats.success_rate * 100)))
        : 0,
      fullMark: 100,
    }));
  } else {
    const byDifficulty = {};
    detailed_results.forEach(r => {
      const d = r.difficulty_level || 'General';
      const key = typeof d === 'string' ? d.charAt(0).toUpperCase() + d.slice(1).toLowerCase() : 'General';
      if (!byDifficulty[key]) byDifficulty[key] = { total: 0, correct: 0 };
      byDifficulty[key].total++;
      if (r.is_correct) byDifficulty[key].correct++;
    });
    const entries = Object.entries(byDifficulty);
    radarData = entries.length >= 2
      ? entries.map(([label, s]) => ({ subject: label, A: Math.round((s.correct / s.total) * 100), fullMark: 100 }))
      : [
          { subject: 'Accuracy', A: accuracy, fullMark: 100 },
          { subject: 'Score', A: Math.round(overallScore), fullMark: 100 },
          { subject: 'Completion', A: 100, fullMark: 100 },
        ];
  }

  const handleDownloadPDF = async () => {
    setDownloading(true);
    try {
      await document.fonts.ready;
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        imageTimeout: 5000,
        onclone: (doc) => {
          doc.documentElement.style.setProperty('--text-primary', '#0f172a');
          doc.documentElement.style.setProperty('--text-secondary', '#334155');
          doc.documentElement.style.setProperty('--text-muted', '#64748b');
          doc.documentElement.style.setProperty('--bg-surface', '#ffffff');
          doc.documentElement.style.setProperty('--bg-surface-2', '#f8fafc');
          doc.documentElement.style.setProperty('--border', '#e2e8f0');
        },
      });
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const imgW = 210, imgH = (canvas.height * imgW) / canvas.width;
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, imgW, imgH);
      const candidateName = (user?.full_name || 'candidate').toLowerCase().replace(/\s+/g, '_');
      pdf.save(`${candidateName}_assessment_report.pdf`);
    } catch { alert('Failed to download PDF.'); }
    finally { setDownloading(false); }
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }} ref={reportRef}>

      {/* Header */}
      <div className="pf-fade-up" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
        <div>
          <button onClick={() => navigate('/assessment')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 13, marginBottom: 6 }}>
            <ArrowLeft size={14} /> Back to Assessments
          </button>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700 }}>Performance Analytics</h2>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="pf-btn-secondary" onClick={handleDownloadPDF} disabled={downloading}>
            {downloading ? <RefreshCw size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Download size={14} />}
            {downloading ? 'Generating…' : 'Download Results'}
          </button>
          <button className="pf-btn-primary" onClick={() => navigate('/assessment')}>
            <RefreshCw size={14} /> New Assessment
          </button>
        </div>
      </div>

      {/* Score summary: circular + radar */}
      <div className="pf-fade-up pf-fade-up-delay-1" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 20, marginBottom: 20 }}>
        {/* Left: score + stat chips */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding="28px" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 190, gap: 10 }}>
            <div style={{ width: 110, height: 110 }}>
              <CircularProgressbar value={overallScore} text={`${overallScore}%`}
                styles={buildStyles({ pathColor: scoreColor(overallScore), textColor: 'var(--text-primary)', trailColor: 'var(--bg-surface-3)', textSize: '22px', pathTransitionDuration: 1.5 })} />
            </div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Overall Score</p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{questionsCorrect}/{questionsTotal} Correct</p>
            <Badge variant={scoreVariant(overallScore)}>Accuracy: {accuracy}%</Badge>
          </Card>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="pf-stat-card"><Trophy size={16} style={{ color: 'var(--green)', marginBottom: 8 }} /><div className="stat-value">Level 4</div><div className="stat-label">Knowledge Streak</div></div>
            <div className="pf-stat-card"><Clock size={16} style={{ color: 'var(--accent)', marginBottom: 8 }} /><div className="stat-value">{timeTaken}m</div><div className="stat-label">Time Taken</div></div>
            <div className="pf-stat-card" style={{ gridColumn: '1 / -1' }}><Zap size={16} style={{ color: 'var(--amber)', marginBottom: 8 }} /><div className="stat-value">+12%</div><div className="stat-label">Improvement</div></div>
          </div>
        </div>

        {/* Right: radar chart */}
        <Card padding="24px">
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Knowledge Radar</h3>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
                <PolarGrid stroke="var(--border)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="Mastery" dataKey="A" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.25} />
                <Tooltip contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Knowledge chart + recommendations */}
      <div className="pf-fade-up pf-fade-up-delay-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
        <Card padding="24px">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Brain size={15} style={{ color: 'var(--accent)' }} />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>Knowledge Map</h3>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              {knowledgeData.length >= 3 ? (
                <RadarChart cx="50%" cy="50%" outerRadius="75%" data={knowledgeData}>
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar name="Mastery" dataKey="A" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.2} />
                  <Tooltip />
                </RadarChart>
              ) : (
                <BarChart data={knowledgeData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="subject" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip cursor={{ fill: 'var(--bg-surface-2)' }} />
                  <Bar dataKey="A" name="Mastery %" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </Card>

        <Card padding="24px">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <TrendingUp size={15} style={{ color: 'var(--green)' }} />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>Recommendations</h3>
          </div>
          <div style={{ marginBottom: 14 }}>
            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>Focus Areas</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(adaptive_recommendations.focus_areas || []).map((area, i) => <Badge key={i} variant="blue">{area}</Badge>)}
              {!adaptive_recommendations.focus_areas?.length && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>None identified.</span>}
            </div>
          </div>
          <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>Study Suggestions</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(adaptive_recommendations.study_suggestions || []).map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px', background: 'var(--bg-surface-2)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-secondary)' }}>
                <BookOpen size={13} style={{ color: 'var(--amber)', marginTop: 2, flexShrink: 0 }} />{s}
              </div>
            ))}
            {!adaptive_recommendations.study_suggestions?.length && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>No suggestions yet.</span>}
          </div>
        </Card>
      </div>

      {/* Q&A Breakdown */}
      <Card padding="0" className="pf-fade-up pf-fade-up-delay-3" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border)', background: 'var(--bg-surface-2)' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>Detailed Question Analysis</h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Review your answers and AI-generated explanations.</p>
        </div>
        {detailed_results.map((result, idx) => {
          const isOpen = expanded === idx;
          return (
            <div key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', cursor: 'pointer', transition: 'background 0.18s' }}
                onClick={() => setExpanded(isOpen ? null : idx)}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 'var(--radius-sm)', background: result.is_correct ? 'var(--green-light)' : 'var(--red-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {result.is_correct ? <CheckCircle2 size={15} style={{ color: 'var(--green)' }} /> : <XCircle size={15} style={{ color: 'var(--red)' }} />}
                  </div>
                  <div>
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>{result.question_text}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Area: {result.knowledge_area}</p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Badge variant={result.is_correct ? 'green' : 'red'}>{result.is_correct ? 'Correct' : 'Incorrect'}</Badge>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{Math.round((result.confidence_score || 0) * 100)}% confidence</span>
                  {isOpen ? <ChevronUp size={16} style={{ color: 'var(--text-muted)' }} /> : <ChevronDown size={16} style={{ color: 'var(--text-muted)' }} />}
                </div>
              </div>
              {isOpen && (
                <div style={{ padding: '0 24px 20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* User answer */}
                    <div style={{ padding: '12px 14px', background: result.is_correct ? 'var(--green-light)' : 'var(--red-light)', borderRadius: 'var(--radius-sm)' }}>
                      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: result.is_correct ? 'var(--green)' : 'var(--red)', marginBottom: 4 }}>Your Answer</p>
                      <p style={{ fontSize: 13, fontWeight: 600, color: result.is_correct ? 'var(--green)' : 'var(--red)' }}>{result.user_answer || 'No answer provided'}</p>
                    </div>
                    {/* Correct answer — always shown */}
                    <div style={{ padding: '12px 14px', borderLeft: '3px solid var(--green)', background: 'var(--green-light)', borderRadius: '0 var(--radius-sm) var(--radius-sm) 0' }}>
                      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--green)', marginBottom: 4 }}>Correct Answer</p>
                      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>{result.correct_answer}</p>
                    </div>
                  </div>
                  {/* Explanation */}
                  <div style={{ padding: '12px 14px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                    <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <AlertCircle size={11} /> AI Explanation
                    </p>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, fontStyle: 'italic' }}>{result.explanation || 'No explanation available.'}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </div>
  );
}
