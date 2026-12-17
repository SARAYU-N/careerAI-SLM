import React, { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, ClipboardList, BookOpen,
  LogOut, ChevronRight, Shield, Briefcase,
  Search, Sun, Moon, Menu, X, FileSearch,
  Building2, Sparkles, GraduationCap, ClipboardCheck, UserCheck, Award,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

/* ── Admin nav sections ── */
const ADMIN_NAV = [
  {
    label: 'OVERVIEW',
    items: [
      { icon: LayoutDashboard, label: 'Dashboard', path: '/admin' },
    ],
  },
  {
    label: 'WORKFORCE',
    items: [
      { icon: Users,      label: 'User Management', path: '/admin/users' },
      { icon: Building2,  label: 'Departments',     path: '/admin/departments' },
      { icon: Search,     label: 'Skill Search',    path: '/admin/skills' },
    ],
  },
  {
    label: 'ASSESSMENTS',
    items: [
      { icon: ClipboardList, label: 'Exam Creator',   path: '/admin/exams' },
      { icon: BookOpen,      label: 'Assigned Exams', path: '/admin/assignments' },
    ],
  },
  {
    label: 'ACADEMY',
    items: [
      { icon: GraduationCap,  label: 'Sessions',             path: '/admin/academy' },
      { icon: ClipboardCheck,  label: 'Session Attendance',   path: '/admin/academy/attendance' },
      { icon: UserCheck,       label: 'Attendance Directory', path: '/admin/academy/directory' },
      { icon: Award,           label: 'Certifications',      path: '/admin/certifications' },
    ],
  },
  {
    label: 'PROJECTS',
    items: [
      { icon: FileSearch, label: 'Project Readiness', path: '/admin/project-readiness' },
    ],
  },
  {
    label: 'INTELLIGENCE',
    items: [
      { icon: Sparkles, label: 'Orbit AI', path: '/admin/assistant' },
    ],
  },
];

/* ── Manager-only nav (read-only workspace) ── */
const MANAGER_NAV = [
  {
    label: 'MY WORKSPACE',
    items: [
      { icon: Briefcase, label: 'Team Overview', path: '/admin/manager' },
      { icon: Users,     label: 'My Team',       path: '/admin/manager/team' },
      { icon: Search,    label: 'Skill Search',  path: '/admin/manager/skills' },
      { icon: Sparkles,  label: 'Orbit AI',       path: '/admin/manager/assistant' },
    ],
  },
];

/* ── Sidebar ── */
function AdminSidebar({ collapsed, onToggle }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const isManager = user?.role === 'manager';
  const navConfig = isManager ? MANAGER_NAV : ADMIN_NAV;
  const portalTitle = isManager ? 'Manager Portal' : 'Admin Panel';
  const roleLabel   = isManager ? 'Manager'        : 'Administrator';

  const initials = user?.full_name
    ? user.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : isManager ? 'M' : 'A';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <aside style={{
      position: 'fixed',
      top: 0, left: 0,
      height: '100vh',
      width: collapsed ? 68 : 230,
      background: 'var(--bg-surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 100,
      transition: 'width 0.25s cubic-bezier(0.4,0,0.2,1)',
      overflow: 'hidden',
    }}>

      {/* Logo area */}
      <div style={{
        height: 64,
        display: 'flex',
        alignItems: 'center',
        justifyContent: collapsed ? 'center' : 'space-between',
        padding: collapsed ? '0 18px' : '0 18px 0 20px',
        borderBottom: '1px solid var(--border)',
        flexShrink: 0,
      }}>
        {!collapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/careerai-logo.png"
              alt="CareerAI"
              style={{
                width: 135,
                height: 42,
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
            <span style={{
              fontFamily: 'var(--font-display)',
              fontSize: 15, fontWeight: 700,
              color: 'var(--text-primary)',
              letterSpacing: '-0.01em',
              whiteSpace: 'nowrap',
            }}>
              {portalTitle}
            </span>
          </div>
        )}
        {collapsed && (
          <div style={{
            width: 30, height: 30,
            background: 'linear-gradient(135deg, #38BDF8 0%, #0EA5E9 100%)',
            borderRadius: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <img
              src="/careerai-logo.png"
              alt="CareerAI"
              style={{
                width: 30,
                height: 30,
                objectFit: 'contain',
              }}
/>
          </div>
        )}
        {!collapsed && (
          <button
            onClick={onToggle}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text-muted)',
              display: 'flex', padding: 4, borderRadius: 6,
            }}
            title="Collapse sidebar"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Nav sections */}
      <nav style={{
        flex: 1,
        overflowY: 'auto',
        overflowX: 'hidden',
        padding: '10px 10px',
      }}>
        {navConfig.map((section) => (
          <div key={section.label} style={{ marginBottom: 2 }}>
            {!collapsed && (
              <p style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                padding: '10px 10px 4px',
                fontFamily: 'var(--font-body)',
                whiteSpace: 'nowrap',
              }}>
                {section.label}
              </p>
            )}
            {collapsed && <div style={{ height: 8 }} />}

            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  title={collapsed ? item.label : undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: collapsed ? '9px 0' : '9px 10px',
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: isActive ? 600 : 400,
                    color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    transition: 'all 0.18s ease',
                    textDecoration: 'none',
                    position: 'relative',
                    fontFamily: 'var(--font-body)',
                    background: isActive ? 'var(--accent-light)' : 'transparent',
                    marginBottom: 1,
                    borderLeft: isActive && !collapsed ? '2px solid var(--accent)' : '2px solid transparent',
                  }}
                  onMouseEnter={e => {
                    if (!isActive) {
                      e.currentTarget.style.background = 'var(--bg-surface-2)';
                    }
                  }}
                  onMouseLeave={e => {
                    if (!isActive) {
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  <Icon size={16} strokeWidth={isActive ? 2.2 : 1.8} style={{ flexShrink: 0 }} />
                  {!collapsed && <span style={{ whiteSpace: 'nowrap' }}>{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom: theme + user */}
      <div style={{
        padding: '10px 10px 14px',
        borderTop: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}>
        {/* Go to main app */}
        {!collapsed && (
          <button
            onClick={() => navigate('/dashboard')}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 10px', width: '100%',
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text-secondary)', fontSize: 12,
              borderRadius: 7, fontFamily: 'var(--font-body)',
              transition: 'all 0.18s ease',
            }}
            onMouseEnter={e => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'var(--bg-surface-2)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.background = 'none'; }}
          >
            <ChevronRight size={13} style={{ transform: 'rotate(180deg)' }} />
            Back to App
          </button>
        )}

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: collapsed ? '8px 0' : '8px 10px',
            justifyContent: collapsed ? 'center' : 'flex-start',
            width: '100%', background: 'transparent', border: 'none',
            borderRadius: 7, cursor: 'pointer',
            color: 'var(--text-secondary)', fontSize: 12,
            fontFamily: 'var(--font-body)', transition: 'all 0.18s ease',
          }}
          onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          {theme === 'dark'
            ? <Sun size={15} strokeWidth={1.8} style={{ flexShrink: 0 }} />
            : <Moon size={15} strokeWidth={1.8} style={{ flexShrink: 0 }} />
          }
          {!collapsed && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
        </button>

        {/* User chip */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: collapsed ? 0 : 10,
          padding: collapsed ? '8px 0' : '8px 10px',
          justifyContent: collapsed ? 'center' : 'flex-start',
          borderRadius: 8,
          cursor: 'default',
        }}>
          <div style={{
            width: 30, height: 30, borderRadius: '50%',
            background: 'var(--accent)',
            color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'var(--font-display)', fontWeight: 700,
            fontSize: 11, flexShrink: 0,
          }}>
            {initials}
          </div>
          {!collapsed && (
            <>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user?.full_name || 'Admin'}
                </p>
                <p style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 500 }}>{roleLabel}</p>
              </div>
              <button
                onClick={handleLogout}
                title="Logout"
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex', padding: 4, borderRadius: 5,
                  transition: 'all 0.18s ease',
                }}
                onMouseEnter={e => { e.currentTarget.style.color = 'var(--red)'; e.currentTarget.style.background = 'var(--red-light)'; }}
                onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
              >
                <LogOut size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

/* ── Main export ── */
export default function AdminLayout({ children }) {
  const { user: layoutUser } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();

  const sidebarW = collapsed ? 68 : 230;
  const isMongoId = seg => /^[a-f0-9]{24}$/i.test(seg);
  const breadcrumbs = location.pathname
    .split('/')
    .filter(Boolean)
    .map((seg, i, arr) => ({
      label: isMongoId(seg) ? 'Profile' : seg === 'admin' ? 'Admin' : seg.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      path: '/' + arr.slice(0, i + 1).join('/'),
      isLast: i === arr.length - 1,
    }));

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-base)', transition: 'background 0.3s ease' }}>
      <AdminSidebar collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} />

      {/* Expand button when sidebar is collapsed */}
      {collapsed && (
        <button
          onClick={() => setCollapsed(false)}
          style={{
            position: 'fixed',
            top: 18, left: 80,
            zIndex: 101,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            padding: '4px 6px',
            display: 'flex', alignItems: 'center',
            transition: 'all 0.18s ease',
          }}
          title="Expand sidebar"
        >
          <Menu size={14} />
        </button>
      )}

      {/* Main content area */}
      <div style={{
        marginLeft: sidebarW,
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        minWidth: 0,
        transition: 'margin-left 0.25s cubic-bezier(0.4,0,0.2,1)',
      }}>

        {/* Top bar */}
        <header style={{
          height: 64,
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 0, zIndex: 40,
          display: 'flex', alignItems: 'center',
          padding: '0 28px',
          gap: 16,
          boxShadow: 'var(--shadow-xs)',
          transition: 'background 0.3s ease',
        }}>
          {/* Breadcrumbs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
            {breadcrumbs.map((crumb, i) => (
              <React.Fragment key={crumb.path}>
                {i > 0 && <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} />}
                <span style={{
                  fontSize: crumb.isLast ? 14 : 13,
                  fontWeight: crumb.isLast ? 600 : 400,
                  color: crumb.isLast ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontFamily: 'var(--font-body)',
                }}>
                  {crumb.label}
                </span>
              </React.Fragment>
            ))}
          </div>

          {/* Right side: role badge only */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
              textTransform: 'uppercase',
              background: 'var(--accent-light)',
              color: 'var(--accent)',
              padding: '3px 10px', borderRadius: 999,
            }}>
              {layoutUser?.role === 'manager' ? 'Manager Mode' : 'Admin Mode'}
            </span>
          </div>
        </header>

        {/* Page content */}
        <main style={{
          flex: 1,
          padding: '28px 32px',
          overflowX: 'hidden',
        }}>
          {children}
        </main>
      </div>
    </div>
  );
}
