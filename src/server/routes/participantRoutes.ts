import { Router } from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import type { Participant } from '../../types/index.ts';

const uuidv4 = () => crypto.randomUUID();

export const participantRouter = Router();

participantRouter.use(requireAuth);

participantRouter.get('/', (req: Request, res: Response): void => {
  const { study_id, search } = req.query;
  let sql = `
    SELECT 
      p.*,
      s.study_code,
      s.study_name,
      (SELECT COUNT(*) FROM sessions ses WHERE ses.participant_id = p.id) as session_count,
      (SELECT COUNT(*) FROM authorizations a WHERE a.participant_id = p.id) as authorization_count
    FROM participants p
    JOIN studies s ON p.study_id = s.id
    WHERE 1=1
  `;
  const params: any[] = [];

  if (study_id) {
    sql += ' AND p.study_id = ?';
    params.push(study_id);
  }

  if (search) {
    sql += ' AND (p.participant_code LIKE ? OR p.student_name LIKE ? OR p.grade LIKE ? OR p.class_name LIKE ?)';
    const term = `%${search}%`;
    params.push(term, term, term, term);
  }

  sql += ' ORDER BY p.student_name ASC, p.participant_code ASC';

  const participants = db.query(sql, params);
  res.json({ participants });
});

participantRouter.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const participant = db.queryOne(`
    SELECT 
      p.*,
      s.study_code,
      s.study_name
    FROM participants p
    JOIN studies s ON p.study_id = s.id
    WHERE p.id = ?
  `, [id]);

  if (!participant) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Participant not found' });
    return;
  }

  // Get sessions
  const sessions = db.query(`
    SELECT ses.*, 
      (SELECT COUNT(*) FROM responses r WHERE r.session_id = ses.id) as response_count,
      (SELECT COUNT(*) FROM recordings rec WHERE rec.session_id = ses.id) as recording_count
    FROM sessions ses
    WHERE ses.participant_id = ?
    ORDER BY ses.created_at DESC
  `, [id]);

  // Get authorizations
  const authorizations = db.query(`
    SELECT a.*, r.full_name as researcher_name
    FROM authorizations a
    LEFT JOIN researchers r ON a.researcher_id = r.id
    WHERE a.participant_id = ?
    ORDER BY a.confirmed_at DESC
  `, [id]);

  res.json({ participant, sessions, authorizations });
});

participantRouter.post('/', (req: Request, res: Response): void => {
  const { study_id, participant_code, student_name, name, age, grade, class_name, gender, confirm_authorization, protocol_reference } = req.body;

  const resolvedName = student_name || name || '';

  if (!study_id || (!participant_code && !resolvedName) || !age || !grade || !class_name) {
    res.status(400).json({ error: 'INVALID_INPUT', message: 'Study, student name or code, age, grade, and class are required' });
    return;
  }

  // Auto-generate unique code if not provided
  let code = participant_code ? participant_code.trim().toUpperCase() : '';
  if (!code) {
    let num = 1;
    do {
      code = `C${String(num).padStart(3, '0')}`;
      const exists = db.queryOne('SELECT id FROM participants WHERE study_id = ? AND participant_code = ?', [study_id, code]);
      if (!exists) break;
      num++;
    } while (num < 10000);
  }

  // Check unique participant code within study
  const existing = db.queryOne('SELECT id FROM participants WHERE study_id = ? AND participant_code = ?', [study_id, code]);
  if (existing) {
    res.status(409).json({ error: 'DUPLICATE_CODE', message: `Participant code ${code} already exists in this study` });
    return;
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  db.transaction(() => {
    db.run(`
      INSERT INTO participants (id, study_id, participant_code, student_name, age, grade, class_name, gender, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id,
      study_id,
      code,
      resolvedName.trim() || `Student ${code}`,
      parseInt(age, 10),
      grade.trim(),
      class_name.trim(),
      gender ? gender.trim().toUpperCase() : 'U',
      now,
      now
    ]);

    // Optional immediate authorization confirmation
    if (confirm_authorization) {
      db.run(`
        INSERT INTO authorizations (id, study_id, participant_id, researcher_id, confirmed_at, protocol_reference, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        uuidv4(),
        study_id,
        id,
        req.user?.id || 'res-admin-001',
        now,
        protocol_reference?.trim() || 'IRB-STANDARD-PROTOCOL-CONFIRMED',
        'Protocol authorization confirmed during participant registration.'
      ]);
    }

    db.run(`
      INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, new_value_json, created_at)
      VALUES (?, 'PARTICIPANT', ?, 'CREATE_PARTICIPANT', ?, ?, ?)
    `, [uuidv4(), id, req.user?.username || 'researcher', JSON.stringify({ participant_code: code, study_id }), now]);
  });

  const created = db.queryOne<Participant>('SELECT * FROM participants WHERE id = ?', [id]);
  res.status(201).json({ participant: created });
});

participantRouter.post('/:id/authorize', (req: Request, res: Response): void => {
  const { id } = req.params;
  const { protocol_reference, notes } = req.body;

  const participant = db.queryOne<Participant>('SELECT * FROM participants WHERE id = ?', [id]);
  if (!participant) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Participant not found' });
    return;
  }

  const authId = uuidv4();
  const now = new Date().toISOString();

  db.run(`
    INSERT INTO authorizations (id, study_id, participant_id, researcher_id, confirmed_at, protocol_reference, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [
    authId,
    participant.study_id,
    id,
    req.user?.id || 'res-admin-001',
    now,
    protocol_reference?.trim() || 'IRB-PARENTAL-CONSENT-VERIFIED',
    notes?.trim() || 'Researcher verified that institutional and parental research authorization is in place.'
  ]);

  res.json({ success: true, authorization_id: authId, confirmed_at: now });
});
