import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { BookOpen, ShieldAlert, KeyRound, ArrowRight } from 'lucide-react';

export const LoginView: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('researcher@school.edu');
  const [password, setPassword] = useState('ResearchPass123!');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Warm the session cookie on mount so POST /api/auth/login is never redirected to GET
  useEffect(() => {
    fetch('/health', { credentials: 'include', cache: 'no-store' }).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username, password);
    } catch (err: any) {
      const msg = err?.message || 'Login failed. Please verify your credentials.';
      if (msg === 'Failed to fetch' || msg.includes('NetworkError')) {
        setError('Could not reach the research server. Please refresh the preview page and sign in again.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUseDemo = () => {
    setUsername('researcher@school.edu');
    setPassword('ResearchPass123!');
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header Header Banner */}
        <div className="bg-indigo-700 text-white p-6 text-center">
          <div className="w-12 h-12 bg-white/10 rounded-xl mx-auto flex items-center justify-center mb-3">
            <BookOpen className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            English Dyslexia Research Platform
          </h2>
          <p className="text-indigo-200 text-xs mt-1">
            School-Based Behavioral & Raw Audio Data Collection
          </p>
        </div>

        {/* Regulatory Research Disclaimer */}
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-[11px] text-amber-900 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
          <span>
            <strong>RESEARCH NOTICE:</strong> This application is for trained examiners to collect experimental reading observation data. It does NOT provide clinical diagnoses or dyslexia risk scoring.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium space-y-1.5 break-all">
              <div>{error}</div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="underline font-semibold text-rose-800 hover:text-rose-950 cursor-pointer"
              >
                Reload page and try again
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Researcher Email / Username
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="researcher@school.edu"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-lg text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? 'Authenticating...' : 'Sign In to Research Portal'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Pre-seeded Examiner Credentials:</span>
            <button
              type="button"
              onClick={handleUseDemo}
              className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Fill Demo Login
            </button>
          </div>
        </form>

        <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 text-center text-[11px] text-slate-500">
          Children do not log in. Tasks are administered in-person by authorized researchers.
        </div>
      </div>
    </div>
  );
};
