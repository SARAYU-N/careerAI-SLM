import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText, Mic, ArrowRight, Sparkles, ArrowUpRight,
  BookOpen, Award, BrainCircuit, GraduationCap, BarChart3
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const FEATURES = [
  {
    icon: FileText,
    title: 'Resume Analysis',
    desc: 'AI-powered skill gap analysis against role expectations with actionable recommendations.',
    path: '/resume/upload',
    color: 'var(--accent)',
    bg: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)',
  },
  {
    icon: Mic,
    title: 'AI Interview',
    desc: 'Adaptive mock interviews with real-time feedback driven by your target role.',
    path: '/interview',
    color: 'var(--purple)',
    bg: 'linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%)',
  },
  {
    icon: GraduationCap,
    title: 'Learning Paths',
    desc: 'Personalized training roadmaps to close skill gaps and accelerate growth.',
    path: '/resume/recommendations',
    color: 'var(--teal)',
    bg: 'linear-gradient(135deg, #F0FDFA 0%, #CCFBF1 100%)',
  },
  {
    icon: BarChart3,
    title: 'Role Benchmark',
    desc: 'Compare your profile against job descriptions and see where you stand.',
    path: '/jd-compare',
    color: 'var(--amber)',
    bg: 'linear-gradient(135deg, #FEFCE8 0%, #FEF3C7 100%)',
  },
];

const QUICK_ACTIONS = [
  { icon: FileText, label: 'Upload Resume', path: '/resume/upload', color: 'var(--accent)' },
  { icon: Mic, label: 'Start Interview', path: '/interview', color: 'var(--purple)' },
  { icon: BookOpen, label: 'View Progress', path: '/progress', color: 'var(--teal)' },
  { icon: Award, label: 'Certifications', path: '/certifications', color: 'var(--amber)' },
];

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const firstName = user?.full_name?.split(' ')[0] || 'there';

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto' }}>

      {/* ── Hero ── */}
      <div className="pf-fade-up" style={{
        position: 'relative',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '48px 52px',
        marginBottom: 28,
        overflow: 'hidden',
      }}>
        <div style={{
          position: 'absolute', top: -80, right: -40,
          width: 300, height: 300,
          background: 'radial-gradient(circle, rgba(37,99,235,0.08) 0%, transparent 70%)',
          borderRadius: '50%', pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: -100, right: 120,
          width: 250, height: 250,
          background: 'radial-gradient(circle, rgba(124,58,237,0.06) 0%, transparent 70%)',
          borderRadius: '50%', pointerEvents: 'none',
        }} />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 560 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '5px 14px',
            background: 'linear-gradient(135deg, var(--accent-light), rgba(124,58,237,0.08))',
            color: 'var(--accent)',
            borderRadius: 100,
            fontSize: 11, fontWeight: 600,
            textTransform: 'uppercase', letterSpacing: '0.06em',
            marginBottom: 20, border: '1px solid rgba(37,99,235,0.1)',
          }}>
            <Sparkles size={12} />
            AI-Powered Career Platform
          </div>

          <h1 style={{
            fontFamily: 'var(--font-display)', fontSize: 34,
            fontWeight: 700, color: 'var(--text-primary)',
            lineHeight: 1.25, marginBottom: 10, letterSpacing: '-0.03em',
          }}>
            {getGreeting()}, {firstName}
          </h1>

          <p style={{
            fontSize: 15, color: 'var(--text-secondary)',
            lineHeight: 1.65, marginBottom: 32,
          }}>
            Analyse your resume, practice interviews, and track your growth — all powered by AI to accelerate your career.
          </p>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="pf-btn-primary"
              onClick={() => navigate('/resume/upload')}
              style={{
                fontSize: 13, padding: '10px 22px',
                background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))',
                boxShadow: '0 2px 8px rgba(37,99,235,0.25)',
              }}
            >
              <FileText size={15} /> Analyse Resume
            </button>
            <button
              className="pf-btn-secondary"
              onClick={() => navigate('/interview')}
              style={{ fontSize: 13, padding: '10px 22px' }}
            >
              <Mic size={15} /> Try Interview
            </button>
          </div>
        </div>
      </div>

      {/* ── Quick Actions ── */}
      <div className="pf-fade-up pf-fade-up-delay-1" style={{ marginBottom: 28 }}>
        <p style={{
          fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
          marginBottom: 14,
        }}>
          Quick Actions
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
          {QUICK_ACTIONS.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.path}
                onClick={() => navigate(a.path)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '14px 16px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  fontFamily: 'var(--font-body)',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--border-md)';
                  e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border)';
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                <div style={{
                  width: 34, height: 34, borderRadius: 8,
                  background: `color-mix(in srgb, ${a.color} 10%, transparent)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <Icon size={16} color={a.color} strokeWidth={2} />
                </div>
                <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{a.label}</span>
                <ArrowRight size={14} color="var(--text-muted)" style={{ marginLeft: 'auto' }} />
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Feature grid ── */}
      <div className="pf-fade-up pf-fade-up-delay-2" style={{ marginBottom: 40 }}>
        <p style={{
          fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
          marginBottom: 14,
        }}>
          Platform Features
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14 }}>
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.path}
                onClick={() => navigate(f.path)}
                style={{
                  position: 'relative',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 14,
                  padding: '24px 26px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  overflow: 'hidden',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--border-md)';
                  e.currentTarget.style.boxShadow = 'var(--shadow-lg)';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border)';
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                <div style={{
                  position: 'absolute', top: -30, right: -30,
                  width: 100, height: 100,
                  background: `radial-gradient(circle, ${f.color}11 0%, transparent 70%)`,
                  borderRadius: '50%', pointerEvents: 'none',
                }} />

                <div style={{ position: 'relative', zIndex: 1 }}>
                  <div style={{
                    width: 44, height: 44,
                    background: f.bg,
                    borderRadius: 10,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    marginBottom: 16,
                  }}>
                    <Icon size={20} color={f.color} strokeWidth={1.8} />
                  </div>

                  <h3 style={{
                    fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 600,
                    color: 'var(--text-primary)', marginBottom: 6,
                  }}>
                    {f.title}
                  </h3>

                  <p style={{
                    fontSize: 13, color: 'var(--text-secondary)',
                    lineHeight: 1.55, marginBottom: 18,
                  }}>
                    {f.desc}
                  </p>

                  <div style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    fontSize: 12, fontWeight: 600, color: f.color,
                  }}>
                    Get started <ArrowUpRight size={13} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Bottom CTA banner ── */}
      <div className="pf-fade-up pf-fade-up-delay-3" style={{
        position: 'relative',
        background: 'linear-gradient(135deg, var(--accent) 0%, var(--purple) 100%)',
        borderRadius: 14,
        padding: '32px 36px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        overflow: 'hidden',
        marginBottom: 20,
      }}>
        <div style={{
          position: 'absolute', top: -40, right: 60,
          width: 180, height: 180,
          background: 'radial-gradient(circle, rgba(255,255,255,0.12) 0%, transparent 70%)',
          borderRadius: '50%', pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: -50, left: 100,
          width: 140, height: 140,
          background: 'radial-gradient(circle, rgba(255,255,255,0.08) 0%, transparent 70%)',
          borderRadius: '50%', pointerEvents: 'none',
        }} />

        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <BrainCircuit size={20} color="rgba(255,255,255,0.9)" />
            <h3 style={{
              fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 600,
              color: '#fff', letterSpacing: '-0.01em',
            }}>
              Ready to level up?
            </h3>
          </div>
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', maxWidth: 400 }}>
            Complete your resume analysis and take a mock interview to unlock personalized insights.
          </p>
        </div>
        <button
          onClick={() => navigate('/resume/upload')}
          style={{
            position: 'relative', zIndex: 1,
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '10px 20px',
            background: 'rgba(255,255,255,0.18)',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.25)',
            borderRadius: 8,
            fontSize: 13, fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'var(--font-body)',
            backdropFilter: 'blur(8px)',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.28)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.18)'; }}
        >
          Get Started <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
