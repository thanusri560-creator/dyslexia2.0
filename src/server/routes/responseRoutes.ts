import { Router } from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import { AudioAnalyzerService } from '../analysis/audioAnalyzer.ts';
import type { TaskResponse } from '../../types/index.ts';

const uuidv4 = () => crypto.randomUUID();

export const responseRouter = Router();

responseRouter.use(requireAuth);

responseRouter.get('/', (req: Request, res: Response): void => {
  const { study_id, session_id, participant_id, task_id, verification_status } = req.query;

  let sql = `
    SELECT
      r.*,
      p.participant_code,
      p.student_name,
      ses.session_code,
      ses.study_id,
      t.task_code,
      t.task_name,
      si.item_code,
      si.stimulus_content,
      si.expected_response,
      rec.id as recording_id,
      rec.duration_ms as recording_duration_ms,
      rec.storage_key as recording_storage_key,
      rec.mime_type as recording_mime_type,
      rec.recording_status,
      rec.analysis_status,
      a.speech_duration_ms,
      a.pause_count,
      a.pause_duration_ms,
      a.estimated_words_per_minute,
      a.accuracy_percentage as fluency_accuracy,
      a.correct_words_count,
      a.total_target_words,
      a.hesitation_count,
      a.fluency_band,
      a.ml_model_used,
      a.detected_tokens_json,
      a.acoustic_features_json,
      a.analysis_version
    FROM responses r
    JOIN sessions ses ON r.session_id = ses.id
    JOIN participants p ON r.participant_id = p.id
    JOIN tasks t ON r.task_id = t.id
    JOIN stimulus_items si ON r.stimulus_item_id = si.id
    LEFT JOIN recordings rec ON rec.id = (
      SELECT rec2.id FROM recordings rec2
      WHERE rec2.response_id = r.id
      ORDER BY rec2.created_at DESC
      LIMIT 1
    )
    LEFT JOIN analyses a ON a.id = (
      SELECT a2.id FROM analyses a2
      WHERE a2.response_id = r.id
      ORDER BY a2.created_at DESC
      LIMIT 1
    )
    WHERE 1=1
  `;
  const params: any[] = [];

  if (study_id) {
    sql += ' AND ses.study_id = ?';
    params.push(study_id);
  }
  if (session_id) {
    sql += ' AND r.session_id = ?';
    params.push(session_id);
  }
  if (participant_id) {
    sql += ' AND r.participant_id = ?';
    params.push(participant_id);
  }
  if (task_id) {
    sql += ' AND r.task_id = ?';
    params.push(task_id);
  }
  if (verification_status) {
    sql += ' AND r.verification_status = ?';
    params.push(verification_status);
  }

  sql += ' ORDER BY ses.created_at DESC, t.order_index ASC, si.order_index ASC';

  const responses = db.query(sql, params);
  res.json({ responses });
});

responseRouter.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const response = db.queryOne(`
    SELECT
      r.*,
      p.participant_code,
      p.student_name,
      ses.session_code,
      s.study_code,
      s.study_name,
      t.task_code,
      t.task_name,
      si.item_code,
      si.stimulus_content,
      si.expected_response,
      rec.id as recording_id,
      rec.duration_ms as recording_duration_ms,
      rec.storage_key as recording_storage_key,
      rec.mime_type as recording_mime_type,
      rec.recording_status,
      rec.analysis_status,
      a.speech_duration_ms,
      a.pause_count,
      a.pause_duration_ms,
      a.estimated_words_per_minute,
      a.accuracy_percentage as fluency_accuracy,
      a.correct_words_count,
      a.total_target_words,
      a.hesitation_count,
      a.fluency_band,
      a.ml_model_used,
      a.detected_tokens_json,
      a.acoustic_features_json,
      a.analysis_version
    FROM responses r
    JOIN sessions ses ON r.session_id = ses.id
    JOIN studies s ON ses.study_id = s.id
    JOIN participants p ON r.participant_id = p.id
    JOIN tasks t ON r.task_id = t.id
    JOIN stimulus_items si ON r.stimulus_item_id = si.id
    LEFT JOIN recordings rec ON rec.id = (
      SELECT rec2.id FROM recordings rec2
      WHERE rec2.response_id = r.id
      ORDER BY rec2.created_at DESC
      LIMIT 1
    )
    LEFT JOIN analyses a ON a.id = (
      SELECT a2.id FROM analyses a2
      WHERE a2.response_id = r.id
      ORDER BY a2.created_at DESC
      LIMIT 1
    )
    WHERE r.id = ?
  `, [id]);

  if (!response) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Response not found' });
    return;
  }

  res.json({ response });
});

/**
 * Upsert response from Task Runner
 */
responseRouter.post('/', (req: Request, res: Response): void => {
  const {
    session_id,
    participant_id,
    task_id,
    stimulus_item_id,
    presented_at,
    response_started_at,
    response_completed_at,
    response_latency_ms,
    response_status,
    raw_response,
    notes
  } = req.body;

  if (!session_id || !participant_id || !task_id || !stimulus_item_id) {
    res.status(400).json({ error: 'INVALID_INPUT', message: 'Session, participant, task, and stimulus item IDs are required' });
    return;
  }

  const now = new Date().toISOString();

  const existing = db.queryOne<TaskResponse>(
    'SELECT * FROM responses WHERE session_id = ? AND stimulus_item_id = ?',
    [session_id, stimulus_item_id]
  );

  const responseId = existing ? existing.id : uuidv4();

  if (existing) {
    db.run(`
      UPDATE responses
      SET presented_at = COALESCE(?, presented_at),
          response_started_at = COALESCE(?, response_started_at),
          response_completed_at = COALESCE(?, response_completed_at),
          response_latency_ms = COALESCE(?, response_latency_ms),
          response_status = COALESCE(?, response_status),
          raw_response = COALESCE(?, raw_response),
          notes = COALESCE(?, notes),
          updated_at = ?
      WHERE id = ?
    `, [
      presented_at,
      response_started_at,
      response_completed_at,
      response_latency_ms,
      response_status || existing.response_status,
      raw_response,
      notes,
      now,
      existing.id
    ]);
  } else {
    db.run(`
      INSERT INTO responses (
        id, session_id, participant_id, task_id, stimulus_item_id,
        presented_at, response_started_at, response_completed_at,
        response_latency_ms, response_status, raw_response,
        verification_status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NOT_REVIEWED', ?, ?, ?)
    `, [
      responseId,
      session_id,
      participant_id,
      task_id,
      stimulus_item_id,
      presented_at || now,
      response_started_at,
      response_completed_at,
      response_latency_ms !== undefined ? response_latency_ms : null,
      response_status || 'RESPONDED',
      raw_response || null,
      notes || null,
      now,
      now
    ]);
  }

  const saved = db.queryOne('SELECT * FROM responses WHERE id = ?', [responseId]);
  res.status(existing ? 200 : 201).json({ response: saved });
});

/**
 * Researcher Review & Verification
 * Keeps automatic_estimate & raw_response intact while dynamically recomputing
 * accuracy_score from researcher_verified_value so downstream child biomarkers reflect verified truth.
 */
responseRouter.put('/:id/review', (req: Request, res: Response): void => {
  const { id } = req.params;
  const { researcher_verified_value, verification_status, notes, accuracy_score } = req.body;

  const existing = db.queryOne<TaskResponse>('SELECT * FROM responses WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Response not found' });
    return;
  }

  const allowedStatuses = ['RESEARCHER_VERIFIED', 'REQUIRES_REVIEW', 'NOT_REVIEWED', 'AUTO_ESTIMATED'];
  const newStatus = allowedStatuses.includes(verification_status) ? verification_status : 'RESEARCHER_VERIFIED';
  const verifiedText = researcher_verified_value !== undefined ? researcher_verified_value : existing.researcher_verified_value;
  const now = new Date().toISOString();

  // Compute updated accuracy from researcher's verified transcript (unless an explicit override was supplied)
  let updatedAccuracy = existing.accuracy_score ?? null;
  if (typeof accuracy_score === 'number' && !isNaN(accuracy_score)) {
    updatedAccuracy = Math.max(0, Math.min(100, Math.round(accuracy_score * 10) / 10));
  } else if (newStatus === 'RESEARCHER_VERIFIED' && typeof verifiedText === 'string' && verifiedText.trim()) {
    const meta = db.queryOne<{ expected_response?: string; stimulus_content?: string; task_code?: string }>(`
      SELECT si.expected_response, si.stimulus_content, t.task_code
      FROM stimulus_items si
      JOIN tasks t ON si.task_id = t.id
      WHERE si.id = ?
    `, [existing.stimulus_item_id]);
    if (meta) {
      const targetText = AudioAnalyzerService.resolveTargetText(
        meta.task_code,
        meta.expected_response,
        meta.stimulus_content
      );
      const evalRes = AudioAnalyzerService.evaluateVerifiedResponse(verifiedText, targetText, meta.task_code || '', 2000);
      updatedAccuracy = evalRes.accuracyPercentage;
    }
  }

  db.run(`
    UPDATE responses
    SET researcher_verified_value = ?,
        verification_status = ?,
        accuracy_score = COALESCE(?, accuracy_score),
        notes = ?,
        updated_at = ?
    WHERE id = ?
  `, [
    verifiedText,
    newStatus,
    updatedAccuracy,
    notes !== undefined ? notes : existing.notes,
    now,
    id
  ]);

  db.run(`
    INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, old_value_json, new_value_json, created_at)
    VALUES (?, 'RESPONSE_VERIFICATION', ?, 'VERIFY_RESPONSE', ?, ?, ?, ?)
  `, [
    uuidv4(),
    id,
    req.user?.username || 'researcher',
    JSON.stringify({ verified_value: existing.researcher_verified_value, status: existing.verification_status, accuracy_score: existing.accuracy_score }),
    JSON.stringify({ verified_value: verifiedText, status: newStatus, accuracy_score: updatedAccuracy }),
    now
  ]);

  const updated = db.queryOne('SELECT * FROM responses WHERE id = ?', [id]);
  res.json({ response: updated });
});
