import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import { AuthService } from '../auth/authService.ts';
import { audioStorage } from '../storage/audioStorage.ts';
import { AudioAnalyzerService } from '../analysis/audioAnalyzer.ts';
import { TtsService } from '../services/ttsService.ts';
import type { AcousticTelemetry, Recording, TaskResponse, AudioAnalysis } from '../../types/index.ts';

const uuidv4 = () => crypto.randomUUID();
const pendingAudioSynthesis = new Map<string, Promise<string>>();

function createFallbackWavBuffer(durationMs: number): Buffer {
  const sampleRate = 24000;
  const clampedMs = Math.min(Math.max(durationMs || 1200, 600), 3000);
  const numSamples = Math.floor((sampleRate * clampedMs) / 1000);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  return buffer;
}

export const recordingRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024 // 50 MB max per recording
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('audio/') || file.mimetype === 'application/octet-stream' || file.mimetype === 'video/webm') {
      cb(null, true);
    } else {
      cb(new Error('Invalid audio file type. Only audio recordings are permitted.'));
    }
  }
});

/**
 * Custom auth middleware that also checks query string token for audio streaming
 */
function flexibleAuth(req: Request, res: Response, next: NextFunction): void {
  const token =
    (req.query.token as string) ||
    (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.substring(7) : null);
  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required to access research audio' });
    return;
  }
  const payload = AuthService.verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'Invalid or expired token' });
    return;
  }
  req.user = payload;
  next();
}

/**
 * Upload Audio Recording + Real Acoustic Telemetry -> Run Live Analysis
 */
recordingRouter.post('/upload', requireAuth, upload.single('audio'), async (req: Request, res: Response): Promise<void> => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'FILE_MISSING', message: 'No audio file received in upload' });
      return;
    }

    const {
      session_id,
      participant_id,
      task_id,
      stimulus_item_id,
      duration_ms,
      response_latency_ms,
      raw_response,
      accuracy_score,
      notes,
      acoustic_telemetry
    } = req.body;

    if (!session_id || !participant_id || !task_id || !stimulus_item_id) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'session_id, participant_id, task_id, and stimulus_item_id are required'
      });
      return;
    }

    const session = db.queryOne<{ id: string; study_id: string; participant_id: string }>(
      'SELECT id, study_id, participant_id FROM sessions WHERE id = ?',
      [session_id]
    );

    if (!session) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
      return;
    }

    if (session.participant_id !== participant_id) {
      res.status(400).json({ error: 'RELATIONSHIP_MISMATCH', message: 'Participant does not match session record' });
      return;
    }

    // Parse client Web Audio VAD telemetry if provided
    let parsedTelemetry: Partial<AcousticTelemetry> | null = null;
    if (acoustic_telemetry) {
      try {
        parsedTelemetry = typeof acoustic_telemetry === 'string'
          ? JSON.parse(acoustic_telemetry)
          : acoustic_telemetry;
      } catch {
        parsedTelemetry = null;
      }
    }

    const now = new Date().toISOString();
    const durationNum = Math.max(150, parseInt(duration_ms || '0', 10) || parsedTelemetry?.totalDurationMs || 0);
    const latencyNum = response_latency_ms !== undefined && response_latency_ms !== '' && response_latency_ms !== null
      ? parseInt(response_latency_ms, 10)
      : null;
    const accuracyNum =
      accuracy_score !== undefined && accuracy_score !== null && accuracy_score !== '' && !isNaN(parseFloat(accuracy_score))
        ? parseFloat(accuracy_score)
        : null;
    const cleanedRawResponse = typeof raw_response === 'string' && raw_response.trim() ? raw_response.trim() : null;
    const cleanedNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;

    // Check or create Response record
    const response = db.queryOne<TaskResponse>(
      'SELECT * FROM responses WHERE session_id = ? AND stimulus_item_id = ?',
      [session_id, stimulus_item_id]
    );

    let responseId: string;
    if (response) {
      responseId = response.id;
      db.run(`
        UPDATE responses
        SET response_status = 'RESPONDED',
            response_latency_ms = COALESCE(?, response_latency_ms),
            raw_response = COALESCE(?, raw_response),
            accuracy_score = COALESCE(?, accuracy_score),
            notes = COALESCE(?, notes),
            response_completed_at = ?,
            updated_at = ?
        WHERE id = ?
      `, [latencyNum, cleanedRawResponse, accuracyNum, cleanedNotes, now, now, responseId]);
    } else {
      responseId = uuidv4();
      db.run(`
        INSERT INTO responses (
          id, session_id, participant_id, task_id, stimulus_item_id,
          presented_at, response_started_at, response_completed_at,
          response_latency_ms, response_status, raw_response, accuracy_score,
          notes, verification_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'RESPONDED', ?, ?, ?, 'NOT_REVIEWED', ?, ?)
      `, [
        responseId,
        session_id,
        participant_id,
        task_id,
        stimulus_item_id,
        now,
        now,
        now,
        latencyNum,
        cleanedRawResponse,
        accuracyNum,
        cleanedNotes,
        now,
        now
      ]);
    }

    // Determine extension
    let ext = 'webm';
    if (file.mimetype.includes('wav')) ext = 'wav';
    else if (file.mimetype.includes('mp4') || file.mimetype.includes('m4a')) ext = 'm4a';
    else if (file.mimetype.includes('ogg')) ext = 'ogg';

    const recordingId = uuidv4();

    // Persist audio file to storage directory
    const saved = audioStorage.saveAudioFile(
      session.study_id,
      session.participant_id,
      session_id,
      recordingId,
      file.buffer,
      ext
    );

    // Insert recording record into database
    db.run(`
      INSERT INTO recordings (
        id, response_id, session_id, participant_id, task_id, stimulus_item_id,
        storage_key, original_filename, mime_type, file_extension,
        file_size_bytes, duration_ms, sample_rate, channel_count, checksum_sha256,
        recording_status, analysis_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'STORED', 'PROCESSING', ?)
    `, [
      recordingId,
      responseId,
      session_id,
      participant_id,
      task_id,
      stimulus_item_id,
      saved.storageKey,
      file.originalname || `${recordingId}.${ext}`,
      file.mimetype || 'audio/webm',
      ext,
      saved.fileSizeBytes,
      durationNum,
      parsedTelemetry?.sampleRate || 48000,
      saved.checksum,
      now
    ]);

    // Audit log
    db.run(`
      INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, new_value_json, created_at)
      VALUES (?, 'RECORDING', ?, 'UPLOAD_RECORDING', ?, ?, ?)
    `, [
      uuidv4(),
      recordingId,
      req.user?.username || 'researcher',
      JSON.stringify({ duration_ms: durationNum, size: saved.fileSizeBytes, has_vad_telemetry: Boolean(parsedTelemetry) }),
      now
    ]);

    // Fetch full stimulus & task metadata for accurate analysis
    const stimulusItem = db.queryOne<{ expected_response?: string; stimulus_content?: string; task_code?: string }>(`
      SELECT si.expected_response, si.stimulus_content, t.task_code
      FROM stimulus_items si
      JOIN tasks t ON si.task_id = t.id
      WHERE si.id = ?
    `, [stimulus_item_id]);

    // Run live analysis so the frontend receives accurate metrics immediately
    const analysis = await AudioAnalyzerService.analyzeRecording({
      recordingId,
      responseId,
      durationMs: durationNum,
      fileSizeBytes: saved.fileSizeBytes,
      expectedContent: stimulusItem?.expected_response,
      stimulusContent: stimulusItem?.stimulus_content,
      taskCode: stimulusItem?.task_code,
      rawResponse: cleanedRawResponse || undefined,
      acousticTelemetry: parsedTelemetry
    });

    const rec = db.queryOne<Recording>('SELECT * FROM recordings WHERE id = ?', [recordingId]);
    res.status(201).json({
      success: true,
      recording: rec,
      response_id: responseId,
      analysis
    });
  } catch (err: any) {
    console.error('Audio upload error:', err);
    res.status(500).json({ error: 'UPLOAD_FAILED', message: err?.message || 'Failed to process audio recording' });
  }
});

/**
 * Stream audio playback with Range headers.
 * If a seeded demo recording record exists in SQLite without a raw file on disk,
 * synthesizes and caches a playable WAV clip from its associated response/stimulus text.
 */
recordingRouter.get('/:id/audio', flexibleAuth, async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const recording = db.queryOne<Recording>('SELECT * FROM recordings WHERE id = ?', [id]);
  if (!recording) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Recording not found' });
    return;
  }

  // 1. Stream actual recorded file if present on disk
  const existingPath = audioStorage.getAbsolutePath(recording.storage_key);
  if (existingPath) {
    audioStorage.streamFile(existingPath, recording.mime_type, req, res);
    return;
  }

  // 2. Check cached synthesized clip for seeded recordings
  const cachedPath = audioStorage.getSeededCachePath(recording.id);
  if (cachedPath) {
    audioStorage.streamFile(cachedPath, 'audio/wav', req, res);
    return;
  }

  // 3. Synthesize and cache playable WAV for seeded recordings (deduplicated across Range requests)
  try {
    let synthPromise = pendingAudioSynthesis.get(recording.id);
    if (!synthPromise) {
      synthPromise = (async () => {
        const meta = db.queryOne<{
          automatic_estimate?: string;
          raw_response?: string;
          stimulus_content?: string;
          expected_response?: string;
        }>(`
          SELECT r.automatic_estimate, r.raw_response, si.stimulus_content, si.expected_response
          FROM responses r
          LEFT JOIN stimulus_items si ON r.stimulus_item_id = si.id
          WHERE r.id = ?
        `, [recording.response_id]);

        const rawText = (
          meta?.raw_response ||
          meta?.automatic_estimate ||
          meta?.expected_response ||
          meta?.stimulus_content ||
          'Sample reading recording'
        )
          .replace(/\/[^/]+\//g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 350);

        const wavBuffer =
          (await TtsService.synthesizeAudio({ text: rawText, accent: 'en-IN' })) ||
          createFallbackWavBuffer(recording.duration_ms);

        return audioStorage.saveSeededCache(recording.id, wavBuffer);
      })().finally(() => {
        pendingAudioSynthesis.delete(recording.id);
      });
      pendingAudioSynthesis.set(recording.id, synthPromise);
    }

    const filePath = await synthPromise;
    audioStorage.streamFile(filePath, 'audio/wav', req, res);
  } catch (err: any) {
    console.error('Audio synthesis fallback error:', err);
    const fallbackPath = audioStorage.saveSeededCache(
      recording.id,
      createFallbackWavBuffer(recording.duration_ms)
    );
    audioStorage.streamFile(fallbackPath, 'audio/wav', req, res);
  }
});

/**
 * Get latest detailed ML analysis and fluency metrics for a recording
 */
recordingRouter.get('/:id/analysis', flexibleAuth, (req: Request, res: Response): void => {
  const { id } = req.params;
  const analysis = db.queryOne<AudioAnalysis>(
    'SELECT * FROM analyses WHERE recording_id = ? ORDER BY created_at DESC LIMIT 1',
    [id]
  );
  if (!analysis) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'No analysis found for this recording' });
    return;
  }

  res.json({ analysis });
});

/**
 * Re-run or trigger ML fluency analysis on demand
 */
recordingRouter.post('/:id/analyze', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const recording = db.queryOne<Recording>('SELECT * FROM recordings WHERE id = ?', [id]);
  if (!recording) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Recording not found' });
    return;
  }

  const stimulusItem = db.queryOne<{ expected_response?: string; stimulus_content?: string; task_code?: string }>(`
    SELECT si.expected_response, si.stimulus_content, t.task_code
    FROM stimulus_items si
    JOIN tasks t ON si.task_id = t.id
    WHERE si.id = ?
  `, [recording.stimulus_item_id]);

  const responseRow = db.queryOne<{ raw_response?: string }>(
    'SELECT raw_response FROM responses WHERE id = ?',
    [recording.response_id]
  );

  // Preserve any previously measured Web Audio VAD telemetry if available
  let priorTelemetry: Partial<AcousticTelemetry> | null = null;
  const prevAnalysis = db.queryOne<{ acoustic_features_json?: string; speech_duration_ms?: number; pause_count?: number; pause_duration_ms?: number; hesitation_count?: number }>(
    'SELECT acoustic_features_json, speech_duration_ms, pause_count, pause_duration_ms, hesitation_count FROM analyses WHERE recording_id = ? ORDER BY created_at DESC LIMIT 1',
    [recording.id]
  );
  if (prevAnalysis?.acoustic_features_json) {
    try {
      const parsed = JSON.parse(prevAnalysis.acoustic_features_json);
      if (parsed.telemetry_source === 'web_audio_vad') {
        priorTelemetry = {
          totalDurationMs: recording.duration_ms,
          speechDurationMs: prevAnalysis.speech_duration_ms ?? undefined,
          pauseCount: prevAnalysis.pause_count ?? undefined,
          pauseDurationMs: prevAnalysis.pause_duration_ms ?? undefined,
          hesitationCount: prevAnalysis.hesitation_count ?? undefined,
          meanRmsDb: parsed.mean_energy_db ?? null,
          peakDb: parsed.peak_db ?? null,
          noiseFloorDb: parsed.noise_floor_db ?? null,
          snrDb: parsed.signal_to_noise_ratio_db ?? null,
          estimatedPitchHz: parsed.pitch_mean_hz ?? null,
          voicedFrameRatio: parsed.voiced_frame_ratio ?? undefined,
          onsetLatencyMs: parsed.onset_latency_ms ?? null
        };
      }
    } catch {}
  }

  const analysis = await AudioAnalyzerService.analyzeRecording({
    recordingId: recording.id,
    responseId: recording.response_id,
    durationMs: recording.duration_ms,
    fileSizeBytes: recording.file_size_bytes,
    expectedContent: stimulusItem?.expected_response,
    stimulusContent: stimulusItem?.stimulus_content,
    taskCode: stimulusItem?.task_code,
    rawResponse: responseRow?.raw_response,
    acousticTelemetry: priorTelemetry
  });

  res.json({ success: true, analysis });
});
