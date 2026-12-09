import { Router } from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { db } from '../db/database.ts';

export const healthRouter = Router();

const startTime = Date.now();

healthRouter.get('/health', (req: Request, res: Response): void => {
  res.json({
    status: 'ok',
    uptime_seconds: Math.floor((Date.now() - startTime) / 1000),
    timestamp: new Date().toISOString(),
    application: 'English Dyslexia Research Data Collection Platform',
    version: '1.0.0'
  });
});

healthRouter.get('/ready', (req: Request, res: Response): void => {
  try {
    // 1. Verify SQLite DB responsiveness
    const dbCheck = db.queryOne<{ val: number }>('SELECT 1 as val');
    const isDbReady = dbCheck?.val === 1;

    // 2. Verify Audio Storage directory
    const audioDir = path.join(process.cwd(), 'data', 'audio');
    const isStorageReady = fs.existsSync(audioDir);

    if (isDbReady && isStorageReady) {
      res.json({
        status: 'ready',
        database: 'connected',
        storage: 'accessible',
        timestamp: new Date().toISOString()
      });
    } else {
      res.status(503).json({
        status: 'not_ready',
        database: isDbReady ? 'connected' : 'error',
        storage: isStorageReady ? 'accessible' : 'error'
      });
    }
  } catch (err: any) {
    res.status(503).json({
      status: 'error',
      message: 'Readiness probe failed'
    });
  }
});
