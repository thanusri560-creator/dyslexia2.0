import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { ResearchSession, Study, Participant } from '../../../types/index.ts';
import { Badge } from '../common/Badge.tsx';
import { Modal } from '../common/Modal.tsx';
import { TabKey } from '../common/Sidebar.tsx';
import {
  PlayCircle,
  Plus,
  RotateCcw,
  CheckCircle2,
  Clock,
  CheckSquare,
  AlertCircle,
  ShieldCheck,
  Search
} from 'lucide-react';

interface SessionsViewProps {
  onNavigate: (tab: TabKey, context?: any) => void;
  initialContext?: any;
}

export const SessionsView: React.FC<SessionsViewProps> = ({ onNavigate, initialContext }) => {
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [studies, setStudies] = useState<Study[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [selectedStudyId, setSelectedStudyId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [reopeningSession, setReopeningSession] = useState<ResearchSession | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  // Create Form State
  const [selectedParticipantId, setSelectedParticipantId] = useState('');
  const [sessionCode, setSessionCode] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmAuth, setConfirmAuth] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchSessions = async () => {
    try {
      setLoading(true);
      const [resStudies, resSessions, resParts] = await Promise.all([
        ApiClient.getStudies(),
        ApiClient.getSessions(selectedStudyId || undefined, undefined, selectedStatus || undefined),
        ApiClient.getParticipants()
      ]);
      setStudies(resStudies.studies);
      setSessions(resSessions.sessions);
      setParticipants(resParts.participants);

      if (!selectedStudyId && resStudies.studies.length > 0) {
        setSelectedStudyId(resStudies.studies[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, [selectedStudyId, selectedStatus]);

  useEffect(() => {
    if (initialContext?.participantId) {
      setSelectedParticipantId(initialContext.participantId);
      if (initialContext.studyId) setSelectedStudyId(initialContext.studyId);
      setIsCreateOpen(true);
    }
  }, [initialContext]);

  const openCreateModal = () => {
    const study = studies.find(s => s.id === selectedStudyId) || studies[0];
    const candidateParticipant = participants.find(p => p.study_id === study?.id) || participants[0];

    setSelectedParticipantId(candidateParticipant ? candidateParticipant.id : '');
    const num = sessions.length + 1;
    setSessionCode(`SES-${candidateParticipant?.participant_code || 'C001'}-${String(num).padStart(2, '0')}`);
    setNotes('');
    setConfirmAuth(true);
    setFormError(null);
    setIsCreateOpen(true);
  };

  const handleParticipantChange = (partId: string) => {
    setSelectedParticipantId(partId);
    const p = participants.find(item => item.id === partId);
    if (p) {
      const pSessions = sessions.filter(s => s.participant_id === partId);
      setSessionCode(`SES-${p.participant_code}-${String(pSessions.length + 1).padStart(2, '0')}`);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const participant = participants.find(p => p.id === selectedParticipantId);
    if (!participant) {
      setFormError('Please select a valid participant');
      return;
    }

    try {
      const res = await ApiClient.createSession({
        study_id: participant.study_id,
        participant_id: participant.id,
        session_code: sessionCode.trim().toUpperCase(),
        notes,
        confirm_authorization: confirmAuth
      });

      setIsCreateOpen(false);
      // Immediately launch Task Runner for the newly created session!
      onNavigate('tasks', { launchSessionId: res.session.id });
    } catch (err: any) {
      setFormError(err.message || 'Failed to create research session');
    }
  };

  const handleReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopeningSession) return;
    setFormError(null);
    if (!reopenReason || reopenReason.trim().length < 5) {
      setFormError('Please provide an explicit research justification (at least 5 characters) to reopen this completed session.');
      return;
    }

    try {
      const res = await ApiClient.reopenSession(reopeningSession.id, reopenReason.trim());
      setReopeningSession(null);
      setReopenReason('');
      fetchSessions();
      onNavigate('tasks', { launchSessionId: res.session.id });
    } catch (err: any) {
      setFormError(err.message || 'Failed to reopen session');
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Research Sessions</h2>
          <p className="text-xs text-slate-500 mt-1">
            Standardized task administrations, locked stimulus pack versions, and oral recording collections.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Research Session
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex-1">
          <label htmlFor="filter-study-select" className="block text-[11px] font-semibold text-slate-500 mb-1">Filter by Study</label>
          <select
            id="filter-study-select"
            value={selectedStudyId}
            onChange={(e) => setSelectedStudyId(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Studies</option>
            {studies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.study_code} - {s.study_name}
              </option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-60">
          <label htmlFor="filter-status-select" className="block text-[11px] font-semibold text-slate-500 mb-1">Filter by Status</label>
          <select
            id="filter-status-select"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Statuses</option>
            <option value="NOT_STARTED">NOT STARTED</option>
            <option value="IN_PROGRESS">IN PROGRESS</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>
      </div>

      {/* Sessions Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="px-6 py-3">Session Code</th>
                <th className="px-6 py-3">Participant</th>
                <th className="px-6 py-3">Study</th>
                <th className="px-6 py-3">Stimulus Version</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Responses</th>
                <th className="px-6 py-3">Audio Recordings</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400">
                    Loading sessions...
                  </td>
                </tr>
              ) : sessions.length > 0 ? (
                sessions.map((ses) => (
                  <tr key={ses.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-3.5 font-bold font-mono text-slate-900">{ses.session_code}</td>
                    <td className="px-6 py-3.5">
                      <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-800 font-semibold">
                        {ses.participant_code}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-slate-600 font-medium">{ses.study_code}</td>
                    <td className="px-6 py-3.5 text-slate-500 font-mono text-[11px]">
                      v{ses.stimulus_pack_version}
                    </td>
                    <td className="px-6 py-3.5">
                      <Badge status={ses.status} />
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">{ses.response_count || 0}</td>
                    <td className="px-6 py-3.5 text-slate-600">{ses.recording_count || 0} files</td>
                    <td className="px-6 py-3.5 text-right space-x-2">
                      {ses.status === 'NOT_STARTED' || ses.status === 'IN_PROGRESS' ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('tasks', { launchSessionId: ses.id })}
                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded transition-colors inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          Launch Tasks
                        </button>
                      ) : ses.status === 'COMPLETED' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onNavigate('review', { sessionId: ses.id })}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded transition-colors cursor-pointer"
                          >
                            Review
                          </button>
                          <button
                            type="button"
                            onClick={() => setReopeningSession(ses)}
                            className="px-2 py-1 text-slate-500 hover:text-amber-700 rounded transition-colors text-[11px] cursor-pointer"
                            title="Reopen completed session"
                          >
                            Reopen...
                          </button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400">
                    No sessions found. Create a session to start collecting data.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Session Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create Research Session">
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Coded Participant
            </label>
            <select
              value={selectedParticipantId}
              onChange={(e) => handleParticipantChange(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">-- Choose Participant --</option>
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.participant_code} (Age: {p.age}, Grade: {p.grade}, Class: {p.class_name}) - Study: {p.study_code || 'Assigned'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Session Code (Unique identifier)
            </label>
            <input
              type="text"
              required
              value={sessionCode}
              onChange={(e) => setSessionCode(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Examiner Environment Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
              placeholder="e.g. Quiet library room, desktop microphone setup"
            />
          </div>

          {/* Ethics / Consent Protocol Gate */}
          <div className="p-4 bg-emerald-50/80 border border-emerald-300 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs uppercase tracking-wide">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Institutional Research Ethics Gate</span>
            </div>
            <label className="flex items-start gap-2.5 text-xs text-emerald-900 cursor-pointer pt-1">
              <input
                type="checkbox"
                required
                checked={confirmAuth}
                onChange={(e) => setConfirmAuth(e.target.checked)}
                className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="leading-snug">
                I confirm that institutional review board (IRB) ethics protocol approval and signed parental/guardian authorization 
                have been verified for this child participant before initiating task presentation or audio recording.
              </span>
            </label>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!confirmAuth}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Create & Launch Tasks
            </button>
          </div>
        </form>
      </Modal>

      {/* Controlled Reopen Modal */}
      <Modal
        isOpen={!!reopeningSession}
        onClose={() => setReopeningSession(null)}
        title={`Reopen Session: ${reopeningSession?.session_code}`}
      >
        <form onSubmit={handleReopen} className="space-y-4">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            <strong>RESEARCH AUDIT REQUIREMENT:</strong> To preserve research provenance, completed sessions cannot be modified silently. 
            An explicit justification is recorded in the permanent audit trail.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Examiner Justification / Reopen Reason
            </label>
            <textarea
              required
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
              placeholder="e.g. Protocol interrupted by fire drill; resuming remaining task items per supervisor approval."
            />
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setReopeningSession(null)}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Confirm Reopen & Launch
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
