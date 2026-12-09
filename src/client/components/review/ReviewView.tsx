import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { TaskResponse, Study, ResearchSession, StoredAcousticFeatures, WordAlignment } from '../../../types/index.ts';
import { Badge } from '../common/Badge.tsx';
import { AudioPlayer } from '../common/AudioPlayer.tsx';
import {
  Volume2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Save,
  RefreshCw,
  Activity
} from 'lucide-react';

interface ReviewViewProps {
  initialSessionId?: string;
}

export const ReviewView: React.FC<ReviewViewProps> = ({ initialSessionId }) => {
  const [responses, setResponses] = useState<TaskResponse[]>([]);
  const [studies, setStudies] = useState<Study[]>([]);
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [selectedResponse, setSelectedResponse] = useState<TaskResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterStudyId, setFilterStudyId] = useState('');
  const [filterSessionId, setFilterSessionId] = useState(initialSessionId || '');
  const [filterStatus, setFilterStatus] = useState<string>('');

  // Editing form states
  const [verifiedValue, setVerifiedValue] = useState('');
  const [verifiedAccuracy, setVerifiedAccuracy] = useState<string>('');
  const [verificationStatus, setVerificationStatus] = useState<string>('RESEARCHER_VERIFIED');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectResponse = (r: TaskResponse) => {
    setSelectedResponse(r);
    setVerifiedValue(r.researcher_verified_value || r.automatic_estimate || r.raw_response || '');
    setVerifiedAccuracy(
      r.verification_status === 'RESEARCHER_VERIFIED' && r.accuracy_score !== null && r.accuracy_score !== undefined
        ? String(Math.round(r.accuracy_score))
        : ''
    );
    setVerificationStatus(r.verification_status === 'NOT_REVIEWED' ? 'RESEARCHER_VERIFIED' : r.verification_status);
    setNotes(r.notes || '');
    setSaveSuccess(false);
    setErrorMessage(null);
  };

  const fetchFiltersAndData = async (preserveSelectedId?: string) => {
    try {
      setLoading(true);
      const [resStudies, resSessions] = await Promise.all([
        ApiClient.getStudies(),
        ApiClient.getSessions(filterStudyId || undefined)
      ]);
      setStudies(resStudies.studies);
      setSessions(resSessions.sessions);

      const filterParams: Record<string, string> = {};
      if (filterStudyId) filterParams.study_id = filterStudyId;
      if (filterSessionId) filterParams.session_id = filterSessionId;
      if (filterStatus) filterParams.verification_status = filterStatus;

      const resResponses = await ApiClient.getResponses(filterParams);
      setResponses(resResponses.responses);

      if (resResponses.responses.length > 0) {
        const target = preserveSelectedId
          ? resResponses.responses.find(r => r.id === preserveSelectedId) || resResponses.responses[0]
          : resResponses.responses[0];
        selectResponse(target);
      } else {
        setSelectedResponse(null);
      }
    } catch (err: any) {
      console.error('Failed to load review data:', err);
      setErrorMessage(err.message || 'Failed to load review queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiltersAndData();
  }, [filterStudyId, filterSessionId, filterStatus]);

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResponse) return;
    setSaving(true);
    setSaveSuccess(false);
    setErrorMessage(null);

    try {
      const parsedAcc = verifiedAccuracy.trim() !== '' ? Number(verifiedAccuracy) : null;
      const res = await ApiClient.reviewResponse(selectedResponse.id, {
        researcher_verified_value: verifiedValue,
        verification_status: verificationStatus,
        notes,
        accuracy_score: parsedAcc !== null && Number.isFinite(parsedAcc) ? parsedAcc : null
      });

      setSaveSuccess(true);
      setResponses(prev =>
        prev.map(item => (item.id === selectedResponse.id ? { ...item, ...res.response } : item))
      );
      setSelectedResponse(prev => (prev ? { ...prev, ...res.response } : null));
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save review');
    } finally {
      setSaving(false);
    }
  };

  const handleRerunAnalysis = async () => {
    if (!selectedResponse?.recording_id) return;
    setReanalyzing(true);
    setErrorMessage(null);
    setSaveSuccess(false);
    try {
      await ApiClient.triggerAnalysis(selectedResponse.recording_id);
      await fetchFiltersAndData(selectedResponse.id);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to re-run speech analysis.');
    } finally {
      setReanalyzing(false);
    }
  };

  const parsedTokens: WordAlignment[] = (() => {
    if (!selectedResponse?.detected_tokens_json) return [];
    try {
      const parsed: unknown = JSON.parse(selectedResponse.detected_tokens_json);
      return Array.isArray(parsed) ? (parsed as WordAlignment[]) : [];
    } catch {
      return [];
    }
  })();

  const parsedAcoustics: StoredAcousticFeatures | null = (() => {
    if (!selectedResponse?.acoustic_features_json) return null;
    try {
      return JSON.parse(selectedResponse.acoustic_features_json) as StoredAcousticFeatures;
    } catch {
      return null;
    }
  })();

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Researcher Review & Verification</h2>
          <p className="text-xs text-slate-500 mt-1">
            Listen to raw recordings, inspect word-by-word alignment & measured acoustic telemetry, re-run AI analysis, and record verified research values.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <label htmlFor="review-study-filter" className="block text-[11px] font-semibold text-slate-500 mb-1">Study</label>
          <select
            id="review-study-filter"
            value={filterStudyId}
            onChange={(e) => {
              setFilterStudyId(e.target.value);
              setFilterSessionId('');
            }}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Studies</option>
            {studies.map(st => (
              <option key={st.id} value={st.id}>
                {st.study_code} — {st.study_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="review-session-filter" className="block text-[11px] font-semibold text-slate-500 mb-1">Session</label>
          <select
            id="review-session-filter"
            value={filterSessionId}
            onChange={(e) => setFilterSessionId(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Sessions</option>
            {sessions.map(s => (
              <option key={s.id} value={s.id}>
                {s.session_code} ({s.student_name || s.participant_code}) - {s.status}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="review-status-filter" className="block text-[11px] font-semibold text-slate-500 mb-1">Verification Status</label>
          <select
            id="review-status-filter"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Statuses</option>
            <option value="AUTO_ESTIMATED">AUTO ESTIMATED (Awaiting human review)</option>
            <option value="REQUIRES_REVIEW">REQUIRES REVIEW (Flagged)</option>
            <option value="RESEARCHER_VERIFIED">RESEARCHER VERIFIED</option>
            <option value="NOT_REVIEWED">NOT REVIEWED</option>
          </select>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-500 hover:text-rose-800 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Split Review Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Response Queue */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
            <span>Response Queue ({responses.length})</span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs divide-y divide-slate-100 max-h-[720px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-slate-400 text-xs">Loading responses...</div>
            ) : responses.length > 0 ? (
              responses.map((r) => {
                const isSelected = selectedResponse?.id === r.id;
                const displayAcc = r.verification_status === 'RESEARCHER_VERIFIED' && r.accuracy_score !== null && r.accuracy_score !== undefined
                  ? r.accuracy_score
                  : (r.accuracy_percentage ?? r.accuracy_score);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selectResponse(r)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-indigo-50/80 border-l-4 border-indigo-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-xs font-bold text-slate-700">
                        {r.student_name || r.participant_code} • {r.task_code}
                      </span>
                      <Badge status={r.verification_status} size="sm" />
                    </div>

                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {r.stimulus_content}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                      <span>{r.session_code}</span>
                      <span className="font-mono">
                        {displayAcc !== null && displayAcc !== undefined ? `${Math.round(displayAcc)}%` : '—'}
                        {r.estimated_words_per_minute ? ` • ${r.estimated_words_per_minute} WPM` : ''}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                No responses match active filters.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Detailed Review & Verification Card */}
        <div className="md:col-span-2 space-y-4">
          {selectedResponse ? (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {selectedResponse.task_code} - {selectedResponse.task_name}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      Item: {selectedResponse.item_code}
                    </span>
                    {selectedResponse.fluency_band && (
                      <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        {selectedResponse.fluency_band}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-2 leading-relaxed">
                    {selectedResponse.stimulus_content}
                  </h3>
                </div>

                <Badge status={selectedResponse.verification_status} />
              </div>

              {/* Audio Playback & Re-run Analysis Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-indigo-600" />
                    Raw Child Audio Recording
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400 font-normal">
                      {selectedResponse.recording_duration_ms
                        ? `${(selectedResponse.recording_duration_ms / 1000).toFixed(2)}s duration`
                        : 'Audio duration pending'}
                    </span>
                    {selectedResponse.recording_id && (
                      <button
                        type="button"
                        onClick={handleRerunAnalysis}
                        disabled={reanalyzing}
                        className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <RefreshCw className={`w-3 h-3 ${reanalyzing ? 'animate-spin' : ''}`} />
                        <span>{reanalyzing ? 'Re-analyzing...' : 'Re-run AI Analysis'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedResponse.recording_id ? (
                  <AudioPlayer src={ApiClient.getAudioUrl(selectedResponse.recording_id)} />
                ) : (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 text-center">
                    No audio file stored for this response.
                  </div>
                )}
              </div>

              {/* Side-by-side: Automatic Estimate vs Target */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      Automatic Estimate
                    </span>
                    {selectedResponse.ml_model_used && (
                      <span className="text-[10px] font-mono text-indigo-600 normal-case">
                        {selectedResponse.ml_model_used}
                      </span>
                    )}
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded-lg font-mono text-sm text-slate-800 min-h-[44px]">
                    {selectedResponse.automatic_estimate || 'Pending acoustic pipeline analysis'}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 pt-1">
                    <div>
                      <span>Accuracy: </span>
                      <strong className="text-slate-900 font-mono">
                        {selectedResponse.accuracy_percentage !== null && selectedResponse.accuracy_percentage !== undefined
                          ? `${Math.round(selectedResponse.accuracy_percentage)}%`
                          : selectedResponse.accuracy_score !== null && selectedResponse.accuracy_score !== undefined
                          ? `${Math.round(selectedResponse.accuracy_score)}%`
                          : 'N/A'}
                      </strong>
                    </div>
                    <div>
                      <span>Reading Rate: </span>
                      <strong className="text-slate-900 font-mono">
                        {selectedResponse.estimated_words_per_minute ? `${selectedResponse.estimated_words_per_minute} WPM` : 'N/A'}
                      </strong>
                    </div>
                    <div>
                      <span>Speech Time: </span>
                      <strong className="text-slate-900 font-mono">
                        {selectedResponse.speech_duration_ms ? `${selectedResponse.speech_duration_ms} ms` : 'N/A'}
                      </strong>
                    </div>
                    <div>
                      <span>Pauses / Hesitations: </span>
                      <strong className="text-slate-900 font-mono">
                        {selectedResponse.pause_count ?? 'N/A'} / {selectedResponse.hesitation_count ?? 0}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wide">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Target Reference & Acoustic Telemetry</span>
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded-lg font-mono text-sm text-emerald-900 font-semibold min-h-[44px] max-h-24 overflow-y-auto">
                    {selectedResponse.task_code === 'T06'
                      ? selectedResponse.stimulus_content
                      : (selectedResponse.expected_response || selectedResponse.stimulus_content)}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 pt-1">
                    <div>
                      <span>Latency: </span>
                      <strong className="font-mono text-slate-900">
                        {selectedResponse.response_latency_ms ? `${selectedResponse.response_latency_ms} ms` : 'N/A'}
                      </strong>
                    </div>
                    <div>
                      <span>SNR / RMS: </span>
                      <strong className="font-mono text-slate-900">
                        {parsedAcoustics?.signal_to_noise_ratio_db !== null && parsedAcoustics?.signal_to_noise_ratio_db !== undefined ? `${parsedAcoustics.signal_to_noise_ratio_db} dB` : '—'}
                        {parsedAcoustics?.mean_energy_db !== null && parsedAcoustics?.mean_energy_db !== undefined ? ` (${parsedAcoustics.mean_energy_db} dBFS)` : ''}
                      </strong>
                    </div>
                    <div>
                      <span>Median Pitch: </span>
                      <strong className="font-mono text-slate-900">
                        {parsedAcoustics?.pitch_mean_hz ? `${parsedAcoustics.pitch_mean_hz} Hz` : '—'}
                      </strong>
                    </div>
                    <div>
                      <span>Source: </span>
                      <strong className="font-mono text-slate-900">
                        {parsedAcoustics?.telemetry_source || 'unmeasured'}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Word-by-word Alignment Strip */}
              {parsedTokens.length > 0 && (
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                    <span className="flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-indigo-600" />
                      Optimal Word Alignment ({selectedResponse.correct_words_count ?? 0}/{selectedResponse.total_target_words ?? parsedTokens.length} correct)
                    </span>
                    <div className="flex items-center gap-2 text-[10px] font-normal normal-case">
                      <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">Correct</span>
                      <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded">Mispronounced / Substituted</span>
                      <span className="px-1.5 py-0.5 bg-rose-100 text-rose-800 rounded">Omitted</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {parsedTokens.map((tok, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-0.5 rounded font-mono text-xs border ${
                          tok.status === 'correct'
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            : tok.status === 'mispronounced' || tok.status === 'substituted'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : tok.status === 'omitted'
                            ? 'bg-rose-50 text-rose-800 border-rose-200 line-through'
                            : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                        title={tok.spoken_word ? `Spoken: "${tok.spoken_word}"` : tok.status}
                      >
                        {tok.target_word || tok.spoken_word}
                        {(tok.status === 'mispronounced' || tok.status === 'substituted') && tok.spoken_word ? ` (${tok.spoken_word})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Researcher Verification Form */}
              <form onSubmit={handleSaveReview} className="space-y-4 pt-2 border-t border-slate-100">
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg text-xs text-indigo-900">
                  <strong>PROVENANCE GUARANTEE:</strong> Saving updates <code>researcher_verified_value</code> and recomputes verified accuracy without altering the original <code>automatic_estimate</code> or raw recording.
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Researcher Verified Spoken Transcript / Value
                    </label>
                    <input
                      type="text"
                      required
                      value={verifiedValue}
                      onChange={(e) => setVerifiedValue(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-indigo-500"
                      placeholder="Enter verified spoken transcription"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Accuracy % (Optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={verifiedAccuracy}
                      onChange={(e) => setVerifiedAccuracy(e.target.value)}
                      placeholder="Auto-scored"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Verification Status
                    </label>
                    <select
                      value={verificationStatus}
                      onChange={(e) => setVerificationStatus(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="RESEARCHER_VERIFIED">RESEARCHER VERIFIED (Confirmed accurate)</option>
                      <option value="REQUIRES_REVIEW">REQUIRES REVIEW (Ambiguous/Flagged)</option>
                      <option value="AUTO_ESTIMATED">AUTO ESTIMATED (Keep provisional)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Examiner Field Notes
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
                      placeholder="e.g. Clear decoding; self-corrected consonant blend"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div>
                    {saveSuccess && (
                      <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        Verification saved & accuracy updated!
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Save & Verify Response'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-12 text-center text-slate-400 text-sm">
              Select a response item from the left queue to begin review.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
