import { Router } from 'express';
import type { Request, Response } from 'express';
import { db } from '../db/database.ts';
import { requireAuth } from '../auth/middleware.ts';
import type { TaskDefinition } from '../../types/index.ts';

export const taskRouter = Router();

taskRouter.use(requireAuth);

taskRouter.get('/', (req: Request, res: Response): void => {
  const tasks = db.query<TaskDefinition>(`
    SELECT * FROM tasks 
    WHERE is_active = 1 
    ORDER BY order_index ASC
  `);
  res.json({ tasks });
});

taskRouter.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const task = db.queryOne<TaskDefinition>(`SELECT * FROM tasks WHERE id = ?`, [id]);
  if (!task) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Task not found' });
    return;
  }
  res.json({ task });
});
