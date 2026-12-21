import fs from 'fs';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { authRouter } from './routes/authRoutes.ts';
import { studyRouter } from './routes/studyRoutes.ts';
import { participantRouter } from './routes/participantRoutes.ts';
import { sessionRouter } from './routes/sessionRoutes.ts';
import { taskRouter } from './routes/taskRoutes.ts';
import { stimulusRouter } from './routes/stimulusRoutes.ts';
import { responseRouter } from './routes/responseRoutes.ts';
import { recordingRouter } from './routes/recordingRoutes.ts';
import { datasetRouter } from './routes/datasetRoutes.ts';
import { exportRouter } from './routes/exportRoutes.ts';
import { healthRouter } from './routes/healthRoutes.ts';

export function createExpressApp() {
  const app = express();

  // Basic security and parsing middlewares
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Disable x-powered-by
  app.disable('x-powered-by');

  if (process.env.NODE_ENV !== 'production') {
    app.use((req: Request, res: Response, next: NextFunction) => {
      res.on('finish', () => {
        if (req.originalUrl.startsWith('/api') || req.originalUrl === '/health') {
          const line = `${new Date().toISOString()} ${req.method} ${req.originalUrl} -> ${res.statusCode} (host=${req.headers['x-forwarded-host'] || req.headers.host})\n`;
          fs.appendFile('/tmp/express_requests.log', line, () => {});
        }
      });
      next();
    });
  }

  // Health and Readiness
  app.use('/', healthRouter);

  // Prevent browser 404 noise for /favicon.ico
  app.get('/favicon.ico', (_req: Request, res: Response) => {
    res.status(204).end();
  });

  // Mount API endpoints
  app.use('/api/auth', authRouter);
  app.use('/api/studies', studyRouter);
  app.use('/api/participants', participantRouter);
  app.use('/api/sessions', sessionRouter);
  app.use('/api/tasks', taskRouter);
  app.use('/api/stimulus', stimulusRouter);
  app.use('/api/responses', responseRouter);
  app.use('/api/recordings', recordingRouter);
  app.use('/api/dataset', datasetRouter);
  app.use('/api/export', exportRouter);

  // Return structured JSON 404 for unmatched API routes
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      error: 'API_NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} was not found.`
    });
  });

  // Global error handler
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    console.error('API Error:', err);
    if (res.headersSent) {
      return next(err);
    }
    const statusCode = err.status || err.statusCode || 500;
    res.status(statusCode).json({
      error: err.code || 'INTERNAL_ERROR',
      message: err.message || 'An unexpected error occurred during request processing'
    });
  });

  return app;
}
