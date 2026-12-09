/**
 * English Dyslexia Research Data Collection Platform
 * Shared Type Definitions
 *
 * IMPORTANT: This system is for RESEARCH DATA COLLECTION ONLY.
 * It does NOT provide medical diagnosis, dyslexia classification, or clinical risk scores.
 */

export type StudyStatus = 'ACTIVE' | 'ARCHIVED';

export type SessionStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type ResponseStatus = 'NOT_STARTED' | 'PRESENTED' | 'RESPONDED' | 'SKIPPED' | 'CANCELLED';

export type VerificationStatus = 'NOT_REVIEWED' | 'AUTO_ESTIMATED' | 'RESEARCHER_VERIFIED' | 'REQUIRES_REVIEW';

export type RecordingStatus = 'PENDING_UPLOAD' | 'UPLOADING' | 'STORED' | 'FAILED' | 'CANCELLED';

export type AnalysisStatus = 'NOT_ANALYZED' | 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'REQUIRES_REVIEW';

export type ResearcherRole = 'ADMIN' | 'RESEARCHER' | 'REVIEWER';

export interface AcousticTelemetry {
  totalDurationMs: number;
  speechDurationMs: number;
  pauseCount: number;
  pauseDurationMs: number;
  averagePauseDurationSeconds: number;
  hesitationCount: number;
  onsetLatencyMs: number | null;
  meanRmsDb: number | null;
  peakDb: number | null;
  noiseFloorDb: number | null;
  snrDb: number | null;
  estimatedPitchHz: number | null;
  voicedFrameRatio: number;
  sampleRate?: number;
}

export interface Researcher {
  id: string;
  username: string;
  full_name: string;
  role: ResearcherRole;
  created_at: string;
  last_login_at?: string;
}

export interface Study {
  id: string;
  study_code: string;
  study_name: string;
  description: string;
  status: StudyStatus;
  stimulus_pack_id: string;
  created_at: string;
  updated_at: string;
  participant_count?: number;
  session_count?: number;
}

export interface Participant {
  id: string;
  study_id: string;
  participant_code: string; // e.g. C001
  student_name?: string;    // Student name
  age: number;
  grade: string;
  class_name: string;
  gender?: string; // Optional: 'F' | 'M' | 'O' | 'U'
  created_at: string;
  updated_at: string;
  session_count?: number;
  study_code?: string;
  study_name?: string;
  authorization_count?: number;
}

export interface ProtocolAuthorization {
  id: string;
  study_id: string;
  participant_id: string;
  researcher_id: string;
  confirmed_at: string;
  protocol_reference: string;
  notes?: string;
}

export interface ResearchSession {
  id: string;
  study_id: string;
  participant_id: string;
  session_code: string;
  started_at?: string;
  completed_at?: string;
  status: SessionStatus;
  stimulus_pack_id: string;
  stimulus_pack_version: string;
  application_version: string;
  authorization_confirmed: number; // 1 = confirmed, 0 = not confirmed
  notes?: string;
  created_at: string;
  updated_at: string;
  // Joins
  participant_code?: string;
  student_name?: string;
  grade?: string;
  class_name?: string;
  study_code?: string;
  study_name?: string;
  response_count?: number;
  recording_count?: number;
}

export interface TaskDefinition {
  id: string;
  task_code: string; // T01, T02, etc.
  task_name: string;
  description: string;
  task_type: string;
  order_index: number;
  is_active: number;
  version: string;
  response_mode: 'spoken' | 'spoken_continuous' | 'prompt_response';
  audio_required: number;
  instructions: string;
}

export interface StimulusPack {
  id: string;
  pack_code: string;
  name: string;
  version: string;
  language: string;
  description: string;
  status: StudyStatus;
  is_development: number; // 1 = development data, not clinically validated
  created_at: string;
  updated_at: string;
  item_count?: number;
}

export interface StimulusItem {
  id: string;
  stimulus_pack_id: string;
  task_id: string;
  item_code: string;
  order_index: number;
  stimulus_content: string;
  instruction: string;
  expected_response?: string;
  scoring_metadata?: string; // JSON string with phonemes, target length, etc.
  category?: string;
  is_active: number;
  task_code?: string;
  task_name?: string;
}

export interface TaskResponse {
  id: string;
  session_id: string;
  participant_id: string;
  task_id: string;
  stimulus_item_id: string;
  presented_at?: string;
  response_started_at?: string;
  response_completed_at?: string;
  response_latency_ms?: number | null; // Milliseconds from presentation to child's response
  response_status: ResponseStatus;
  raw_response?: string;
  automatic_estimate?: string; // Extracted features or automatic transcription
  accuracy_score?: number;
  researcher_verified_value?: string; // Verified by human researcher
  verification_status: VerificationStatus;
  notes?: string;
  created_at: string;
  updated_at: string;
  // Joins
  student_name?: string;
  recording?: Recording;
  recording_id?: string;
  recording_duration_ms?: number;
  recording_storage_key?: string;
  recording_mime_type?: string;
  recording_status?: RecordingStatus;
  analysis_status?: AnalysisStatus;
  stimulus_content?: string;
  expected_response?: string;
  task_code?: string;
  task_name?: string;
  item_code?: string;
  participant_code?: string;
  session_code?: string;
  study_code?: string;
  speech_duration_ms?: number;
  pause_count?: number;
  pause_duration_ms?: number;
  estimated_words_per_minute?: number;
  estimated_wpm?: number;
  accuracy_percentage?: number;
  fluency_accuracy?: number;
  correct_words_count?: number;
  total_target_words?: number;
  hesitation_count?: number;
  fluency_band?: string;
  ml_model_used?: string;
  detected_tokens_json?: string;
  acoustic_features_json?: string;
  analysis_version?: string;
  analysis?: AudioAnalysis;
}

export interface Recording {
  id: string;
  response_id: string;
  session_id: string;
  participant_id: string;
  task_id: string;
  stimulus_item_id: string;
  storage_key: string;
  original_filename: string;
  mime_type: string;
  file_extension: string;
  file_size_bytes: number;
  duration_ms: number; // Total length of recording file
  sample_rate?: number;
  channel_count?: number;
  checksum_sha256?: string;
  recording_status: RecordingStatus;
  analysis_status: AnalysisStatus;
  created_at: string;
}

export interface WordAlignment {
  target_word: string;
  spoken_word?: string;
  status: 'correct' | 'substituted' | 'omitted' | 'mispronounced';
  confidence?: number;
}

export interface StoredAcousticFeatures {
  mean_energy_db?: number | null;
  peak_db?: number | null;
  noise_floor_db?: number | null;
  signal_to_noise_ratio_db?: number | null;
  pitch_mean_hz?: number | null;
  voiced_frame_ratio?: number | null;
  onset_latency_ms?: number | null;
  telemetry_source?: string;
  task_code?: string;
  transcription?: string;
  fluency_band?: string;
  target_word_count?: number;
  correct_word_count?: number;
  word_substitution_count?: number;
  word_omission_count?: number;
  phoneme_substitution_count?: number;
  repetition_count?: number;
  self_correction_count?: number;
  average_pause_duration_seconds?: number;
  speech_duration_seconds?: number;
  reading_time_seconds?: number;
  speaking_rate_notes?: string;
  articulation_notes?: string;
  prosody_notes?: string;
}

export interface AudioAnalysis {
  id: string;
  recording_id: string;
  response_id: string;
  analysis_version: string;
  transcription?: string;
  speech_duration_ms?: number;
  pause_count?: number;
  pause_duration_ms?: number;
  estimated_words_per_minute?: number;
  accuracy_percentage?: number;
  correct_words_count?: number;
  total_target_words?: number;
  hesitation_count?: number;
  fluency_band?: 'Emergent' | 'Developing' | 'Proficient' | 'Advanced';
  ml_model_used?: string;
  detected_tokens_json?: string;
  acoustic_features_json?: string;
  status: AnalysisStatus;
  error_message?: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  changed_by: string;
  old_value_json?: string;
  new_value_json?: string;
  created_at: string;
}

export interface DashboardMetrics {
  active_studies_count: number;
  total_participants_count: number;
  total_sessions_count: number;
  completed_sessions_count: number;
  in_progress_sessions_count: number;
  total_recordings_count: number;
  recordings_needing_review_count: number;
  automatic_analyses_count: number;
  data_quality_issues_count: number;
  active_tasks_count?: number;
  active_stimulus_pack?: {
    pack_code: string;
    name: string;
    version: string;
    item_count: number;
  };
  recent_sessions: ResearchSession[];
}

export interface DataQualityReport {
  missing_recordings: number;
  failed_uploads: number;
  unreviewed_estimates: number;
  skipped_responses: number;
  total_responses: number;
  total_recordings: number;
}

export interface ChildDyslexiaVoiceFeatures {
  Child_ID: string;
  Age: number;
  Grade: string;
  Word_Accuracy: number | null;
  Word_Reading_Time: number | null;
  Word_Substitution_Count: number | null;
  Word_Omission_Count: number | null;
  Pseudoword_Accuracy: number | null;
  Pseudoword_Reading_Time: number | null;
  Phoneme_Substitution_Count: number | null;
  Sentence_Accuracy: number | null;
  Sentence_Reading_Time: number | null;
  Sentence_Pause_Count: number | null;
  Passage_Accuracy: number | null;
  Passage_WPM: number | null;
  Passage_Pause_Count: number | null;
  Average_Pause_Duration: number | null;
  Passage_Repetition_Count: number | null;
  Passage_Self_Correction_Count: number | null;
  Phonological_Awareness_Score: number | null;
  Letter_Naming_Accuracy: number | null;
  Letter_Sound_Accuracy: number | null;
  Dyslexia_Assessment_Score: number | null;
  Dyslexia_Label: 'High Risk' | 'Moderate Risk' | 'Low Risk' | 'Insufficient Data';
  // Dynamic metadata for display
  student_name?: string;
  class_name?: string;
  gender?: string;
  tasks_completed?: number;
  total_tasks?: number;
  total_trials_analyzed?: number;
  grade_wpm_benchmark?: number;
}

export interface ExportManifest {
  export_id: string;
  generated_at: string;
  application_name: string;
  application_version: string;
  database_version: string;
  stimulus_version: string;
  researcher_username: string;
  study_filter?: string;
  participant_filter?: string;
  total_records: number;
  disclaimer: string;
}

export interface NavigationContext {
  launchSessionId?: string;
  initialTaskCode?: string;
  sessionId?: string;
  studyId?: string;
  participantId?: string;
  openCreateModal?: boolean;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DatasetRow {
  response_id: string;
  session_id: string;
  participant_id: string;
  task_id: string;
  stimulus_item_id: string;
  response_status: ResponseStatus;
  response_latency_ms: number | null;
  raw_response?: string | null;
  automatic_estimate?: string | null;
  accuracy_score?: number | null;
  researcher_verified_value?: string | null;
  verification_status: VerificationStatus;
  notes?: string | null;
  presented_at?: string | null;
  created_at: string;
  updated_at: string;
  study_id: string;
  study_code: string;
  study_name: string;
  participant_code: string;
  student_name?: string | null;
  age?: number | null;
  grade?: string | null;
  class_name?: string | null;
  session_code: string;
  session_status: SessionStatus;
  task_code: string;
  task_name: string;
  response_mode: string;
  item_code: string;
  item_order: number;
  stimulus_content: string;
  expected_response?: string | null;
  category?: string | null;
  recording_id?: string | null;
  recording_duration_ms?: number | null;
  recording_mime_type?: string | null;
  recording_status?: RecordingStatus | null;
  analysis_status?: AnalysisStatus | null;
  checksum_sha256?: string | null;
  speech_duration_ms?: number | null;
  pause_count?: number | null;
  pause_duration_ms?: number | null;
  estimated_words_per_minute?: number | null;
  accuracy_percentage?: number | null;
  correct_words_count?: number | null;
  total_target_words?: number | null;
  hesitation_count?: number | null;
  fluency_band?: string | null;
  ml_model_used?: string | null;
  detected_tokens_json?: string | null;
  acoustic_features_json?: string | null;
  analysis_version?: string | null;
}
