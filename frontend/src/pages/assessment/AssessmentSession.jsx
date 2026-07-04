import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Lightbulb, Clock, Send, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const AssessmentSession = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [assessment, setAssessment] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [hintsUsed, setHintsUsed] = useState(new Set());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('current_assessment');
    if (!saved) {
      navigate('/assessment');
      return;
    }
    const data = JSON.parse(saved);
    setAssessment(data);
  }, [navigate]);

  const handleAnswerChange = (questionId, value) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }));
  };

  const handleToggleHint = (questionId) => {
    setHintsUsed(prev => {
      const next = new Set(prev);
      next.add(questionId);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!assessment) return;
    
    setLoading(true);
    try {
      const payload = {
        session_id: assessment.session_id,
        learner_id: user.user_id,
        answers: answers,
        hints_used: Array.from(hintsUsed)
      };

      const response = await fetch('/api/assessment/grade/adaptive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) throw new Error("Failed to submit assessment");

      const results = await response.json();
      localStorage.setItem('assessment_results', JSON.stringify(results));
      navigate('/assessment/results');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  if (!assessment) return null;

  const currentQuestion = assessment.questions[currentIndex];
  const progress = ((currentIndex + 1) / assessment.questions.length) * 100;

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header / Progress Bar */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <button 
                onClick={() => navigate('/assessment')}
                className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-xl font-bold text-slate-900">
                AI Assessment Session
              </h2>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center text-slate-500 text-sm font-medium">
                <Clock className="w-4 h-4 mr-1.5" />
                <span>Adaptive Timing</span>
              </div>
              <div className="bg-blue-50 text-blue-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                {assessment.assessment_metadata.assessment_mode} Mode
              </div>
            </div>
          </div>
          <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
            <div 
              className="absolute left-0 top-0 h-full bg-blue-600 transition-all duration-500 rounded-full"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
          <div className="flex justify-between mt-2 text-xs font-bold text-slate-500 uppercase tracking-widest">
            <span>Question {currentIndex + 1}</span>
            <span>{Math.round(progress)}% Complete</span>
            <span>{assessment.questions.length} Total</span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 mt-8">
        <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden transition-all duration-300">
          <div className="p-8 md:p-12">
            {/* Question Header */}
            <div className="flex flex-wrap items-center gap-3 mb-8">
              <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-widest ${
                currentQuestion.difficulty_level === 'expert' ? 'bg-red-100 text-red-700' :
                currentQuestion.difficulty_level === 'advanced' ? 'bg-orange-100 text-orange-700' :
                currentQuestion.difficulty_level === 'intermediate' ? 'bg-blue-100 text-blue-700' :
                'bg-emerald-100 text-emerald-700'
              }`}>
                {currentQuestion.difficulty_level}
              </span>
              <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-xs font-extrabold uppercase tracking-widest">
                {currentQuestion.learning_objective}
              </span>
              <span className="px-3 py-1 bg-indigo-50 text-indigo-600 rounded-full text-xs font-extrabold uppercase tracking-widest">
                {currentQuestion.question_type.replace('_', ' ')}
              </span>
            </div>

            {/* Question Text */}
            <h3 className="text-2xl md:text-3xl font-bold text-slate-900 leading-tight mb-10">
              {currentQuestion.question_text}
            </h3>

            {/* Answer Input */}
            <div className="space-y-6">
              {(currentQuestion.question_type === 'multiple_choice' || currentQuestion.question_type === 'true_false') ? (
                <div className="grid grid-cols-1 gap-4">
                  {(currentQuestion.options || ['True', 'False']).map((option, idx) => (
                    <label 
                      key={idx}
                      className={`group flex items-center p-6 rounded-2xl border-2 cursor-pointer transition-all ${
                        answers[currentQuestion.question_id] === option
                          ? 'border-blue-600 bg-blue-50 ring-4 ring-blue-50'
                          : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={currentQuestion.question_id}
                        value={option}
                        className="hidden"
                        checked={answers[currentQuestion.question_id] === option}
                        onChange={() => handleAnswerChange(currentQuestion.question_id, option)}
                      />
                      <div className={`w-6 h-6 rounded-full border-2 mr-4 flex items-center justify-center transition-all ${
                        answers[currentQuestion.question_id] === option
                          ? 'border-blue-600 bg-blue-600'
                          : 'border-slate-300 group-hover:border-blue-400'
                      }`}>
                        {answers[currentQuestion.question_id] === option && (
                          <div className="w-2.5 h-2.5 bg-white rounded-full"></div>
                        )}
                      </div>
                      <span className={`text-lg font-bold ${
                        answers[currentQuestion.question_id] === option ? 'text-blue-900' : 'text-slate-700'
                      }`}>
                        {option}
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  className="w-full h-48 p-6 rounded-2xl border-2 border-slate-200 focus:border-blue-600 focus:ring-4 focus:ring-blue-50 transition-all text-lg font-medium text-slate-800 placeholder-slate-400"
                  placeholder="Type your answer here..."
                  value={answers[currentQuestion.question_id] || ''}
                  onChange={(e) => handleAnswerChange(currentQuestion.question_id, e.target.value)}
                ></textarea>
              )}
            </div>

            {/* Hint Section */}
            {currentQuestion.hint && (
              <div className="mt-10">
                {!hintsUsed.has(currentQuestion.question_id) ? (
                  <button 
                    onClick={() => handleToggleHint(currentQuestion.question_id)}
                    className="flex items-center text-amber-600 font-bold hover:text-amber-700 transition-colors group"
                  >
                    <Lightbulb className="w-5 h-5 mr-2 group-hover:scale-110 transition-transform" />
                    Need a hint? <span className="text-sm font-medium ml-2 text-slate-400">(Score will be slightly reduced)</span>
                  </button>
                ) : (
                  <div className="bg-amber-50 border-l-4 border-amber-400 p-6 rounded-r-2xl animate-in slide-in-from-left">
                    <div className="flex">
                      <Lightbulb className="w-6 h-6 text-amber-500 mr-3 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-amber-800 uppercase tracking-widest mb-1">AI Hint</p>
                        <p className="text-amber-900 font-medium leading-relaxed">
                          {currentQuestion.hint}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Navigation Controls */}
          <div className="bg-slate-50 px-8 py-6 border-t border-slate-200 flex items-center justify-between">
            <button
              onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
              className={`flex items-center px-6 py-3 rounded-xl font-bold transition-all ${
                currentIndex === 0 
                  ? 'text-slate-300 cursor-not-allowed' 
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ChevronLeft className="w-5 h-5 mr-2" />
              Previous
            </button>

            {currentIndex === assessment.questions.length - 1 ? (
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="flex items-center px-10 py-4 bg-emerald-600 text-white rounded-xl font-extrabold shadow-lg hover:bg-emerald-700 hover:-translate-y-1 active:translate-y-0 transition-all disabled:bg-slate-300 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-6 h-6 mr-3 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    Complete Assessment
                    <Send className="ml-3 w-5 h-5" />
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={() => setCurrentIndex(prev => Math.min(assessment.questions.length - 1, prev + 1))}
                className="flex items-center px-8 py-4 bg-blue-600 text-white rounded-xl font-extrabold shadow-lg hover:bg-blue-700 hover:-translate-y-1 active:translate-y-0 transition-all"
              >
                Next Question
                <ChevronRight className="ml-2 w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default AssessmentSession;
