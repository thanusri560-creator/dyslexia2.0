import { Router } from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import type { ResearchSession } from '../../types/index.ts';
import { AudioAnalyzerService } from '../analysis/audioAnalyzer.ts';

const uuidv4 = () => crypto.randomUUID();

export const sessionRouter = Router();

sessionRouter.use(requireAuth);

sessionRouter.get('/', (req: Request, res: Response): void => {
  const { study_id, participant_id, status } = req.query;
  let sql = `
    SELECT 
      ses.*,
      s.study_code,
      s.study_name,
      p.participant_code,
      p.student_name,
      p.grade,
      p.class_name,
      (SELECT COUNT(*) FROM responses r WHERE r.session_id = ses.id) as response_count,
      (SELECT COUNT(*) FROM recordings rec WHERE rec.session_id = ses.id) as recording_count
    FROM sessions ses
    JOIN studies s ON ses.study_id = s.id
    JOIN participants p ON ses.participant_id = p.id
    WHERE 1=1
  `;
  const params: any[] = [];

  if (study_id) {
    sql += ' AND ses.study_id = ?';
    params.push(study_id);
  }
  if (participant_id) {
    sql += ' AND ses.participant_id = ?';
    params.push(participant_id);
  }
  if (status) {
    sql += ' AND ses.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY ses.created_at DESC';

  const sessions = db.query(sql, params);
  res.json({ sessions });
});

sessionRouter.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const session = db.queryOne(`
    SELECT 
      ses.*,
      s.study_code,
      s.study_name,
      p.participant_code,
      p.student_name,
      p.age,
      p.grade,
      p.class_name,
      sp.name as stimulus_pack_name
    FROM sessions ses
    JOIN studies s ON ses.study_id = s.id
    JOIN participants p ON ses.participant_id = p.id
    JOIN stimulus_packs sp ON ses.stimulus_pack_id = sp.id
    WHERE ses.id = ?
  `, [id]);

  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
    return;
  }

  // Get all tasks & stimulus items for this session's stimulus pack
  const tasks = db.query(`SELECT * FROM tasks WHERE is_active = 1 ORDER BY order_index ASC`);

  const stimulusItems = db.query(`
    SELECT si.*, t.task_code, t.task_name, t.response_mode
    FROM stimulus_items si
    JOIN tasks t ON si.task_id = t.id
    WHERE si.stimulus_pack_id = ? AND si.is_active = 1
    ORDER BY t.order_index ASC, si.order_index ASC
  `, [session.stimulus_pack_id]);

  // Get existing responses for this session (latest recording & analysis per response)
  const responses = db.query(`
    SELECT 
      r.*,
      rec.id as recording_id,
      rec.duration_ms as recording_duration_ms,
      rec.storage_key as recording_storage_key,
      rec.recording_status,
      rec.analysis_status,
      a.estimated_words_per_minute,
      a.accuracy_percentage,
      a.fluency_band,
      a.pause_count
    FROM responses r
    LEFT JOIN recordings rec ON rec.id = (
      SELECT rec2.id FROM recordings rec2
      WHERE rec2.response_id = r.id
      ORDER BY rec2.created_at DESC, rec2.id DESC
      LIMIT 1
    )
    LEFT JOIN analyses a ON a.id = (
      SELECT a2.id FROM analyses a2
      WHERE a2.response_id = r.id
      ORDER BY a2.created_at DESC, a2.id DESC
      LIMIT 1
    )
    WHERE r.session_id = ?
  `, [id]);

  res.json({ session, tasks, stimulusItems, responses });
});

sessionRouter.post('/', (req: Request, res: Response): void => {
  const { study_id, participant_id, session_code, notes, confirm_authorization } = req.body;

  if (!study_id || !participant_id) {
    res.status(400).json({ error: 'INVALID_INPUT', message: 'Study ID and Participant ID are required' });
    return;
  }

  // Cross-study validation: Verify participant belongs to the study
  const participant = db.queryOne('SELECT * FROM participants WHERE id = ?', [participant_id]);
  if (!participant) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Participant not found' });
    return;
  }
  if (participant.study_id !== study_id) {
    res.status(400).json({ error: 'CROSS_STUDY_MISMATCH', message: 'Participant does not belong to the selected study' });
    return;
  }

  // Check authorization
  const auth = db.queryOne('SELECT id FROM authorizations WHERE participant_id = ? LIMIT 1', [participant_id]);
  const isAuthorized = confirm_authorization ? 1 : (auth ? 1 : 0);

  // Get study and lock its stimulus pack version
  const study = db.queryOne('SELECT * FROM studies WHERE id = ?', [study_id]);
  if (!study) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Study not found' });
    return;
  }

  const stimulusPack = db.queryOne('SELECT * FROM stimulus_packs WHERE id = ?', [study.stimulus_pack_id]);
  const packVersion = stimulusPack ? stimulusPack.version : '1.0.0';

  // Generate session code if not provided
  let code = session_code;
  if (!code) {
    const existingCount = db.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM sessions WHERE participant_id = ?', [participant_id]);
    const num = (existingCount?.cnt || 0) + 1;
    code = `SES-${participant.participant_code}-${String(num).padStart(2, '0')}`;
  }

  // Unique session code within study
  const existingCode = db.queryOne('SELECT id FROM sessions WHERE study_id = ? AND session_code = ?', [study_id, code]);
  if (existingCode) {
    res.status(409).json({ error: 'DUPLICATE_CODE', message: `Session code ${code} already exists in this study` });
    return;
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  db.transaction(() => {
    // If confirmation requested on session creation, record authorization
    if (confirm_authorization && !auth) {
      db.run(`
        INSERT INTO authorizations (id, study_id, participant_id, researcher_id, confirmed_at, protocol_reference, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        uuidv4(),
        study_id,
        participant_id,
        req.user?.id || 'res-admin-001',
        now,
        'IRB-SESSION-PROTOCOL-CONFIRMED',
        'Protocol authorization confirmed before session start.'
      ]);
    }

    db.run(`
      INSERT INTO sessions (
        id, study_id, participant_id, session_code, status, 
        stimulus_pack_id, stimulus_pack_version, application_version, 
        authorization_confirmed, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'NOT_STARTED', ?, ?, '1.0.0', ?, ?, ?, ?)
    `, [
      id,
      study_id,
      participant_id,
      code,
      study.stimulus_pack_id,
      packVersion,
      isAuthorized ? 1 : 0,
      notes || '',
      now,
      now
    ]);

    db.run(`
      INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, new_value_json, created_at)
      VALUES (?, 'SESSION', ?, 'CREATE_SESSION', ?, ?, ?)
    `, [uuidv4(), id, req.user?.username || 'researcher', JSON.stringify({ session_code: code, participant_id }), now]);
  });

  const created = db.queryOne('SELECT * FROM sessions WHERE id = ?', [id]);
  res.status(201).json({ session: created });
});

sessionRouter.put('/:id/status', (req: Request, res: Response): void => {
  const { id } = req.params;
  const { status, notes } = req.body;

  const session = db.queryOne<ResearchSession>('SELECT * FROM sessions WHERE id = ?', [id]);
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
    return;
  }

  // Validate state transitions
  const validTransitions: Record<string, string[]> = {
    NOT_STARTED: ['IN_PROGRESS', 'CANCELLED'],
    IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [], // Cannot silently change without explicit reopen
    CANCELLED: []
  };

  if (!validTransitions[session.status]?.includes(status)) {
    res.status(400).json({
      error: 'INVALID_TRANSITION',
      message: `Cannot transition session from ${session.status} to ${status}`
    });
    return;
  }

  const now = new Date().toISOString();
  let startedAt = session.started_at;
  let completedAt = session.completed_at;

  if (status === 'IN_PROGRESS' && !startedAt) {
    startedAt = now;
  }
  if (status === 'COMPLETED' || status === 'CANCELLED') {
    completedAt = now;
  }

  db.run(`
    UPDATE sessions
    SET status = ?, started_at = ?, completed_at = ?, notes = COALESCE(?, notes), updated_at = ?
    WHERE id = ?
  `, [status, startedAt, completedAt, notes || null, now, id]);

  db.run(`
    INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, old_value_json, new_value_json, created_at)
    VALUES (?, 'SESSION', ?, 'UPDATE_SESSION_STATUS', ?, ?, ?, ?)
  `, [uuidv4(), id, req.user?.username || 'researcher', JSON.stringify({ status: session.status }), JSON.stringify({ status }), now]);

  const updated = db.queryOne('SELECT * FROM sessions WHERE id = ?', [id]);
  res.json({ session: updated });
});

sessionRouter.post('/:id/reopen', (req: Request, res: Response): void => {
  const { id } = req.params;
  const { reason } = req.body;

  if (!reason || reason.trim().length < 5) {
    res.status(400).json({ error: 'REASON_REQUIRED', message: 'An explicit research justification reason is required to reopen a completed session' });
    return;
  }

  const session = db.queryOne<ResearchSession>('SELECT * FROM sessions WHERE id = ?', [id]);
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
    return;
  }

  const now = new Date().toISOString();
  db.run(`
    UPDATE sessions
    SET status = 'IN_PROGRESS', notes = notes || ' [Reopened on ' || ? || ': ' || ? || ']', updated_at = ?
    WHERE id = ?
  `, [now, reason.trim(), now, id]);

  db.run(`
    INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, old_value_json, new_value_json, created_at)
    VALUES (?, 'SESSION', ?, 'REOPEN_SESSION', ?, ?, ?, ?)
  `, [uuidv4(), id, req.user?.username || 'researcher', JSON.stringify({ status: session.status }), JSON.stringify({ status: 'IN_PROGRESS', reason }), now]);

  const updated = db.queryOne('SELECT * FROM sessions WHERE id = ?', [id]);
  res.json({ session: updated });
});

/**
 * Aggregated session-level literacy fluency metrics
 */
sessionRouter.get('/:id/fluency', (req: Request, res: Response): void => {
  const { id } = req.params;
  const session = db.queryOne('SELECT * FROM sessions WHERE id = ?', [id]);
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
    return;
  }

  const items = db.query(`
    SELECT 
      r.id as response_id,
      r.response_status,
      r.accuracy_score,
      r.response_latency_ms,
      r.verification_status,
      t.task_code,
      t.task_name,
      t.task_type,
      si.stimulus_content,
      si.expected_response,
      a.speech_duration_ms,
      a.pause_count,
      a.estimated_words_per_minute,
      a.accuracy_percentage,
      a.correct_words_count,
      a.total_target_words,
      a.hesitation_count,
      a.fluency_band,
      a.ml_model_used,
      a.detected_tokens_json,
      a.acoustic_features_json
    FROM responses r
    JOIN tasks t ON r.task_id = t.id
    JOIN stimulus_items si ON r.stimulus_item_id = si.id
    LEFT JOIN analyses a ON a.id = (
      SELECT a2.id FROM analyses a2
      WHERE a2.response_id = r.id
      ORDER BY a2.created_at DESC, a2.id DESC
      LIMIT 1
    )
    WHERE r.session_id = ?
    ORDER BY t.order_index ASC, si.order_index ASC
  `, [id]);

  let totalWpm = 0;
  let countWpm = 0;
  let totalAcc = 0;
  let countAcc = 0;
  let totalHesitations = 0;
  let totalPauses = 0;
  let totalSpeechMs = 0;
  let totalWordsCorrect = 0;
  let totalTargetWords = 0;

  const taskMap = new Map<string, {
    task_code: string;
    task_name: string;
    completed_count: number;
    accSum: number;
    accCount: number;
    wpmSum: number;
    wpmCount: number;
  }>();

  for (const item of items) {
    let entry = taskMap.get(item.task_code);
    if (!entry) {
      entry = {
        task_code: item.task_code,
        task_name: item.task_name,
        completed_count: 0,
        accSum: 0,
        accCount: 0,
        wpmSum: 0,
        wpmCount: 0
      };
      taskMap.set(item.task_code, entry);
    }
    entry.completed_count++;

    if (item.estimated_words_per_minute && item.estimated_words_per_minute > 0) {
      totalWpm += item.estimated_words_per_minute;
      countWpm++;
      entry.wpmSum += item.estimated_words_per_minute;
      entry.wpmCount++;
    }
    const acc = item.verification_status === 'RESEARCHER_VERIFIED' && item.accuracy_score !== null && item.accuracy_score !== undefined
      ? item.accuracy_score
      : (item.accuracy_percentage !== null && item.accuracy_percentage !== undefined
          ? item.accuracy_percentage
          : item.accuracy_score);
    if (acc !== null && acc !== undefined) {
      totalAcc += acc;
      countAcc++;
      entry.accSum += acc;
      entry.accCount++;
    }
    if (item.hesitation_count) totalHesitations += item.hesitation_count;
    if (item.pause_count) totalPauses += item.pause_count;
    if (item.speech_duration_ms) totalSpeechMs += item.speech_duration_ms;
    if (item.correct_words_count) totalWordsCorrect += item.correct_words_count;
    if (item.total_target_words) totalTargetWords += item.total_target_words;
  }

  const avgWpm = countWpm > 0 ? Math.round((totalWpm / countWpm) * 10) / 10 : 0;
  const avgAcc = countAcc > 0 ? Math.round(totalAcc / countAcc) : 0;

  const tasksSummary = Array.from(taskMap.values()).map((t) => ({
    task_code: t.task_code,
    task_name: t.task_name,
    completed_count: t.completed_count,
    avg_accuracy: t.accCount > 0 ? Math.round(t.accSum / t.accCount) : null,
    avg_wpm: t.wpmCount > 0 ? Math.round((t.wpmSum / t.wpmCount) * 10) / 10 : null
  }));

  res.json({
    session_id: id,
    summary: {
      total_responses: items.length,
      tasks_completed_count: tasksSummary.length,
      average_wpm: avgWpm,
      average_accuracy: avgAcc,
      total_words_correct: totalWordsCorrect,
      total_target_words: totalTargetWords,
      total_hesitations: totalHesitations,
      total_pauses: totalPauses,
      total_speech_duration_ms: totalSpeechMs,
      overall_fluency_band: AudioAnalyzerService.classifyFluencyBand(avgWpm, avgAcc)
    },
    tasks_summary: tasksSummary,
    items
  });
});
