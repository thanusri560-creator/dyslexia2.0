import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { Participant, Study } from '../../../types/index.ts';
import { Modal } from '../common/Modal.tsx';
import { TabKey } from '../common/Sidebar.tsx';
import {
  Users,
  Plus,
  Search,
  ShieldCheck,
  PlayCircle,
  FileCheck,
  AlertTriangle,
  History,
  Lock
} from 'lucide-react';

interface ParticipantsViewProps {
  onNavigate: (tab: TabKey, context?: any) => void;
}

export const ParticipantsView: React.FC<ParticipantsViewProps> = ({ onNavigate }) => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [studies, setStudies] = useState<Study[]>([]);
  const [selectedStudyId, setSelectedStudyId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [authorizingParticipant, setAuthorizingParticipant] = useState<Participant | null>(null);
  const [inspectingParticipant, setInspectingParticipant] = useState<any | null>(null);

  // Form states
  const [pCode, setPCode] = useState('');
  const [age, setAge] = useState('8');
  const [grade, setGrade] = useState('3rd');
  const [className, setClassName] = useState('Grade-3A');
  const [gender, setGender] = useState<'F' | 'M' | 'O' | 'U'>('F');
  const [confirmAuthOnCreate, setConfirmAuthOnCreate] = useState(true);
  const [protocolRef, setProtocolRef] = useState('IRB-2026-LIT-084');
  const [formError, setFormError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [resStudies, resParts] = await Promise.all([
        ApiClient.getStudies(),
        ApiClient.getParticipants(selectedStudyId || undefined, searchTerm || undefined)
      ]);
      setStudies(resStudies.studies);
      setParticipants(resParts.participants);
      if (!selectedStudyId && resStudies.studies.length > 0) {
        setSelectedStudyId(resStudies.studies[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load participants:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedStudyId, searchTerm]);

  const openCreateModal = () => {
    const nextNum = participants.length + 1;
    setPCode(`C${String(nextNum).padStart(3, '0')}`);
    setAge('8');
    setGrade('3rd');
    setClassName('Grade-3A');
    setGender('F');
    setConfirmAuthOnCreate(true);
    setProtocolRef('IRB-2026-LIT-084-RESEARCH-CONSENT');
    setFormError(null);
    setIsCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await ApiClient.createParticipant({
        study_id: selectedStudyId || (studies[0]?.id),
        participant_code: pCode.trim().toUpperCase(),
        age: parseInt(age, 10),
        grade: grade.trim(),
        class_name: className.trim(),
        gender,
        confirm_authorization: confirmAuthOnCreate,
        protocol_reference: protocolRef
      });
      setIsCreateOpen(false);
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to register participant');
    }
  };

  const handleAuthorize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorizingParticipant) return;
    try {
      await ApiClient.authorizeParticipant(authorizingParticipant.id, protocolRef, 'Institutional research ethics confirmed by examiner.');
      setAuthorizingParticipant(null);
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to record authorization');
    }
  };

  const inspectParticipant = async (p: Participant) => {
    try {
      const res = await ApiClient.getParticipant(p.id);
      setInspectingParticipant(res);
    } catch (err: any) {
      alert(err.message || 'Failed to load participant details');
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Coded Participants</h2>
          <p className="text-xs text-slate-500 mt-1">
            Anonymous research identifiers with school cohort demographics and institutional protocol approvals.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Coded Participant
        </button>
      </div>

      {/* Strict Privacy / De-identification Notice */}
      <div className="bg-slate-100 border border-slate-300 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700">
        <Lock className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-900">Research Privacy Protection Protocol:</span>
          <p className="mt-0.5 text-slate-600 leading-relaxed">
            In compliance with student research privacy regulations, this system strictly accepts only pseudonymous participant codes (e.g., C001, C002). 
            Child names, parental names, phone numbers, home addresses, and emails are strictly prohibited from being entered or stored.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by participant code (e.g. C001), grade, class..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="w-full sm:w-64">
          <select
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
      </div>

      {/* Participant List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="px-6 py-3">Participant Code</th>
                <th className="px-6 py-3">Study</th>
                <th className="px-6 py-3">Age</th>
                <th className="px-6 py-3">Grade</th>
                <th className="px-6 py-3">Class/Cohort</th>
                <th className="px-6 py-3">Authorization</th>
                <th className="px-6 py-3">Sessions</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400">
                    Loading participants...
                  </td>
                </tr>
              ) : participants.length > 0 ? (
                participants.map((p: any) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-3.5">
                      <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded text-xs">
                        {p.participant_code}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-slate-600 font-medium">{p.study_code}</td>
                    <td className="px-6 py-3.5 text-slate-700">{p.age} yrs</td>
                    <td className="px-6 py-3.5 text-slate-700">{p.grade}</td>
                    <td className="px-6 py-3.5 text-slate-600">{p.class_name}</td>
                    <td className="px-6 py-3.5">
                      {(p.authorization_count || 0) > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          Authorized
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAuthorizingParticipant(p)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 hover:bg-amber-100 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Verify IRB
                        </button>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">
                      {p.session_count || 0} sessions
                    </td>
                    <td className="px-6 py-3.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => inspectParticipant(p)}
                        className="px-2.5 py-1 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                      >
                        History
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('sessions', { participantId: p.id, studyId: p.study_id })}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded transition-colors inline-flex items-center gap-1 cursor-pointer"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        Session
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400">
                    No coded participants found matching query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Participant Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Register Coded Research Participant">
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            <strong>STRICT PII RESTRICTION:</strong> Do not enter real child names, initials, phone numbers, or addresses. 
            Use only assigned coded identification numbers.
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Participant Code (e.g. C004)
              </label>
              <input
                type="text"
                required
                value={pCode}
                onChange={(e) => setPCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Age (Years)
              </label>
              <input
                type="number"
                required
                min={4}
                max={18}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                School Grade Level
              </label>
              <input
                type="text"
                required
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. 2nd, 3rd, 4th"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Classroom / Cohort Identifier
              </label>
              <input
                type="text"
                required
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. Class-3B"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Gender (Demographic Research Variable - Optional)
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as any)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="F">Female (F)</option>
              <option value="M">Male (M)</option>
              <option value="O">Other (O)</option>
              <option value="U">Undisclosed / Unspecified (U)</option>
            </select>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmAuthOnCreate}
                onChange={(e) => setConfirmAuthOnCreate(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Confirm Institutional & Parental Research Consent</span>
            </label>
            <p className="text-[11px] text-slate-500 pl-5">
              Confirm that signed parental authorization and institutional ethics approvals are filed before recording.
            </p>

            {confirmAuthOnCreate && (
              <div className="pl-5 pt-1">
                <input
                  type="text"
                  value={protocolRef}
                  onChange={(e) => setProtocolRef(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs font-mono"
                  placeholder="IRB Protocol Reference"
                />
              </div>
            )}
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
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Save Participant
            </button>
          </div>
        </form>
      </Modal>

      {/* Authorize Modal */}
      <Modal
        isOpen={!!authorizingParticipant}
        onClose={() => setAuthorizingParticipant(null)}
        title={`Verify Protocol Authorization: ${authorizingParticipant?.participant_code}`}
      >
        <form onSubmit={handleAuthorize} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Record examiner verification that institutional review board (IRB) ethics clearance and signed parental/guardian 
            research consent are on file for participant <strong>{authorizingParticipant?.participant_code}</strong>.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Protocol Reference Code
            </label>
            <input
              type="text"
              required
              value={protocolRef}
              onChange={(e) => setProtocolRef(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAuthorizingParticipant(null)}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Confirm Authorization
            </button>
          </div>
        </form>
      </Modal>

      {/* Inspect History Modal */}
      <Modal
        isOpen={!!inspectingParticipant}
        onClose={() => setInspectingParticipant(null)}
        title={`Participant History: ${inspectingParticipant?.participant?.participant_code}`}
        maxWidth="max-w-2xl"
      >
        {inspectingParticipant && (
          <div className="space-y-6">
            <div className="grid grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Study</span>
                <span className="font-bold text-slate-800">{inspectingParticipant.participant.study_code}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Age / Grade</span>
                <span className="font-bold text-slate-800">{inspectingParticipant.participant.age} yrs • {inspectingParticipant.participant.grade}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Classroom</span>
                <span className="font-bold text-slate-800">{inspectingParticipant.participant.class_name}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Total Sessions</span>
                <span className="font-bold text-slate-800">{inspectingParticipant.sessions.length}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-indigo-600" />
                <span>Session Records</span>
              </h4>
              {inspectingParticipant.sessions.length > 0 ? (
                <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100 text-xs">
                  {inspectingParticipant.sessions.map((ses: any) => (
                    <div key={ses.id} className="p-3 flex items-center justify-between hover:bg-slate-50">
                      <div>
                        <div className="font-mono font-bold text-slate-800">{ses.session_code}</div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(ses.created_at).toLocaleString()} • {ses.response_count || 0} responses • {ses.recording_count || 0} recordings
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px] font-semibold">
                          {ses.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingParticipant(null);
                            onNavigate('review', { sessionId: ses.id });
                          }}
                          className="px-2 py-1 text-xs text-indigo-600 hover:bg-indigo-50 rounded font-semibold cursor-pointer"
                        >
                          Review Data
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">No sessions recorded yet.</p>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Ethics Protocol Authorizations</span>
              </h4>
              {inspectingParticipant.authorizations.length > 0 ? (
                <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100 text-xs">
                  {inspectingParticipant.authorizations.map((auth: any) => (
                    <div key={auth.id} className="p-3 text-xs text-slate-700">
                      <div className="font-mono font-semibold text-emerald-800">{auth.protocol_reference}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Confirmed on {new Date(auth.confirmed_at).toLocaleString()} by {auth.researcher_name || 'Authorized Researcher'}
                      </div>
                      {auth.notes && <div className="text-slate-600 text-[11px] mt-1">{auth.notes}</div>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">No authorizations logged.</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
