import { Router } from 'express';
import type { Request, Response } from 'express';
import { requireAuth } from '../auth/middleware.ts';
import { CsvExporter } from '../export/csvExporter.ts';
import type { ExportFilterParams } from '../export/csvExporter.ts';
import { XlsxExporter } from '../export/xlsxExporter.ts';
import { ChildFeatureExtractorService } from '../analysis/childFeatureExtractor.ts';

export const exportRouter = Router();

exportRouter.use(requireAuth);

/**
 * Download CSV of extracted child dyslexia voice features for all children
 */
exportRouter.get('/child-features-csv', (req: Request, res: Response): void => {
  const filters = {
    study_id: req.query.study_id as string,
    grade: req.query.grade as string,
    participant_id: req.query.participant_id as string,
    session_id: req.query.session_id as string
  };

  const csvData = ChildFeatureExtractorService.generateChildFeaturesCsv(filters);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `child_dyslexia_voice_features_${timestamp}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csvData);
});

/**
 * Get JSON array of extracted child dyslexia voice features
 */
exportRouter.get('/child-features', (req: Request, res: Response): void => {
  const filters = {
    study_id: req.query.study_id as string,
    grade: req.query.grade as string,
    participant_id: req.query.participant_id as string,
    session_id: req.query.session_id as string
  };

  const features = ChildFeatureExtractorService.extractAllChildFeatures(filters);
  res.json({
    success: true,
    count: features.length,
    features
  });
});

exportRouter.get('/csv', (req: Request, res: Response): void => {
  const filters: ExportFilterParams = {
    study_id: req.query.study_id as string,
    participant_id: req.query.participant_id as string,
    session_id: req.query.session_id as string,
    task_id: req.query.task_id as string,
    verification_status: req.query.verification_status as string
  };

  const username = req.user?.username || 'researcher';
  const csvData = CsvExporter.generateCsv(filters, username);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `dyslexia_research_dataset_${timestamp}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csvData);
});

exportRouter.get('/xlsx', (req: Request, res: Response): void => {
  const filters: ExportFilterParams = {
    study_id: req.query.study_id as string,
    participant_id: req.query.participant_id as string,
    session_id: req.query.session_id as string,
    task_id: req.query.task_id as string,
    verification_status: req.query.verification_status as string
  };

  const username = req.user?.username || 'researcher';
  const xlsxBuffer = XlsxExporter.generateXlsx(filters, username);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `dyslexia_research_dataset_${timestamp}.xlsx`;

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(xlsxBuffer);
});
