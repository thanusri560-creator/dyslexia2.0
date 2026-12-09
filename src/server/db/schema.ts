/**
 * SQLite Database Schema for English Dyslexia Research Platform
 */

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

-- Researchers / Operators
CREATE TABLE IF NOT EXISTS researchers (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'RESEARCHER', -- ADMIN, RESEARCHER, REVIEWER
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

-- Versioned Stimulus Packs
CREATE TABLE IF NOT EXISTS stimulus_packs (
  id TEXT PRIMARY KEY,
  pack_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en-US',
  description TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, ARCHIVED
  is_development INTEGER NOT NULL DEFAULT 1, -- 1 = Dev data; not clinically validated
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Research Studies
CREATE TABLE IF NOT EXISTS studies (
  id TEXT PRIMARY KEY,
  study_code TEXT UNIQUE NOT NULL,
  study_name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, ARCHIVED
  stimulus_pack_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (stimulus_pack_id) REFERENCES stimulus_packs(id)
);

-- Standard Research Tasks (T01 - T07)
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  task_code TEXT UNIQUE NOT NULL, -- T01, T02, etc.
  task_name TEXT NOT NULL,
  description TEXT,
  task_type TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  version TEXT NOT NULL DEFAULT '1.0.0',
  response_mode TEXT NOT NULL DEFAULT 'spoken',
  audio_required INTEGER NOT NULL DEFAULT 1,
  instructions TEXT NOT NULL
);

-- Stimulus Items within a Stimulus Pack
CREATE TABLE IF NOT EXISTS stimulus_items (
  id TEXT PRIMARY KEY,
  stimulus_pack_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  item_code TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  stimulus_content TEXT NOT NULL,
  instruction TEXT NOT NULL,
  expected_response TEXT,
  scoring_metadata TEXT,
  category TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (stimulus_pack_id) REFERENCES stimulus_packs(id),
  FOREIGN KEY (task_id) REFERENCES tasks(id),
  UNIQUE(stimulus_pack_id, item_code)
);

-- Participants (With Student Name and Coded ID)
CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL,
  participant_code TEXT NOT NULL, -- C001, C002, etc.
  student_name TEXT,              -- Student full or display name
  age INTEGER NOT NULL,
  grade TEXT NOT NULL,            -- 1st, 2nd, 3rd, etc.
  class_name TEXT NOT NULL,
  gender TEXT, -- F, M, O, U
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (study_id) REFERENCES studies(id),
  UNIQUE(study_id, participant_code)
);

-- Institutional / Parental Consent & Ethics Authorizations
CREATE TABLE IF NOT EXISTS authorizations (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  researcher_id TEXT NOT NULL,
  confirmed_at TEXT NOT NULL,
  protocol_reference TEXT NOT NULL,
  notes TEXT,
  FOREIGN KEY (study_id) REFERENCES studies(id),
  FOREIGN KEY (participant_id) REFERENCES participants(id),
  FOREIGN KEY (researcher_id) REFERENCES researchers(id)
);

-- Research Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  study_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  session_code TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  status TEXT NOT NULL DEFAULT 'NOT_STARTED', -- NOT_STARTED, IN_PROGRESS, COMPLETED, CANCELLED
  stimulus_pack_id TEXT NOT NULL,
  stimulus_pack_version TEXT NOT NULL,
  application_version TEXT NOT NULL,
  authorization_confirmed INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (study_id) REFERENCES studies(id),
  FOREIGN KEY (participant_id) REFERENCES participants(id),
  FOREIGN KEY (stimulus_pack_id) REFERENCES stimulus_packs(id),
  UNIQUE(study_id, session_code)
);

-- Task Responses
CREATE TABLE IF NOT EXISTS responses (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  stimulus_item_id TEXT NOT NULL,
  presented_at TEXT,
  response_started_at TEXT,
  response_completed_at TEXT,
  response_latency_ms INTEGER,
  response_status TEXT NOT NULL DEFAULT 'NOT_STARTED', -- NOT_STARTED, PRESENTED, RESPONDED, SKIPPED, CANCELLED
  raw_response TEXT,
  automatic_estimate TEXT,
  accuracy_score REAL,
  researcher_verified_value TEXT,
  verification_status TEXT NOT NULL DEFAULT 'NOT_REVIEWED', -- NOT_REVIEWED, AUTO_ESTIMATED, RESEARCHER_VERIFIED, REQUIRES_REVIEW
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id),
  FOREIGN KEY (participant_id) REFERENCES participants(id),
  FOREIGN KEY (task_id) REFERENCES tasks(id),
  FOREIGN KEY (stimulus_item_id) REFERENCES stimulus_items(id),
  UNIQUE(session_id, stimulus_item_id)
);

-- Recordings
CREATE TABLE IF NOT EXISTS recordings (
  id TEXT PRIMARY KEY,
  response_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  stimulus_item_id TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_extension TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  sample_rate INTEGER,
  channel_count INTEGER,
  checksum_sha256 TEXT,
  recording_status TEXT NOT NULL DEFAULT 'STORED', -- PENDING_UPLOAD, UPLOADING, STORED, FAILED, CANCELLED
  analysis_status TEXT NOT NULL DEFAULT 'NOT_ANALYZED', -- NOT_ANALYZED, QUEUED, PROCESSING, COMPLETED, FAILED, REQUIRES_REVIEW
  created_at TEXT NOT NULL,
  FOREIGN KEY (response_id) REFERENCES responses(id),
  FOREIGN KEY (session_id) REFERENCES sessions(id),
  FOREIGN KEY (participant_id) REFERENCES participants(id),
  FOREIGN KEY (task_id) REFERENCES tasks(id),
  FOREIGN KEY (stimulus_item_id) REFERENCES stimulus_items(id)
);

-- Future Audio Analyses (Speech Features, Transcriptions, Duration, ML Fluency)
CREATE TABLE IF NOT EXISTS analyses (
  id TEXT PRIMARY KEY,
  recording_id TEXT NOT NULL,
  response_id TEXT NOT NULL,
  analysis_version TEXT NOT NULL,
  speech_duration_ms INTEGER,
  pause_count INTEGER,
  pause_duration_ms INTEGER,
  estimated_words_per_minute REAL,
  accuracy_percentage REAL,
  correct_words_count INTEGER,
  total_target_words INTEGER,
  hesitation_count INTEGER,
  fluency_band TEXT,
  ml_model_used TEXT,
  detected_tokens_json TEXT,
  acoustic_features_json TEXT,
  status TEXT NOT NULL DEFAULT 'COMPLETED',
  error_message TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (recording_id) REFERENCES recordings(id),
  FOREIGN KEY (response_id) REFERENCES responses(id)
);

-- Audit Logs for Provenance & Quality Tracking
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  old_value_json TEXT,
  new_value_json TEXT,
  created_at TEXT NOT NULL
);

-- Indexes for Fast Querying
CREATE INDEX IF NOT EXISTS idx_participants_study ON participants(study_id);
CREATE INDEX IF NOT EXISTS idx_sessions_study ON sessions(study_id);
CREATE INDEX IF NOT EXISTS idx_sessions_participant ON sessions(participant_id);
CREATE INDEX IF NOT EXISTS idx_responses_session ON responses(session_id);
CREATE INDEX IF NOT EXISTS idx_responses_participant ON responses(participant_id);
CREATE INDEX IF NOT EXISTS idx_responses_status ON responses(verification_status);
CREATE INDEX IF NOT EXISTS idx_recordings_response ON recordings(response_id);
CREATE INDEX IF NOT EXISTS idx_stimulus_pack_task ON stimulus_items(stimulus_pack_id, task_id);
`;
