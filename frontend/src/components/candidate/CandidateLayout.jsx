import React from 'react';
import CandidateSidebar from './CandidateSidebar';
import CareerCopilot from './CareerCopilot';

const CandidateLayout = ({ children }) => {
  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* Permanent Sidebar */}
      <CandidateSidebar />
      
      <div className="flex-1 flex flex-col relative overflow-hidden">
        {/* Top Header / Stats Bar */}
        <header className="h-16 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-8 z-10">
          <div className="flex items-center space-x-6">
            <div className="flex items-center text-xs font-bold uppercase tracking-widest text-slate-500">
              <span className="mr-2 h-2 w-2 bg-green-500 rounded-full animate-pulse"></span>
              Live Market Ready
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <button className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-all shadow-lg shadow-blue-600/20">
              UPGRADE PRO
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto p-8 custom-scrollbar">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </main>

        {/* Persistent AI Copilot */}
        <CareerCopilot />
      </div>
    </div>
  );
};

export default CandidateLayout;
