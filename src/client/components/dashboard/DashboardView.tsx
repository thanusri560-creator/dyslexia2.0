import React, { useEffect, useState } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { DashboardMetrics } from '../../../types/index.ts';
import { Badge } from '../common/Badge.tsx';
import { TabKey } from '../common/Sidebar.tsx';
import {
  FolderKanban,
  Users,
  PlayCircle,
  CheckCircle2,
  Clock,
  Mic,
  AlertCircle,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  PlusCircle,
  Download,
  BookOpen,
  FileSpreadsheet
} from 'lucide-react';

interface DashboardViewProps {
  onNavigate: (tab: TabKey, context?: any) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingChildCsv, setDownloadingChildCsv] = useState(false);

  const handleDirectDownloadChildCsv = async () => {
    setDownloadingChildCsv(true);
    try {
      const url = ApiClient.getChildFeaturesCsvUrl();
      const token = (ApiClient as any).getToken?.();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `child_dyslexia_voice_features_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(objectUrl);
      document.body.removeChild(link);
    } catch (e) {
      console.error('Download error:', e);
      window.location.href = '/api/export/child-features-csv';
    } finally {
      setDownloadingChildCsv(false);
    }
  };

  useEffect(() => {
    async function fetchMetrics() {
      try {
        const res = await ApiClient.getMetrics();
        setMetrics(res.metrics);
      } catch (err) {
        console.error('Failed to load dashboard metrics:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchMetrics();
  }, []);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <div className="text-slate-500 text-sm animate-pulse">Loading researcher dashboard metrics...</div>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-6 shadow-sm border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Research Protocol Active & Authorized</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Examiner Research Dashboard</h2>
          <p className="text-slate-300 text-xs mt-1 max-w-2xl">
            Collect, verify, and export standardized literacy observation data and acoustic recordings. 
            All data points are identified by coded participant numbers under active institutional protocols.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDirectDownloadChildCsv}
            disabled={downloadingChildCsv}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Download the 24 extracted vocal features of all children in CSV"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingChildCsv ? 'Downloading CSV...' : 'Download Child Features CSV (24 Columns)'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('exports')}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Go to Master CSV Export page with full preview table"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Master CSV Export Tab
          </button>
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-indigo-400" />
            1. Admin Content
          </button>
          <button
            type="button"
            onClick={() => onNavigate('live-test')}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <PlayCircle className="w-4 h-4" />
            2. Start Test
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-4 h-4 text-amber-300" />
            3. Student History
          </button>
        </div>
      </div>

      {/* Direct CSV Download Guide & Quick Access Banner */}
      <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-5 shadow-sm border border-indigo-700/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-200 text-[10px] font-extrabold uppercase tracking-wider border border-indigo-400/30">
              CSV Download Center
            </span>
            <span className="text-xs text-indigo-300 font-semibold">
              Where can I download CSV files?
            </span>
          </div>
          <h3 className="text-base font-bold text-white">
            Child Dyslexia Voice Features CSV (24 Biomarkers)
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Download the structured CSV containing all 24 features: <code>Child_ID, Age, Grade, Word_Accuracy, Word_Reading_Time, Word_Substitution_Count, Word_Omission_Count, Pseudoword_Accuracy, Pseudoword_Reading_Time, Phoneme_Substitution_Count, Sentence_Accuracy, Sentence_Reading_Time, Sentence_Pause_Count, Passage_Accuracy, Passage_WPM, Passage_Pause_Count, Average_Pause_Duration, Passage_Repetition_Count, Passage_Self_Correction_Count, Phonological_Awareness_Score, Letter_Naming_Accuracy, Letter_Sound_Accuracy, Dyslexia_Assessment_Score, Dyslexia_Label</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDirectDownloadChildCsv}
            disabled={downloadingChildCsv}
            className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Download Child Features CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('exports')}
            className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span>View Full 24-Column Table</span>
            <ArrowRight className="w-3.5 h-3.5 text-indigo-400" />
          </button>
        </div>
      </div>

      {/* 3-Step Guided Workflow Banner */}
      <div className="bg-white border-2 border-indigo-100 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-indigo-600 animate-pulse" />
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Class 1–3 Assessment Workflow (Admin Content → Live Testing → One CSV File)
            </h3>
          </div>
          <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200/60">
            7 Literacy Features Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          {/* Step 1 */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 bg-indigo-100/70 px-2 py-0.5 rounded">
                  Step 1
                </span>
                <BookOpen className="w-4 h-4 text-indigo-600" />
              </div>
              <h4 className="text-sm font-bold text-slate-900">Admin Content Setup</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                First, ask admin to input all paragraphs, sentences, words, and synonyms for Class 1, 2, or 3. Custom text or 1-click curriculum presets.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('curriculum')}
              className="mt-4 w-full py-2 px-3 bg-white hover:bg-indigo-50 text-indigo-700 font-bold text-xs rounded-lg border border-indigo-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Configure Content</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Step 2 */}
          <div className="p-4 rounded-xl border border-slate-200 bg-emerald-50/30 hover:bg-white hover:border-emerald-300 hover:shadow-xs transition-all flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded">
                  Step 2
                </span>
                <PlayCircle className="w-4 h-4 text-emerald-600" />
              </div>
              <h4 className="text-sm font-bold text-slate-900">Start Student Test</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Enter student name, select grade (Class 1–3), pick a friendly mascot, verify microphone, and administer all 7 tasks with lively audio recording.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('live-test')}
              className="mt-4 w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Start Student Test</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Step 3 */}
          <div className="p-4 rounded-xl border border-slate-200 bg-amber-50/30 hover:bg-white hover:border-amber-300 hover:shadow-xs transition-all flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded">
                  Step 3
                </span>
                <FileSpreadsheet className="w-4 h-4 text-amber-600" />
              </div>
              <h4 className="text-sm font-bold text-slate-900">History & One Master CSV</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                View all student records with audio playback in history. Export everything across all students and all 7 tasks into one comprehensive CSV file.
              </p>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="flex-1 py-2 px-2.5 bg-white hover:bg-amber-50 text-amber-900 font-bold text-xs rounded-lg border border-amber-200 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <span>View History</span>
                </button>
                <a
                  href="/api/export/csv"
                  className="flex-1 py-2 px-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg shadow-xs flex items-center justify-center gap-1 transition-colors text-center cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Master CSV</span>
                </a>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('exports')}
                className="w-full py-2 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Child Voice Features CSV (24 Columns)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wide">Active Studies</span>
            <FolderKanban className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{metrics?.active_studies_count ?? 0}</div>
          <button
            type="button"
            onClick={() => onNavigate('studies')}
            className="text-xs text-indigo-600 font-semibold hover:underline mt-2 inline-flex items-center gap-1 cursor-pointer"
          >
            View Studies <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wide">Coded Participants</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{metrics?.total_participants_count ?? 0}</div>
          <button
            type="button"
            onClick={() => onNavigate('participants')}
            className="text-xs text-indigo-600 font-semibold hover:underline mt-2 inline-flex items-center gap-1 cursor-pointer"
          >
            Manage Coded Cohort <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wide">Completed Sessions</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700">{metrics?.completed_sessions_count ?? 0}</div>
          <div className="text-xs text-slate-500 mt-2">
            {metrics?.in_progress_sessions_count ?? 0} currently in progress
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wide">Stored Recordings</span>
            <Mic className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{metrics?.total_recordings_count ?? 0}</div>
          <div className="text-xs text-slate-500 mt-2">
            Raw audio preserved on disk
          </div>
        </div>
      </div>

      {/* Review & Data Quality Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-amber-800 text-xs font-bold uppercase tracking-wider mb-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>Items Requiring Review</span>
            </div>
            <div className="text-3xl font-extrabold text-amber-900 mb-1">
              {metrics?.recordings_needing_review_count ?? 0}
            </div>
            <p className="text-xs text-amber-800">
              Responses with automatic estimates awaiting researcher verification or examiner flagging.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('review')}
            className="mt-4 w-full py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
          >
            Review & Verify Responses
          </button>
        </div>

        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-blue-800 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <span>Acoustic Analyses</span>
            </div>
            <div className="text-3xl font-extrabold text-blue-900 mb-1">
              {metrics?.automatic_analyses_count ?? 0}
            </div>
            <p className="text-xs text-blue-800">
              Waveform duration, pause count, and speech rate estimates processed by the analysis pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dataset')}
            className="mt-4 w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
          >
            Inspect Audio Analytics
          </button>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-bold uppercase tracking-wider mb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Data Quality Check</span>
            </div>
            <div className="text-3xl font-extrabold text-emerald-900 mb-1">
              {metrics?.data_quality_issues_count === 0 ? '100% Valid' : `${metrics?.data_quality_issues_count} Flags`}
            </div>
            <p className="text-xs text-emerald-800">
              Continuous validation for audio file integrity, checksum matching, and stimulus alignment.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dataset')}
            className="mt-4 w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
          >
            Open Dataset Viewer
          </button>
        </div>
      </div>

      {/* Recent Sessions */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-800">Recent Research Sessions</h3>
            <p className="text-xs text-slate-500">Live and completed test administrations</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sessions')}
            className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            View All Sessions
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="px-6 py-3">Session Code</th>
                <th className="px-6 py-3">Participant</th>
                <th className="px-6 py-3">Study</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Responses</th>
                <th className="px-6 py-3">Created</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics?.recent_sessions && metrics.recent_sessions.length > 0 ? (
                metrics.recent_sessions.map((ses) => (
                  <tr key={ses.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-3 font-semibold text-slate-800">{ses.session_code}</td>
                    <td className="px-6 py-3">
                      <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                        {ses.participant_code}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-slate-600">{ses.study_code}</td>
                    <td className="px-6 py-3">
                      <Badge status={ses.status} />
                    </td>
                    <td className="px-6 py-3 text-slate-600">{ses.response_count || 0} recorded</td>
                    <td className="px-6 py-3 text-slate-500">
                      {new Date(ses.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-3 text-right">
                      {ses.status === 'IN_PROGRESS' || ses.status === 'NOT_STARTED' ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('sessions', { launchSessionId: ses.id })}
                          className="px-2.5 py-1 bg-indigo-600 text-white font-medium rounded hover:bg-indigo-700 transition-colors cursor-pointer"
                        >
                          Resume
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate('review', { sessionId: ses.id })}
                          className="px-2.5 py-1 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 transition-colors cursor-pointer"
                        >
                          Review Data
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                    No research sessions found. Click &quot;Start Session&quot; to begin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
