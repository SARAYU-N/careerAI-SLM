import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Navigation from './Navigation';

const PAGE_TITLES = {
  '/dashboard':              'Dashboard',
  '/profile':                'Profile',
  '/':                       'Home',
  '/resume/upload':          'Resume Analysis',
  '/resume/dashboard':       'Analysis Results',
  '/resume/recommendations': 'Learning Paths',
  '/resume/simulation':      'Score Simulation',
  '/interview':              'AI Interview',
  '/interview/session':      'Interview Session',
  '/interview/report':       'Interview Report',
  '/exams':                  'Assigned Exams',
  '/progress':               'Learning Progress',
  '/certifications':         'Certifications',
  '/sessions':               'Sessions & Events',
  '/jd-compare':             'Role Benchmark Comparison',
  '/project-readiness':      'Project Readiness',
  '/settings':               'Settings',
  '/saved-resumes':          'Saved Resumes',
  '/help':                   'Help & Support',
};

/* Routes that render WITHOUT the sidebar / topbar shell */
const FULLSCREEN_ROUTES = ['/login', '/register', '/forgot-password', '/change-password', '/interview/session'];

export default function Layout({ children }) {
  const location = useLocation();
  const { user } = useAuth();

  const isFullscreen = FULLSCREEN_ROUTES.some(
    (r) => location.pathname === r || location.pathname.startsWith(r + '/')
  );

  /* Fullscreen — no shell at all */
  if (isFullscreen) {
    return <>{children}</>;
  }

  const title = PAGE_TITLES[location.pathname] || 'Talent Orbit';
  const initials = user?.full_name
    ? user.full_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  return (
    <div style={{
      display: 'flex',
      minHeight: '100vh',
      background: 'var(--bg-base)',
      transition: 'background 0.3s ease',
    }}>
      {/* Sidebar */}
      <Navigation />

      {/* Main area */}
      <div style={{
        marginLeft: 'var(--sidebar-w)',
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        minWidth: 0,
      }}>
        {/* Top bar */}
        <header style={{
          height: 'var(--topbar-h)',
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 0,
          zIndex: 40,
          display: 'flex',
          alignItems: 'center',
          padding: '0 28px',
          gap: 14,
          transition: 'background 0.3s ease',
        }}>
          {/* Page title — left side */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{
              fontFamily: 'var(--font-display)',
              fontSize: 15,
              fontWeight: 600,
              color: 'var(--text-primary)',
              margin: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {title}
            </h1>
          </div>

          {/* Avatar */}
          <Link to="/profile" style={{ textDecoration: 'none' }}>
            <div style={{
              width: 32, height: 32,
              background: 'var(--accent)',
              borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff',
              fontFamily: 'var(--font-display)',
              fontWeight: 700, fontSize: 12,
              cursor: 'pointer',
              transition: 'opacity 0.18s ease',
            }}
              onMouseEnter={(e) => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
            >
              {initials}
            </div>
          </Link>
        </header>

        {/* Page content */}
        <main style={{
          flex: 1,
          padding: 28,
          overflowY: 'auto',
        }}>
          {children}
        </main>
      </div>
    </div>
  );
}
