import React, { useState } from 'react';
import axios from 'axios';
import { FiMessageSquare, FiX, FiSend, FiZap, FiArrowRight } from 'react-icons/fi';

const CareerCopilot = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [chat, setChat] = useState([
    { role: 'ai', text: "Hi! I'm your Career Copilot. How can I help you accelerate your growth today?", actions: [] }
  ]);
  const [isTyping, setIsTyping] = useState(false);

  const handleSend = async () => {
    if (!message.trim()) return;

    const userMessage = { role: 'user', text: message };
    setChat([...chat, userMessage]);
    setMessage('');
    setIsTyping(true);

    try {
      const response = await axios.get(`/api/candidate/copilot/chat?message=${encodeURIComponent(message)}`);
      setChat(prev => [...prev, { 
        role: 'ai', 
        text: response.data.reply,
        actions: response.data.actions
      }]);
    } catch (err) {
      setChat(prev => [...prev, { role: 'ai', text: "Sorry, I'm having trouble connecting right now. Please try again." }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed bottom-8 right-8 z-50">
      {/* Copilot Bubble */}
      {!isOpen && (
        <button 
          onClick={() => setIsOpen(true)}
          className="group relative flex items-center justify-center h-16 w-16 bg-blue-600 rounded-2xl shadow-2xl shadow-blue-600/40 hover:scale-110 hover:rotate-3 transition-all duration-300 active:scale-95"
        >
          <div className="absolute inset-0 bg-blue-600 rounded-2xl animate-ping opacity-20"></div>
          <FiZap className="text-white text-3xl group-hover:animate-bounce" />
        </button>
      )}

      {/* Copilot Chat Window */}
      {isOpen && (
        <div className="flex flex-col w-96 max-h-[600px] bg-white dark:bg-slate-900 rounded-[32px] shadow-2xl border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom-8 duration-300 overflow-hidden">
          {/* Header */}
          <div className="p-6 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="h-10 w-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
                <FiZap className="text-xl" />
              </div>
              <div>
                <h3 className="font-bold">Career Copilot</h3>
                <div className="flex items-center">
                  <span className="h-2 w-2 bg-green-400 rounded-full mr-2"></span>
                  <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">Online & Analyzing</span>
                </div>
              </div>
            </div>
            <button 
              onClick={() => setIsOpen(false)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors"
            >
              <FiX className="text-xl" />
            </button>
          </div>

          {/* Chat area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar min-h-[300px]">
            {chat.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] p-4 rounded-2xl ${
                  msg.role === 'user' 
                    ? 'bg-blue-600 text-white rounded-br-none' 
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-none'
                }`}>
                  <p className="text-sm leading-relaxed">{msg.text}</p>
                  
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {msg.actions.map((action, j) => (
                        <button 
                          key={j} 
                          className="w-full flex items-center justify-between p-2 bg-white/20 hover:bg-white/30 dark:bg-slate-900/50 dark:hover:bg-slate-900 rounded-xl text-xs font-bold transition-all group"
                        >
                          <span>{action.label}</span>
                          <FiArrowRight className="group-hover:translate-x-1 transition-transform" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-slate-100 dark:bg-slate-800 p-4 rounded-2xl rounded-bl-none flex space-x-1">
                  <div className="h-2 w-2 bg-slate-400 rounded-full animate-bounce"></div>
                  <div className="h-2 w-2 bg-slate-400 rounded-full animate-bounce delay-100"></div>
                  <div className="h-2 w-2 bg-slate-400 rounded-full animate-bounce delay-200"></div>
                </div>
              </div>
            )}
          </div>

          {/* Input area */}
          <div className="p-6 border-t border-slate-100 dark:border-slate-800">
            <div className="relative">
              <input 
                type="text" 
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Ask me about your roadmap..." 
                className="w-full pl-4 pr-12 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-sm focus:ring-2 focus:ring-blue-600 outline-none transition-all dark:text-white"
              />
              <button 
                onClick={handleSend}
                disabled={!message.trim() || isTyping}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-10 w-10 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl flex items-center justify-center transition-all shadow-lg shadow-blue-600/30"
              >
                <FiSend />
              </button>
            </div>
            <p className="text-[10px] text-center text-slate-400 mt-4 uppercase tracking-widest font-bold">
              AI Powered Career Strategy
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default CareerCopilot;
