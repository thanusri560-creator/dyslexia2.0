import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { Participant, ResearchSession, TaskResponse } from '../../../types/index.ts';
import { Badge } from '../common/Badge.tsx';
import { AudioPlayer } from '../common/AudioPlayer.tsx';
import { Modal } from '../common/Modal.tsx';
import { TabKey } from '../common/Sidebar.tsx';
import {
  Users,
  Search,
  Download,
  Calendar,
  Clock,
  Volume2,
  FileSpreadsheet,
  PlayCircle,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';

interface StudentHistoryViewProps {
  onNavigate?: (tab: TabKey, context?: any) => void;
}

export const StudentHistoryView: React.FC<StudentHistoryViewProps> = ({ onNavigate }) => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Participant | null>(null);
  const [studentSessions, setStudentSessions] = useState<ResearchSession[]>([]);
  const [studentResponses, setStudentResponses] = useState<TaskResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('');

  const fetchParticipants = async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getParticipants(undefined, searchTerm || undefined);
      setParticipants(res.participants);
      if (res.participants.length > 0 && !selectedStudent) {
        loadStudentDetails(res.participants[0]);
      }
    } catch (err) {
      console.error('Failed to load student records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParticipants();
  }, [searchTerm]);

  const loadStudentDetails = async (student: Participant) => {
    setSelectedStudent(student);
    setDetailsLoading(true);
    try {
      const [resPart, resResp] = await Promise.all([
        ApiClient.getParticipant(student.id),
        ApiClient.getResponses({ participant_id: student.id })
      ]);
      setStudentSessions(resPart.sessions);
      setStudentResponses(resResp.responses);
    } catch (err) {
      console.error('Failed to load student session history:', err);
    } finally {
      setDetailsLoading(false);
    }
  };

  const filteredStudents = participants.filter(p => {
    if (selectedGrade && p.grade !== selectedGrade) return false;
    return true;
  });

  const [downloadingChildCsv, setDownloadingChildCsv] = useState(false);

  const handleDownloadChildFeaturesCsv = async () => {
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
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      link.download = `child_dyslexia_voice_features_${timestamp}.csv`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(objectUrl);
      document.body.removeChild(link);
    } catch (e) {
      console.error('Failed to download child features CSV:', e);
    } finally {
      setDownloadingChildCsv(false);
    }
  };

  const handleExportMasterCsv = () => {
    // Downloads all student records in one CSV file!
    window.location.href = '/api/export/csv';
  };

  const handleExportMasterXlsx = () => {
    window.location.href = '/api/export/xlsx';
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Title & Master Export Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Student Records & Testing History</h2>
          <p className="text-xs text-slate-500 mt-1">
            Complete assessment records for all students with trial observations, live speech recognition, and audio playbacks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadChildFeaturesCsv}
            disabled={downloadingChildCsv}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            title="Download the 24 standardized vocal features of all children in CSV file"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingChildCsv ? 'Downloading CSV...' : 'Download Child Features CSV (24 Columns)'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportMasterCsv}
            className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
            title="Download every student and trial record in one unified CSV file"
          >
            <Download className="w-4 h-4" />
            <span>Raw Trials CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportMasterXlsx}
            className="px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Excel Workbook</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by student name (e.g. Emma, Liam) or code..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="w-full sm:w-48">
          <select
            value={selectedGrade}
            onChange={(e) => setSelectedGrade(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Grade Classes</option>
            <option value="1st">1st Grade</option>
            <option value="2nd">2nd Grade</option>
            <option value="3rd">3rd Grade</option>
          </select>
        </div>
      </div>

      {/* Dual Layout: Student Roster (Left) + Detailed History Timeline (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Student List */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wide px-1 block">
            Students Roster ({filteredStudents.length})
          </span>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 max-h-[700px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-slate-400 text-xs">Loading students...</div>
            ) : filteredStudents.length > 0 ? (
              filteredStudents.map((student) => {
                const isSelected = selectedStudent?.id === student.id;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => loadStudentDetails(student)}
                    className={`w-full text-left p-4 transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected ? 'bg-indigo-50/80 border-l-4 border-indigo-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {student.student_name || `Student ${student.participant_code}`}
                        </span>
                        <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                          {student.participant_code}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {student.grade} • {student.class_name} • {student.age} yrs
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                        {student.session_count || 0} sessions
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                No students match query.
              </div>
            )}
          </div>
        </div>

        {/* Right: Detailed Testing History & Trial Timeline */}
        <div className="lg:col-span-2 space-y-4">
          {selectedStudent ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
              {/* Student Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-2xl font-bold text-slate-900">
                      {selectedStudent.student_name || selectedStudent.participant_code}
                    </h3>
                    <span className="font-mono text-xs font-bold bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                      {selectedStudent.participant_code}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Class: <strong>{selectedStudent.class_name}</strong> • Grade: <strong>{selectedStudent.grade}</strong> • Age: <strong>{selectedStudent.age} yrs</strong>
                  </p>
                </div>

                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('live-test')}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <PlayCircle className="w-4 h-4" />
                    New Test for Student
                  </button>
                )}
              </div>

              {/* Sessions Overview Cards */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wide block">
                  Completed Assessment Sessions ({studentSessions.length})
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {studentSessions.map((ses) => (
                    <div key={ses.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-xs text-slate-900">{ses.session_code}</span>
                        <Badge status={ses.status} size="sm" />
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Date: {new Date(ses.created_at).toLocaleDateString()} • {ses.response_count || 0} trials recorded
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Trial-by-Trial Historical Responses with Audio Replay */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Trial Observations & Audio Recordings ({studentResponses.length})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Includes words, sentences, stories & synonyms
                  </span>
                </div>

                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {studentResponses.length > 0 ? (
                    studentResponses.map((r, idx) => (
                      <div
                        key={r.id}
                        className="p-4 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                                {r.task_code}
                              </span>
                              <span className="text-xs font-semibold text-slate-600">
                                {r.task_name}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-slate-900 mt-1">
                              {r.stimulus_content}
                            </div>
                          </div>

                          <Badge status={r.verification_status} size="sm" />
                        </div>

                        {/* Spoken response vs Target */}
                        <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                          <div className="p-2 bg-white rounded-lg border border-slate-200">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Target:</span>
                            <span className="font-mono font-bold text-emerald-800">{r.expected_response || 'Standard vocal'}</span>
                          </div>
                          <div className="p-2 bg-white rounded-lg border border-slate-200">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Student Spoken Words:</span>
                            <span className="font-mono font-bold text-indigo-800">{r.automatic_estimate || r.raw_response || 'Captured'}</span>
                          </div>
                        </div>

                        {/* Audio Player and Latency */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                          <div>
                            <span>Latency: <strong className="font-mono text-slate-800">{r.response_latency_ms ? `${r.response_latency_ms} ms` : '-'}</strong></span>
                            {r.notes && <span className="ml-3 italic text-slate-600">Notes: {r.notes}</span>}
                          </div>

                          {r.recording_id && (
                            <div className="w-full sm:w-64">
                              <AudioPlayer src={ApiClient.getAudioUrl(r.recording_id)} />
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      No trial responses recorded yet for this student.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-12 text-center text-slate-400 text-xs">
              Select a student to view their assessment records.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
