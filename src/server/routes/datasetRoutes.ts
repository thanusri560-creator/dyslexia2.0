import { Router } from 'express';
import type { Request, Response } from 'express';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import type { DashboardMetrics, DataQualityReport } from '../../types/index.ts';

export const datasetRouter = Router();

datasetRouter.use(requireAuth);

/**
 * Filterable, sortable, paginated Dataset Viewer endpoint
 */
datasetRouter.get('/', (req: Request, res: Response): void => {
  const {
    study_id,
    participant_id,
    session_id,
    task_id,
    verification_status,
    recording_status,
    search,
    sort_by = 'created_at',
    sort_order = 'DESC',
    page = '1',
    limit = '50'
  } = req.query;

  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(200, Math.max(1, parseInt(limit as string, 10)));
  const offset = (pageNum - 1) * limitNum;

  let whereClauses: string[] = ['1=1'];
  let params: any[] = [];

  if (study_id) {
    whereClauses.push('s.id = ?');
    params.push(study_id);
  }
  if (participant_id) {
    whereClauses.push('p.id = ?');
    params.push(participant_id);
  }
  if (session_id) {
    whereClauses.push('ses.id = ?');
    params.push(session_id);
  }
  if (task_id) {
    whereClauses.push('t.id = ?');
    params.push(task_id);
  }
  if (verification_status) {
    whereClauses.push('r.verification_status = ?');
    params.push(verification_status);
  }
  if (recording_status) {
    whereClauses.push('rec.recording_status = ?');
    params.push(recording_status);
  }
  if (search) {
    whereClauses.push('(p.participant_code LIKE ? OR p.student_name LIKE ? OR si.stimulus_content LIKE ? OR si.item_code LIKE ? OR r.raw_response LIKE ? OR r.notes LIKE ?)');
    const term = `%${search}%`;
    params.push(term, term, term, term, term, term);
  }

  // Count total records (deduplicated to latest recording per response)
  const countSql = `
    SELECT COUNT(*) as total
    FROM responses r
    JOIN sessions ses ON r.session_id = ses.id
    JOIN studies s ON ses.study_id = s.id
    JOIN participants p ON r.participant_id = p.id
    JOIN tasks t ON r.task_id = t.id
    JOIN stimulus_items si ON r.stimulus_item_id = si.id
    LEFT JOIN recordings rec ON rec.id = (
      SELECT rec2.id FROM recordings rec2
      WHERE rec2.response_id = r.id
      ORDER BY rec2.created_at DESC, rec2.id DESC
      LIMIT 1
    )
    WHERE ${whereClauses.join(' AND ')}
  `;

  const totalRow = db.queryOne<{ total: number }>(countSql, params);
  const total = totalRow?.total || 0;

  // Sorting whitelist
  const allowedSorts: Record<string, string> = {
    created_at: 'r.created_at',
    student_name: 'p.student_name',
    participant_code: 'p.participant_code',
    session_code: 'ses.session_code',
    task_code: 't.task_code',
    item_code: 'si.order_index',
    verification_status: 'r.verification_status',
    latency: 'r.response_latency_ms',
    duration: 'rec.duration_ms'
  };
  const sortCol = allowedSorts[sort_by as string] || 'r.created_at';
  const sortDir = (sort_order as string).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const dataSql = `
    SELECT 
      r.id AS response_id,
      r.session_id,
      r.participant_id,
      r.task_id,
      r.stimulus_item_id,
      r.response_status,
      r.response_latency_ms,
      r.raw_response,
      r.automatic_estimate,
      r.accuracy_score,
      r.researcher_verified_value,
      r.verification_status,
      r.notes,
      r.presented_at,
      r.created_at,
      r.updated_at,
      s.id AS study_id,
      s.study_code,
      s.study_name,
      p.participant_code,
      p.student_name,
      p.age,
      p.grade,
      p.class_name,
      ses.session_code,
      ses.status AS session_status,
      t.task_code,
      t.task_name,
      t.response_mode,
      si.item_code,
      si.order_index AS item_order,
      si.stimulus_content,
      si.expected_response,
      si.category,
      rec.id AS recording_id,
      rec.duration_ms AS recording_duration_ms,
      rec.mime_type AS recording_mime_type,
      rec.recording_status,
      rec.analysis_status,
      rec.checksum_sha256,
      a.speech_duration_ms,
      a.pause_count,
      a.pause_duration_ms,
      a.estimated_words_per_minute,
      a.accuracy_percentage,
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
      ORDER BY rec2.created_at DESC, rec2.id DESC
      LIMIT 1
    )
    LEFT JOIN analyses a ON a.id = (
      SELECT a2.id FROM analyses a2
      WHERE a2.response_id = r.id
      ORDER BY a2.created_at DESC, a2.id DESC
      LIMIT 1
    )
    WHERE ${whereClauses.join(' AND ')}
    ORDER BY ${sortCol} ${sortDir}
    LIMIT ? OFFSET ?
  `;

  const rows = db.query(dataSql, [...params, limitNum, offset]);

  res.json({
    data: rows,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum)
    }
  });
});

/**
 * Professional Dashboard Metrics
 */
datasetRouter.get('/metrics', (req: Request, res: Response): void => {
  const activeStudies = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM studies WHERE status = 'ACTIVE'")?.cnt || 0;
  const totalParticipants = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM participants")?.cnt || 0;
  const totalSessions = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM sessions")?.cnt || 0;
  const completedSessions = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM sessions WHERE status = 'COMPLETED'")?.cnt || 0;
  const inProgressSessions = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM sessions WHERE status = 'IN_PROGRESS'")?.cnt || 0;
  const totalRecordings = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM recordings WHERE recording_status = 'STORED'")?.cnt || 0;
  const needingReview = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM responses WHERE verification_status IN ('AUTO_ESTIMATED', 'REQUIRES_REVIEW')")?.cnt || 0;
  const autoAnalyses = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM analyses WHERE status = 'COMPLETED'")?.cnt || 0;
  const activeTasksCount = db.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM tasks WHERE is_active = 1")?.cnt || 0;

  const activePackRow = db.queryOne<{
    id: string;
    pack_code: string;
    name: string;
    version: string;
    item_count: number;
  }>(`
    SELECT sp.id, sp.pack_code, sp.name, sp.version,
      (SELECT COUNT(*) FROM stimulus_items si WHERE si.stimulus_pack_id = sp.id AND si.is_active = 1) as item_count
    FROM stimulus_packs sp
    ORDER BY sp.created_at DESC
    LIMIT 1
  `);

  // Data quality issues count (responses marked RESPONDED without a stored recording)
  const missingAudio = db.queryOne<{ cnt: number }>(`
    SELECT COUNT(*) as cnt 
    FROM responses r 
    WHERE r.response_status = 'RESPONDED'
      AND NOT EXISTS (
        SELECT 1 FROM recordings rec
        WHERE rec.response_id = r.id AND rec.recording_status = 'STORED'
      )
  `)?.cnt || 0;

  const recentSessions = db.query(`
    SELECT ses.*, s.study_code, p.participant_code, p.student_name, p.grade,
      (SELECT COUNT(*) FROM responses r WHERE r.session_id = ses.id) as response_count
    FROM sessions ses
    JOIN studies s ON ses.study_id = s.id
    JOIN participants p ON ses.participant_id = p.id
    ORDER BY ses.created_at DESC
    LIMIT 6
  `);

  const metrics: DashboardMetrics = {
    active_studies_count: activeStudies,
    total_participants_count: totalParticipants,
    total_sessions_count: totalSessions,
    completed_sessions_count: completedSessions,
    in_progress_sessions_count: inProgressSessions,
    total_recordings_count: totalRecordings,
    recordings_needing_review_count: needingReview,
    automatic_analyses_count: autoAnalyses,
    data_quality_issues_count: missingAudio,
    active_tasks_count: activeTasksCount,
    active_stimulus_pack: activePackRow ? {
      pack_code: activePackRow.pack_code,
      name: activePackRow.name,
      version: activePackRow.version,
      item_count: activePackRow.item_count
    } : undefined,
    recent_sessions: recentSessions
  };

  res.json({ metrics });
});

/**
 * Data Quality Report Endpoint
 */
datasetRouter.get('/quality', (req: Request, res: Response): void => {
  const missingRecordings = db.queryOne<{ cnt: number }>(`
    SELECT COUNT(*) as cnt FROM responses r 
    WHERE r.response_status = 'RESPONDED'
      AND NOT EXISTS (
        SELECT 1 FROM recordings rec
        WHERE rec.response_id = r.id AND rec.recording_status = 'STORED'
      )
  `)?.cnt || 0;

  const failedUploads = db.queryOne<{ cnt: number }>(`
    SELECT COUNT(*) as cnt FROM recordings WHERE recording_status = 'FAILED'
  `)?.cnt || 0;

  const unreviewedEstimates = db.queryOne<{ cnt: number }>(`
    SELECT COUNT(*) as cnt FROM responses WHERE verification_status = 'AUTO_ESTIMATED'
  `)?.cnt || 0;

  const skippedResponses = db.queryOne<{ cnt: number }>(`
    SELECT COUNT(*) as cnt FROM responses WHERE response_status = 'SKIPPED'
  `)?.cnt || 0;

  const totalResponses = db.queryOne<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM responses`)?.cnt || 0;
  const totalRecordings = db.queryOne<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM recordings`)?.cnt || 0;

  const report: DataQualityReport = {
    missing_recordings: missingRecordings,
    failed_uploads: failedUploads,
    unreviewed_estimates: unreviewedEstimates,
    skipped_responses: skippedResponses,
    total_responses: totalResponses,
    total_recordings: totalRecordings
  };

  res.json({ report });
});

/**
 * Audit Log endpoint
 */
datasetRouter.get('/audit-logs', (req: Request, res: Response): void => {
  const limit = Math.min(100, parseInt((req.query.limit as string) || '50', 10));
  const logs = db.query(`
    SELECT * FROM audit_logs 
    ORDER BY created_at DESC 
    LIMIT ?
  `, [limit]);

  res.json({ logs });
});
