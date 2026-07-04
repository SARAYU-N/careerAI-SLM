import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { 
  FiHome, 
  FiFileText, 
  FiMic, 
  FiTarget, 
  FiBookOpen, 
  FiPieChart,
  FiZap,
  FiSettings,
  FiLogOut
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';

const CandidateSidebar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const menuGroups = [
    {
      title: 'CORE',
      items: [
        { name: 'Dashboard', path: '/dashboard', icon: <FiHome /> },
        { name: 'Career Copilot', path: '/copilot', icon: <FiZap />, badge: 'AI' },
      ]
    },
    {
      title: 'INTELLIGENCE',
      items: [
        { name: 'Resume Intel', path: '/resume', icon: <FiFileText /> },
        { name: 'Interview Lab', path: '/interview', icon: <FiMic /> },
        { name: 'Assessments', path: '/assessments', icon: <FiTarget /> },
      ]
    },
    {
      title: 'GROWTH',
      items: [
        { name: 'Learning Hub', path: '/learning', icon: <FiBookOpen /> },
        { name: 'Performance', path: '/analytics', icon: <FiPieChart /> },
      ]
    }
  ];

  return (
    <div className="flex flex-col h-screen w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-300">
      {/* Brand */}
      <div className="p-6">
        <div className="flex items-center space-x-3">
          <div className="h-8 w-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-600/30">
            <FiZap className="text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-800 dark:text-white">
            Career<span className="text-blue-600">OS</span>
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-4 py-2 custom-scrollbar">
        {menuGroups.map((group, idx) => (
          <div key={idx} className="mb-8">
            <h3 className="px-4 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4">
              {group.title}
            </h3>
            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    className={({ isActive }) => `
                      group flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200
                      ${isActive 
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400' 
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'}
                    `}
                  >
                    <div className="flex items-center">
                      <span className="text-lg mr-3 group-hover:scale-110 transition-transform duration-200">{item.icon}</span>
                      <span className="font-medium">{item.name}</span>
                    </div>
                    {item.badge && (
                      <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400 rounded text-[10px] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* User & Footer */}
      <div className="p-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center p-2 mb-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold shadow-sm">
            {user?.full_name?.charAt(0)}
          </div>
          <div className="ml-3 overflow-hidden">
            <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-500 truncate">Lvl {user?.level || 1} Candidate</p>
          </div>
        </div>
        
        <div className="grid grid-cols-2 gap-2">
          <button className="flex items-center justify-center p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
            <FiSettings className="text-lg" />
          </button>
          <button 
            onClick={handleLogout}
            className="flex items-center justify-center p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 rounded-lg transition-colors"
          >
            <FiLogOut className="text-lg" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default CandidateSidebar;
