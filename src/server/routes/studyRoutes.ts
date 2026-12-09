import { Router } from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import type { Study } from '../../types/index.ts';

const uuidv4 = () => crypto.randomUUID();

export const studyRouter = Router();

studyRouter.use(requireAuth);

studyRouter.get('/', (req: Request, res: Response): void => {
  const status = req.query.status as string;
  let sql = `
    SELECT 
      s.*,
      (SELECT COUNT(*) FROM participants p WHERE p.study_id = s.id) as participant_count,
      (SELECT COUNT(*) FROM sessions ses WHERE ses.study_id = s.id) as session_count
    FROM studies s
  `;
  const params: any[] = [];
  if (status) {
    sql += ' WHERE s.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY s.created_at DESC';

  const studies = db.query<Study>(sql, params);
  res.json({ studies });
});

studyRouter.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const study = db.queryOne<Study>(`
    SELECT 
      s.*,
      (SELECT COUNT(*) FROM participants p WHERE p.study_id = s.id) as participant_count,
      (SELECT COUNT(*) FROM sessions ses WHERE ses.study_id = s.id) as session_count
    FROM studies s
    WHERE s.id = ?
  `, [id]);

  if (!study) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Study not found' });
    return;
  }

  res.json({ study });
});

studyRouter.post('/', (req: Request, res: Response): void => {
  const { study_code, study_name, description, stimulus_pack_id } = req.body;
  if (!study_code || !study_name) {
    res.status(400).json({ error: 'INVALID_INPUT', message: 'Study code and name are required' });
    return;
  }

  // Check unique code
  const existing = db.queryOne('SELECT id FROM studies WHERE study_code = ?', [study_code.trim().toUpperCase()]);
  if (existing) {
    res.status(409).json({ error: 'DUPLICATE_RECORD', message: 'A study with this code already exists' });
    return;
  }

  // Check stimulus pack exists or default to first active pack
  let packId = stimulus_pack_id;
  if (!packId) {
    const defaultPack = db.queryOne<{ id: string }>('SELECT id FROM stimulus_packs WHERE status = "ACTIVE" LIMIT 1');
    packId = defaultPack?.id || 'pack-dev-v1';
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  db.run(`
    INSERT INTO studies (id, study_code, study_name, description, status, stimulus_pack_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?)
  `, [id, study_code.trim().toUpperCase(), study_name.trim(), description?.trim() || '', packId, now, now]);

  // Audit log
  db.run(`
    INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, new_value_json, created_at)
    VALUES (?, 'STUDY', ?, 'CREATE_STUDY', ?, ?, ?)
  `, [uuidv4(), id, req.user?.username || 'researcher', JSON.stringify({ study_code, study_name }), now]);

  const created = db.queryOne<Study>('SELECT * FROM studies WHERE id = ?', [id]);
  res.status(201).json({ study: created });
});

studyRouter.put('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const { study_name, description, status } = req.body;

  const existing = db.queryOne<Study>('SELECT * FROM studies WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Study not found' });
    return;
  }

  const newStatus = status === 'ARCHIVED' ? 'ARCHIVED' : (status === 'ACTIVE' ? 'ACTIVE' : existing.status);
  const newName = study_name ? study_name.trim() : existing.study_name;
  const newDesc = description !== undefined ? description.trim() : existing.description;
  const now = new Date().toISOString();

  db.run(`
    UPDATE studies
    SET study_name = ?, description = ?, status = ?, updated_at = ?
    WHERE id = ?
  `, [newName, newDesc, newStatus, now, id]);

  // Audit log
  db.run(`
    INSERT INTO audit_logs (id, entity_type, entity_id, action, changed_by, old_value_json, new_value_json, created_at)
    VALUES (?, 'STUDY', ?, 'UPDATE_STUDY', ?, ?, ?, ?)
  `, [uuidv4(), id, req.user?.username || 'researcher', JSON.stringify(existing), JSON.stringify({ study_name: newName, status: newStatus }), now]);

  const updated = db.queryOne<Study>('SELECT * FROM studies WHERE id = ?', [id]);
  res.json({ study: updated });
});
