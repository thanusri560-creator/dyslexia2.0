import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { Study, TaskDefinition, DataQualityReport } from '../../../types/index.ts';
import { Badge } from '../common/Badge.tsx';
import { Modal } from '../common/Modal.tsx';
import { AudioPlayer } from '../common/AudioPlayer.tsx';
import {
  Database,
  Search,
  Filter,
  Download,
  ShieldCheck,
  AlertTriangle,
  Play,
  Volume2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Info,
  CheckCircle2
} from 'lucide-react';

export const DatasetView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'dataset' | 'quality'>('dataset');
  const [data, setData] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });
  const [studies, setStudies] = useState<Study[]>([]);
  const [tasks, setTasks] = useState<TaskDefinition[]>([]);
  const [qualityReport, setQualityReport] = useState<DataQualityReport | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStudyId, setSelectedStudyId] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [selectedVerification, setSelectedVerification] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState<'DESC' | 'ASC'>('DESC');

  // Detail Modal
  const [inspectingRow, setInspectingRow] = useState<any | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [resDataset, resStudies, resTasks, resQuality] = await Promise.all([
        ApiClient.getDataset({
          page: pagination.page,
          limit: pagination.limit,
          search: searchTerm || undefined,
          study_id: selectedStudyId || undefined,
          task_id: selectedTaskId || undefined,
          verification_status: selectedVerification || undefined,
          sort_by: sortBy,
          sort_order: sortOrder
        }),
        ApiClient.getStudies(),
        ApiClient.getTasks(),
        ApiClient.getQualityReport()
      ]);

      setData(resDataset.data);
      setPagination(resDataset.pagination);
      setStudies(resStudies.studies);
      setTasks(resTasks.tasks);
      setQualityReport(resQuality.report);
    } catch (err: any) {
      console.error('Failed to load dataset:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [pagination.page, selectedStudyId, selectedTaskId, selectedVerification, sortBy, sortOrder]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPagination(prev => ({ ...prev, page: 1 }));
    fetchData();
  };

  const [downloadingChildCsv, setDownloadingChildCsv] = useState(false);

  const handleDownloadChildFeaturesCsv = async () => {
    setDownloadingChildCsv(true);
    try {
      const url = ApiClient.getChildFeaturesCsvUrl({ study_id: selectedStudyId || undefined });
      const token = (ApiClient as any).getToken?.();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      link.download = `child_dyslexia_voice_features_${timestamp}.csv`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(objectUrl);
      document.body.removeChild(link);
    } catch (e) {
      console.error('Download error:', e);
    } finally {
      setDownloadingChildCsv(false);
    }
  };

  const handleExportCsv = () => {
    const url = ApiClient.getDatasetExportUrl('csv', {
      study_id: selectedStudyId,
      task_id: selectedTaskId,
      verification_status: selectedVerification
    });
    ApiClient.downloadAuthenticatedFile(
      url,
      `dyslexia_research_dataset_${new Date().toISOString().slice(0, 10)}.csv`
    ).catch(err => console.error('Dataset CSV export failed:', err));
  };

  const handleExportXlsx = () => {
    const url = ApiClient.getDatasetExportUrl('xlsx', {
      study_id: selectedStudyId,
      task_id: selectedTaskId,
      verification_status: selectedVerification
    });
    ApiClient.downloadAuthenticatedFile(
      url,
      `dyslexia_research_dataset_${new Date().toISOString().slice(0, 10)}.xlsx`
    ).catch(err => console.error('Dataset XLSX export failed:', err));
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Title & Subtabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Research Dataset Viewer</h2>
          <p className="text-xs text-slate-500 mt-1">
            Structured literacy response observations, automatic features, and raw audio references.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-slate-100 p-1 rounded-lg flex items-center gap-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveSubTab('dataset')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeSubTab === 'dataset' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Data Grid
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('quality')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeSubTab === 'quality' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Quality & Integrity Audit
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadChildFeaturesCsv}
            disabled={downloadingChildCsv}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Download the 24 standardized vocal features of all children in CSV file"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            <span>{downloadingChildCsv ? 'Downloading CSV...' : 'Child Features CSV (24 Columns)'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Download complete student records dataset in one unified CSV file"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            <span>Raw Trials CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            Excel (.xlsx)
          </button>
        </div>
      </div>

      {activeSubTab === 'quality' ? (
        /* Quality & Audit Tab */
        <div className="space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3 text-xs text-blue-900">
            <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">DATA INTEGRITY STANDARDS:</span>
              <p className="mt-0.5 leading-relaxed">
                These quality indicators monitor missing audio recordings, failed uploads, and pending review queues. 
                They serve purely to safeguard research dataset validity. <strong>Do not interpret data quality indicators as diagnostic child classifications.</strong>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider block mb-1">
                Total Responses
              </span>
              <div className="text-2xl font-bold text-slate-900">{qualityReport?.total_responses ?? 0}</div>
              <span className="text-[11px] text-slate-400 mt-1 block">Presented trial items</span>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider block mb-1">
                Preserved Audio Files
              </span>
              <div className="text-2xl font-bold text-emerald-700">{qualityReport?.total_recordings ?? 0}</div>
              <span className="text-[11px] text-slate-400 mt-1 block">Stored safely on disk</span>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider block mb-1">
                Pending Examiner Review
              </span>
              <div className="text-2xl font-bold text-amber-600">{qualityReport?.unreviewed_estimates ?? 0}</div>
              <span className="text-[11px] text-slate-400 mt-1 block">Auto estimates awaiting verification</span>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider block mb-1">
                Failed Audio Uploads
              </span>
              <div className="text-2xl font-bold text-rose-600">{qualityReport?.failed_uploads ?? 0}</div>
              <span className="text-[11px] text-slate-400 mt-1 block">Zero data loss target</span>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Research Provenance & Integrity Checklist</h3>
            <div className="space-y-3 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>All recordings are hashed with SHA-256 upon disk persistence.</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Stimulus pack version is immutably locked at session creation time.</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Automatic feature extraction does not overwrite researcher-verified values.</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Microphone duration is strictly recorded separately from stimulus-response latency.</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Data Grid Tab */
        <div className="space-y-4">
          {/* Filters Bar */}
          <form onSubmit={handleSearchSubmit} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-5 gap-3">
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search participant code, stimulus, response..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <select
                value={selectedStudyId}
                onChange={(e) => {
                  setSelectedStudyId(e.target.value);
                  setPagination(prev => ({ ...prev, page: 1 }));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Studies</option>
                {studies.map(s => (
                  <option key={s.id} value={s.id}>{s.study_code}</option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={selectedTaskId}
                onChange={(e) => {
                  setSelectedTaskId(e.target.value);
                  setPagination(prev => ({ ...prev, page: 1 }));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Tasks</option>
                {tasks.map(t => (
                  <option key={t.id} value={t.id}>{t.task_code} - {t.task_name}</option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={selectedVerification}
                onChange={(e) => {
                  setSelectedVerification(e.target.value);
                  setPagination(prev => ({ ...prev, page: 1 }));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Statuses</option>
                <option value="RESEARCHER_VERIFIED">RESEARCHER VERIFIED</option>
                <option value="AUTO_ESTIMATED">AUTO ESTIMATED</option>
                <option value="REQUIRES_REVIEW">REQUIRES REVIEW</option>
                <option value="NOT_REVIEWED">NOT REVIEWED</option>
              </select>
            </div>
          </form>

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                  <tr>
                    <th className="px-5 py-3">Participant</th>
                    <th className="px-5 py-3">Session</th>
                    <th className="px-5 py-3">Task</th>
                    <th className="px-5 py-3">Stimulus</th>
                    <th className="px-5 py-3">Latency</th>
                    <th className="px-5 py-3">Auto Estimate</th>
                    <th className="px-5 py-3">Verified Value</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Audio / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="px-5 py-8 text-center text-slate-400">
                        Loading research dataset rows...
                      </td>
                    </tr>
                  ) : data.length > 0 ? (
                    data.map((row) => (
                      <tr key={row.response_id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-3 font-mono font-bold text-slate-800">
                          {row.participant_code}
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-600">{row.session_code}</td>
                        <td className="px-5 py-3">
                          <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 font-bold">
                            {row.task_code}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900 max-w-[200px] truncate">
                          {row.stimulus_content}
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-600">
                          {row.response_latency_ms ? `${row.response_latency_ms} ms` : '-'}
                        </td>
                        <td className="px-5 py-3 font-mono text-indigo-700 max-w-[140px] truncate">
                          {row.automatic_estimate || '-'}
                        </td>
                        <td className="px-5 py-3 font-mono text-emerald-800 font-semibold max-w-[140px] truncate">
                          {row.researcher_verified_value || '-'}
                        </td>
                        <td className="px-5 py-3">
                          <Badge status={row.verification_status} size="sm" />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setInspectingRow(row)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 rounded font-semibold transition-colors cursor-pointer"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="px-5 py-8 text-center text-slate-400">
                        No research records match active query.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination footer */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500">
              <div>
                Showing {data.length} of {pagination.total} total research response records
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                  className="p-1 border border-slate-300 rounded hover:bg-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span>
                  Page {pagination.page} of {pagination.totalPages || 1}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                  className="p-1 border border-slate-300 rounded hover:bg-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Modal */}
      <Modal
        isOpen={!!inspectingRow}
        onClose={() => setInspectingRow(null)}
        title={`Trial Inspection: ${inspectingRow?.participant_code} • ${inspectingRow?.task_code}-${inspectingRow?.item_code}`}
        maxWidth="max-w-2xl"
      >
        {inspectingRow && (
          <div className="space-y-6 text-xs">
            {/* Stimulus card */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Trial Stimulus & Expected Response
              </span>
              <div className="text-xl font-bold text-slate-900">{inspectingRow.stimulus_content}</div>
              <div className="flex items-center gap-4 text-slate-600 pt-1">
                <span>Target Response: <strong className="font-mono text-emerald-800">{inspectingRow.expected_response}</strong></span>
                <span>Response Mode: <strong className="font-mono">{inspectingRow.response_mode}</strong></span>
              </div>
            </div>

            {/* Audio player */}
            {inspectingRow.recording_id && (
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-indigo-600" />
                  Oral Audio Recording
                </span>
                <AudioPlayer src={ApiClient.getAudioUrl(inspectingRow.recording_id)} />
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono pt-1">
                  <span>Duration: {(inspectingRow.recording_duration_ms / 1000).toFixed(2)}s</span>
                  <span className="truncate max-w-[280px]">Checksum: {inspectingRow.checksum_sha256}</span>
                </div>
              </div>
            )}

            {/* Values comparison */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Automatic Acoustic Estimate</span>
                <div className="font-mono font-bold text-indigo-800 text-sm">{inspectingRow.automatic_estimate || 'N/A'}</div>
                <div className="text-[11px] text-slate-500">Speech Duration: {inspectingRow.speech_duration_ms || 'N/A'} ms</div>
                <div className="text-[11px] text-slate-500">Pause Count: {inspectingRow.pause_count || 0}</div>
              </div>

              <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-lg space-y-1">
                <span className="text-[10px] font-bold text-emerald-800 uppercase">Researcher Verified Value</span>
                <div className="font-mono font-bold text-emerald-900 text-sm">{inspectingRow.researcher_verified_value || 'Pending Verification'}</div>
                <div className="text-[11px] text-emerald-700">Status: {inspectingRow.verification_status}</div>
                {inspectingRow.notes && <div className="text-[11px] text-slate-600">Notes: {inspectingRow.notes}</div>}
              </div>
            </div>

            {/* Provenance trace */}
            <div className="p-3 bg-slate-100 rounded-lg text-[11px] text-slate-500 space-y-1">
              <div>Session: <span className="font-mono text-slate-700 font-semibold">{inspectingRow.session_code}</span></div>
              <div>Study: <span className="font-mono text-slate-700 font-semibold">{inspectingRow.study_code}</span></div>
              <div>Presented: {inspectingRow.presented_at ? new Date(inspectingRow.presented_at).toLocaleString() : 'N/A'}</div>
              <div>Measured Latency: <span className="font-mono text-slate-700 font-semibold">{inspectingRow.response_latency_ms} ms</span></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
