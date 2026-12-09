import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiClient } from '../../api/apiClient.ts';
import { Study } from '../../../types/index.ts';
import { ShieldAlert, BookOpen, LogOut, User, Download, Sparkles } from 'lucide-react';

export const Header: React.FC = () => {
  const { user, logout, activeStudyId, setActiveStudyId } = useAuth();
  const [studies, setStudies] = useState<Study[]>([]);

  useEffect(() => {
    async function loadStudies() {
      try {
        const res = await ApiClient.getStudies();
        setStudies(res.studies);
        if (!activeStudyId && res.studies.length > 0) {
          setActiveStudyId(res.studies[0].id);
        }
      } catch (err) {
        console.error('Failed to load studies in header:', err);
      }
    }
    loadStudies();
  }, [activeStudyId, setActiveStudyId]);

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      {/* Strict Ethical & Regulatory Disclaimer Banner */}
      <div className="bg-amber-500 text-amber-950 px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-2 border-b border-amber-600/30">
        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-950" />
        <span>
          RESEARCH PLATFORM ONLY — STRICTLY NON-DIAGNOSTIC. This system does not diagnose dyslexia, predict risk, or provide medical evaluations.
        </span>
      </div>

      <div className="px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-indigo-700 text-white flex items-center justify-center font-bold shadow-xs">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">
                English Dyslexia Research Platform
              </h1>
              <span className="text-xs text-slate-500">School-Based Behavioral & Audio Collection</span>
            </div>
          </div>

          {/* Active Study Selector */}
          <div className="hidden md:flex items-center gap-2 ml-6 pl-6 border-l border-slate-200">
            <label htmlFor="active-study-select" className="text-xs font-medium text-slate-600">Active Study:</label>
            <select
              id="active-study-select"
              value={activeStudyId || ''}
              onChange={(e) => setActiveStudyId(e.target.value || null)}
              className="text-xs font-medium bg-slate-50 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {studies.map(s => (
                <option key={s.id} value={s.id}>
                  {s.study_code} - {s.study_name.length > 35 ? s.study_name.substring(0, 35) + '...' : s.study_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              ApiClient.downloadAuthenticatedFile(
                '/api/export/child-features-csv',
                `child_dyslexia_voice_features_${new Date().toISOString().slice(0, 10)}.csv`
              ).catch(err => console.error('Child features CSV download failed:', err))
            }
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
            title="Download Child Dyslexia Voice Features CSV (24 Columns) for all children"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Child Features CSV</span>
            <span className="md:hidden">Child CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              ApiClient.downloadAuthenticatedFile(
                '/api/export/csv',
                `dyslexia_research_dataset_${new Date().toISOString().slice(0, 10)}.csv`
              ).catch(err => console.error('Master dataset CSV download failed:', err))
            }
            className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer"
            title="Download every student and trial record across all 7 tasks into one CSV file"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Master Dataset CSV</span>
          </button>

          <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-medium text-slate-700">
            <User className="w-3.5 h-3.5 text-slate-500" />
            <span>{user?.full_name || user?.username}</span>
            <span className="bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded text-[10px] font-bold">
              {user?.role || 'RESEARCHER'}
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            title="Log out researcher session"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
