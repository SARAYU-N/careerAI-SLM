import React, { useState } from 'react';
import jsPDF from 'jspdf';
import { useNavigate } from 'react-router-dom';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { CheckCircle, AlertCircle, Lightbulb, RotateCcw, Trophy, TrendingUp, MessageCircle, ChevronRight, Download, ChevronDown, ChevronUp, Award } from 'lucide-react';
import { useInterview } from '../../context/InterviewContext';
import Card from '../../components/shared/Card';
import Badge from '../../components/shared/Badge';

const scoreColor   = (s) => s >= 80 ? 'var(--green)'  : s >= 60 ? 'var(--accent)' : s >= 40 ? 'var(--purple)' : 'var(--red)';
const scoreVariant = (s) => s >= 80 ? 'green'          : s >= 60 ? 'blue'          : s >= 40 ? 'purple'        : 'red';
const scoreLabel   = (s) => s >= 80 ? 'Excellent'      : s >= 60 ? 'Good'          : s >= 40 ? 'Fair'         : 'Needs Work';

// Normalise a raw 0-12 rubric score to 0-100
const normScore = (raw) => Math.min(100, Math.round(((raw ?? 0) / 12) * 100));

function ScoreCircle({ score }) {
  const pct = Math.round(score || 0);
  const R = 46, CIRC = 2 * Math.PI * R;
  const color = scoreColor(pct);
  return (
    <div style={{ position: 'relative', width: 120, height: 120 }}>
      <svg width="120" height="120" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--border)" strokeWidth="10" />
        <circle cx="60" cy="60" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct / 100)}
          style={{ transition: 'stroke-dashoffset 1.5s cubic-bezier(0.4,0,0.2,1)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{pct}</span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>/ 100</span>
      </div>
    </div>
  );
}

function InfoCard({ icon: Icon, title, items, borderColor, bgColor }) {
  return (
    <Card padding="20px 24px" style={{ borderLeft: `3px solid ${borderColor}`, height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <div style={{ width: 28, height: 28, background: bgColor, borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={14} style={{ color: borderColor }} />
        </div>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>{title}</h3>
      </div>
      {items?.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map((item, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '8px 10px', background: bgColor, borderRadius: 'var(--radius-sm)' }}>
              <Icon size={13} style={{ color: borderColor, marginTop: 2, flexShrink: 0 }} />
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{item}</p>
            </div>
          ))}
        </div>
      ) : (
        <p style={{ fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic' }}>None identified.</p>
      )}
    </Card>
  );
}

const RADAR_DATA = (transcript) => {
  const axes = [
    { label: 'Correctness',     key: 'correctness'     },
    { label: 'Completeness',    key: 'completeness'    },
    { label: 'Technical Depth', key: 'technical_depth' },
    { label: 'Clarity',         key: 'clarity'         },
  ];

  if (!transcript.length) {
    return axes.map(({ label }) => ({ subject: label, A: 0, fullMark: 100 }));
  }

  return axes.map(({ label, key }) => {
    const vals = transcript
      .map(t => t.evaluation?.[key])
      .filter(v => typeof v === 'number');
    const rawAvg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    return { subject: label, A: Math.min(100, Math.round((rawAvg / 3) * 100)), fullMark: 100 };
  });
};

/* ── Dimension chip helper ── */
function DimChip({ label, value, max = 3 }) {
  const pct = Math.round((value / max) * 100);
  const col = pct >= 80 ? 'var(--green)' : pct >= 55 ? 'var(--accent)' : pct >= 33 ? 'var(--purple)' : 'var(--red)';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 20,
      background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
      fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)',
    }}>
      {label}: <span style={{ color: col }}>{value}/{max}</span>
    </span>
  );
}

export default function InterviewReport() {
  const navigate = useNavigate();
  const { session, clearSession } = useInterview();
  const [expanded, setExpanded] = useState(null);
  const [downloading, setDownloading] = useState(false);

  if (!session) return (
    <div style={{ maxWidth: 500, margin: '60px auto', textAlign: 'center' }}>
      <Card padding="40px">
        <p style={{ fontSize: 15, color: 'var(--text-secondary)', marginBottom: 20 }}>No session data available.</p>
        <button className="pf-btn-primary" onClick={() => navigate('/interview')}>Start New Interview</button>
      </Card>
    </div>
  );

  const report     = session.final_report || {};
  const avgScore   = report.average_score  || 0;
  const totalScore = report.total_score    || 0;
  const qAsked     = report.questions_asked || session.questions_asked || 0;
  const transcript = session.transcript || [];
  const radarData  = RADAR_DATA(transcript);

  const handleStartNew = () => { clearSession(); navigate('/interview'); };

  /* ── Programmatic PDF — no screenshot, full text content ── */
  const handleDownloadPDF = () => {
    setDownloading(true);
    try {
      const pdf      = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const margin   = 16;
      const pageW    = 210;
      const usableW  = pageW - margin * 2;
      const lineH    = 6;
      const smallH   = 5;
      let y          = margin;

      const checkY = (needed = 20) => {
        if (y + needed > 282) { pdf.addPage(); y = margin; }
      };

      /* Title */
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.setTextColor(15, 23, 42);
      pdf.text('Interview Performance Report', margin, y);
      y += 9;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`,
        margin, y,
      );
      y += lineH;
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, y, pageW - margin, y);
      y += 8;

      /* Score overview */
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42);
      pdf.text('Score Overview', margin, y);
      y += 7;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(51, 65, 85);
      pdf.text(`Average Score:   ${Math.round(avgScore)} / 100  —  ${scoreLabel(Math.round(avgScore))}`, margin, y);
      y += lineH;
      pdf.text(`Total Points:    ${Math.round(totalScore)}`, margin, y);
      y += lineH;
      pdf.text(`Questions Asked: ${qAsked}`, margin, y);
      y += 10;

      /* Strengths */
      if (report.strengths?.length) {
        checkY(20);
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(5, 150, 105);
        pdf.text('Strengths', margin, y); y += 6;
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(51, 65, 85);
        report.strengths.forEach(s => {
          const lines = pdf.splitTextToSize(`• ${s}`, usableW);
          checkY(lines.length * smallH + 2);
          pdf.text(lines, margin, y);
          y += lines.length * smallH + 1;
        });
        y += 4;
      }

      /* Weaknesses */
      if (report.weaknesses?.length) {
        checkY(20);
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(217, 119, 6);
        pdf.text('Areas to Improve', margin, y); y += 6;
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(51, 65, 85);
        report.weaknesses.forEach(w => {
          const lines = pdf.splitTextToSize(`• ${w}`, usableW);
          checkY(lines.length * smallH + 2);
          pdf.text(lines, margin, y);
          y += lines.length * smallH + 1;
        });
        y += 4;
      }

      /* Recommendations */
      if (report.recommendations?.length) {
        checkY(20);
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(99, 102, 241);
        pdf.text('Recommendations', margin, y); y += 6;
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(51, 65, 85);
        report.recommendations.forEach(r => {
          const lines = pdf.splitTextToSize(`• ${r}`, usableW);
          checkY(lines.length * smallH + 2);
          pdf.text(lines, margin, y);
          y += lines.length * smallH + 1;
        });
        y += 4;
      }

      /* Q&A Breakdown */
      if (transcript.length > 0) {
        checkY(20);
        pdf.setDrawColor(226, 232, 240);
        pdf.line(margin, y, pageW - margin, y);
        y += 8;
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(15, 23, 42);
        pdf.text('Question & Answer Breakdown', margin, y);
        y += 10;

        transcript.forEach((item, i) => {
          const ev   = item.evaluation || {};
          const qPct = normScore(ev.total_score);

          checkY(40);

          /* Q header */
          pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(99, 102, 241);
          pdf.text(`Q${i + 1}  —  Score: ${qPct}/100`, margin, y);
          y += 6;

          /* Question text */
          pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(15, 23, 42);
          const qLines = pdf.splitTextToSize(item.question || '(No question)', usableW);
          checkY(qLines.length * smallH + 4);
          pdf.text(qLines, margin, y);
          y += qLines.length * smallH + 4;

          /* Answer */
          pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139);
          pdf.text('Your Answer:', margin, y); y += 5;
          pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
          const aLines = pdf.splitTextToSize(item.answer || '(No answer provided)', usableW);
          checkY(aLines.length * smallH + 4);
          pdf.text(aLines, margin, y);
          y += aLines.length * smallH + 4;

          /* Evaluation scores */
          if (ev.total_score !== undefined) {
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139);
            pdf.text('Evaluation:', margin, y); y += 5;
            pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
            pdf.text(
              [
                `Correctness: ${ev.correctness ?? 0}/3`,
                `Completeness: ${ev.completeness ?? 0}/3`,
                `Technical Depth: ${ev.technical_depth ?? 0}/3`,
                `Clarity: ${ev.clarity ?? 0}/3`,
              ].join('    '),
              margin, y,
            );
            y += 5;
          }

          /* Feedback / Guidance */
          if (ev.feedback) {
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139);
            pdf.text('Feedback & Guidance:', margin, y); y += 5;
            pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
            const fbLines = pdf.splitTextToSize(ev.feedback, usableW);
            checkY(fbLines.length * smallH + 4);
            pdf.text(fbLines, margin, y);
            y += fbLines.length * smallH + 4;
          }

          /* Per-question strengths/weaknesses */
          if (ev.strengths?.length) {
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(5, 150, 105);
            pdf.text('Strengths:', margin, y); y += 5;
            pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
            ev.strengths.forEach(s => {
              const sl = pdf.splitTextToSize(`• ${s}`, usableW);
              checkY(sl.length * smallH + 1);
              pdf.text(sl, margin, y);
              y += sl.length * smallH + 1;
            });
            y += 2;
          }
          if (ev.weaknesses?.length) {
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(217, 119, 6);
            pdf.text('To Improve:', margin, y); y += 5;
            pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(51, 65, 85);
            ev.weaknesses.forEach(w => {
              const wl = pdf.splitTextToSize(`• ${w}`, usableW);
              checkY(wl.length * smallH + 1);
              pdf.text(wl, margin, y);
              y += wl.length * smallH + 1;
            });
            y += 2;
          }

          pdf.setDrawColor(241, 245, 249);
          pdf.line(margin, y, pageW - margin, y);
          y += 6;
        });
      }

      pdf.save('interview-report.pdf');
    } catch (err) {
      console.error('PDF generation error:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>

      {/* Header */}
      <div className="pf-fade-up" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={22} style={{ color: 'var(--accent)' }} /> Interview Complete
          </h2>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>Here's your comprehensive performance report.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="pf-btn-secondary" onClick={handleDownloadPDF} disabled={downloading}>
            <Download size={14} />{downloading ? 'Generating…' : 'Download Report'}
          </button>
          <button className="pf-btn-secondary" onClick={handleStartNew}><RotateCcw size={14} /> New Interview</button>
          <button className="pf-btn-primary" onClick={() => navigate('/dashboard')}>Dashboard <ChevronRight size={14} /></button>
        </div>
      </div>

      {/* Score hero + radar */}
      <div className="pf-fade-up pf-fade-up-delay-1" style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 20, marginBottom: 20 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding="28px" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, minWidth: 180 }}>
            <ScoreCircle score={avgScore} />
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Average Score</p>
            <Badge variant={scoreVariant(Math.round(avgScore))}>{scoreLabel(Math.round(avgScore))}</Badge>
          </Card>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="pf-stat-card"><Award size={16} style={{ color: 'var(--accent)', marginBottom: 8 }} /><div className="stat-value">{Math.round(totalScore)}</div><div className="stat-label">Total Points</div></div>
            <div className="pf-stat-card"><MessageCircle size={16} style={{ color: 'var(--purple)', marginBottom: 8 }} /><div className="stat-value">{qAsked}</div><div className="stat-label">Questions</div></div>
            <div className="pf-stat-card" style={{ gridColumn: '1 / -1' }}><TrendingUp size={16} style={{ color: 'var(--green)', marginBottom: 8 }} /><div className="stat-value">{avgScore >= 70 ? 'Ready' : 'Growing'}</div><div className="stat-label">Status</div></div>
          </div>
        </div>

        <Card padding="24px">
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Performance Radar</h3>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
                <PolarGrid stroke="var(--border)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="Score" dataKey="A" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.25} />
                <Tooltip contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* 3 info cards */}
      <div className="pf-fade-up pf-fade-up-delay-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 20 }}>
        <InfoCard icon={CheckCircle} title="Strengths"        items={report.strengths}       borderColor="var(--green)"  bgColor="var(--green-light)"  />
        <InfoCard icon={AlertCircle} title="Areas to Improve" items={report.weaknesses}      borderColor="var(--red)"    bgColor="var(--red-light)"    />
        <InfoCard icon={Lightbulb}   title="Recommendations"  items={report.recommendations} borderColor="var(--accent)" bgColor="var(--accent-light)" />
      </div>

      {/* Q&A Breakdown */}
      {transcript.length > 0 && (
        <Card padding="0" className="pf-fade-up pf-fade-up-delay-3" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border)', background: 'var(--bg-surface-2)' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600 }}>Q&A Breakdown</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Review each question, your answer, evaluation scores, and AI feedback.</p>
          </div>

          {transcript.map((item, i) => {
            const ev   = item.evaluation || {};
            const qs   = normScore(ev.total_score);
            const isOpen = expanded === i;

            return (
              <div key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                {/* Row header */}
                <div
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', cursor: 'pointer', transition: 'background 0.18s' }}
                  onClick={() => setExpanded(isOpen ? null : i)}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ width: 24, height: 24, borderRadius: 'var(--radius-sm)', background: 'var(--accent-light)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{i + 1}</span>
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{item.question}</p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Badge variant={scoreVariant(qs)}>{qs}/100</Badge>
                    {isOpen ? <ChevronUp size={16} style={{ color: 'var(--text-muted)' }} /> : <ChevronDown size={16} style={{ color: 'var(--text-muted)' }} />}
                  </div>
                </div>

                {/* Expanded detail */}
                {isOpen && (
                  <div style={{ padding: '0 24px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>

                    {/* Answer */}
                    <div style={{ padding: '10px 14px', background: 'var(--bg-surface-2)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 4 }}>Your Answer</p>
                      {item.answer || <span style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>No answer provided</span>}
                    </div>

                    {/* Evaluation dimension chips */}
                    {ev.total_score !== undefined && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <DimChip label="Correctness"     value={ev.correctness     ?? 0} />
                        <DimChip label="Completeness"    value={ev.completeness    ?? 0} />
                        <DimChip label="Technical Depth" value={ev.technical_depth ?? 0} />
                        <DimChip label="Clarity"         value={ev.clarity         ?? 0} />
                      </div>
                    )}

                    {/* AI feedback / guidance */}
                    {ev.feedback && (
                      <div style={{ padding: '10px 14px', borderLeft: '3px solid var(--accent)', background: 'var(--accent-light)', borderRadius: '0 var(--radius-sm) var(--radius-sm) 0', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                        <Lightbulb size={13} style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--accent)', marginBottom: 4 }}>Feedback & Guidance</p>
                          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{ev.feedback}</p>
                        </div>
                      </div>
                    )}

                    {/* Per-question strengths & weaknesses */}
                    {(ev.strengths?.length > 0 || ev.weaknesses?.length > 0) && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        {ev.strengths?.length > 0 && (
                          <div style={{ padding: '10px 12px', background: 'var(--green-light)', borderRadius: 'var(--radius-sm)' }}>
                            <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--green)', marginBottom: 6 }}>Strengths</p>
                            {ev.strengths.map((s, si) => (
                              <p key={si} style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 2 }}>• {s}</p>
                            ))}
                          </div>
                        )}
                        {ev.weaknesses?.length > 0 && (
                          <div style={{ padding: '10px 12px', background: 'var(--red-light)', borderRadius: 'var(--radius-sm)' }}>
                            <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--red)', marginBottom: 6 }}>To Improve</p>
                            {ev.weaknesses.map((w, wi) => (
                              <p key={wi} style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 2 }}>• {w}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
