import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  User,
  FileText,
  Mic,
  Map,
  Archive,
  LogOut,
  Sun,
  Moon,
  FileSearch,
  TrendingUp,
  Calendar,
  Award,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import NotificationBell from './NotificationBell';

/* ── Candidate nav sections only — admin uses AdminLayout ── */
const NAV_SECTIONS = [
  {
    label: 'OVERVIEW',
    items: [
      { icon: LayoutDashboard, label: 'Dashboard',  path: '/dashboard' },
      { icon: User,            label: 'Profile',    path: '/profile' },
    ],
  },
  {
    label: 'FEATURES',
    items: [
      { icon: FileText,      label: 'Resume Analysis', path: '/resume/upload' },
      { icon: Mic,           label: 'AI Interview',    path: '/interview',   badge: 'AI' },
      { icon: Archive,     label: 'Assigned Exams',  path: '/exams' },
      { icon: TrendingUp,  label: 'My Progress',     path: '/progress' },
    ],
  },
  {
    label: 'LIBRARY',
    items: [
      { icon: Map,        label: 'Learning Paths',    path: '/resume/recommendations' },
      { icon: Award,      label: 'Certifications',   path: '/certifications' },
      { icon: Calendar,   label: 'Sessions',          path: '/sessions' },
      { icon: FileSearch, label: 'Project Readiness',  path: '/project-readiness' },
    ],
  },
];

/* Active link style helper — unchanged */
const navItemBase = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '8px 12px',
  borderRadius: 'var(--radius-md)',
  fontSize: 13.5,
  fontWeight: 400,
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  transition: 'all 0.18s ease',
  textDecoration: 'none',
  position: 'relative',
  fontFamily: 'var(--font-body)',
  borderLeft: '2px solid transparent',
};

export default function Navigation() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const navSections = NAV_SECTIONS;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials = user?.full_name
    ? user.full_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  const roleLabel = user?.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
    : 'Candidate';

  return (
    <aside style={{
      width: 'var(--sidebar-w)',
      flexShrink: 0,
      position: 'fixed',
      top: 0, left: 0,
      height: '100vh',
      zIndex: 50,
      background: 'var(--bg-surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      transition: 'background 0.3s ease',
    }}>      {/* Logo area */}
      <div style={{
        height: 60,
        display: 'flex',
        alignItems: 'center',
        padding: '0 16px',
        borderBottom: '1px solid var(--border)',
        flexShrink: 0,
      }}>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', cursor: 'pointer' }}
          onClick={() => navigate('/')}
        >
          <img
            src="/careerai-logo.png"
            alt="CareerAI"
            style={{ width: 32, height: 32, objectFit: 'contain', flexShrink: 0 }}
          />
          <span style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 600,
            fontSize: 16,
            color: 'var(--text-primary)',
            letterSpacing: '-0.01em',
          }}>
            CareerAI
          </span>
        </div>
      </div>
{/* ── Nav sections ── */}
      <nav style={{
        flex: 1,
        overflowY: 'auto',
        padding: '10px 10px',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}>
        {navSections.map((section) => (
          <div key={section.label} style={{ marginBottom: 4 }}>
            <p style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '0.09em',
              textTransform: 'uppercase', color: 'var(--text-muted)',
              padding: '10px 12px 4px', fontFamily: 'var(--font-body)',
            }}>
              {section.label}
            </p>

            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  style={({ isActive }) => ({
                    ...navItemBase,
                    ...(isActive ? {
                      background: 'var(--accent-light)',
                      color: 'var(--accent)',
                      fontWeight: 500,
                      borderLeft: '2px solid var(--accent)',
                    } : {}),
                  })}
                  onMouseEnter={(e) => {
                    if (!e.currentTarget.style.borderLeft.includes('solid var(--accent)')) {
                      e.currentTarget.style.background = 'var(--bg-surface-2)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!e.currentTarget.style.borderLeft.includes('solid var(--accent)')) {
                      e.currentTarget.style.background = '';
                    }
                  }}
                >
                  {({ isActive }) => (
                    <>
                      <Icon size={16} strokeWidth={isActive ? 2.2 : 1.8} style={{ flexShrink: 0 }} />
                      <span style={{ flex: 1 }}>{item.label}</span>
                      {item.badge && (
                        <span style={{
                          background: 'var(--accent)', color: '#fff',
                          fontSize: 9, fontWeight: 700,
                          padding: '2px 6px', borderRadius: 999, letterSpacing: '0.04em',
                        }}>
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* ── Bottom: Theme toggle + Notifications + User chip ── */}
      <div style={{
        padding: '10px 10px 14px',
        borderTop: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}>
        {/* Theme toggle + Notification bell row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 2px' }}>
          <div style={{ flex: 1 }}>
            <NotificationBell />
          </div>
        </div>

        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
            width: '100%', background: 'transparent', border: 'none',
            borderRadius: 'var(--radius-md)', cursor: 'pointer',
            color: 'var(--text-secondary)', fontSize: 13.5,
            fontFamily: 'var(--font-body)', transition: 'all 0.18s ease',
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-surface-2)'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
        >
          {theme === 'dark'
            ? <Sun size={16} strokeWidth={1.8} />
            : <Moon size={16} strokeWidth={1.8} />
          }
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>

        {user && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '8px 10px', borderRadius: 'var(--radius-md)',
            transition: 'background 0.18s ease',
          }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-surface-2)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
          >
            <div style={{
              width: 32, height: 32, background: 'var(--accent)',
              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontFamily: 'var(--font-display)', fontWeight: 700,
              fontSize: 12, flexShrink: 0,
            }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.full_name || 'User'}
              </p>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {roleLabel}
              </p>
            </div>
            <button
              onClick={handleLogout}
              title="Logout"
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--text-muted)', display: 'flex', alignItems: 'center',
                padding: 4, borderRadius: 'var(--radius-sm)', transition: 'all 0.18s ease', flexShrink: 0,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--red-light)'; e.currentTarget.style.color = 'var(--red)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              <LogOut size={14} strokeWidth={1.8} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
