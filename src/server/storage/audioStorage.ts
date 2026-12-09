/**
 * Persistent Audio Storage Service
 * Handles audio saving, streaming with range headers, checksums, and safety.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Request, Response } from 'express';

export class AudioStorageService {
  private baseDir: string;

  constructor() {
    this.baseDir = path.join(process.cwd(), 'data', 'audio');
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  /**
   * Save raw audio file to structured storage path.
   * Path format: audio/<study_id>/<participant_id>/<session_id>/<recording_id>.<ext>
   */
  public saveAudioFile(
    studyId: string,
    participantId: string,
    sessionId: string,
    recordingId: string,
    buffer: Buffer,
    fileExtension: string
  ): { storageKey: string; absolutePath: string; fileSizeBytes: number; checksum: string } {
    // Sanitize segment names to prevent directory traversal
    const safeStudy = studyId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeParticipant = participantId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeSession = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeRecId = recordingId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeExt = fileExtension.replace(/[^a-zA-Z0-9]/g, '') || 'webm';

    const dirPath = path.join(this.baseDir, safeStudy, safeParticipant, safeSession);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }

    const filename = `${safeRecId}.${safeExt}`;
    const absolutePath = path.join(dirPath, filename);
    const storageKey = `${safeStudy}/${safeParticipant}/${safeSession}/${filename}`;

    fs.writeFileSync(absolutePath, buffer);

    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

    return {
      storageKey,
      absolutePath,
      fileSizeBytes: buffer.length,
      checksum
    };
  }

  public getAbsolutePath(storageKey: string): string | null {
    // Prevent traversal
    const normalized = path.normalize(storageKey).replace(/^(\.\.[\/\\])+/, '');
    const fullPath = path.join(this.baseDir, normalized);

    // Verify it stays within baseDir
    if (!fullPath.startsWith(this.baseDir)) {
      return null;
    }

    if (fs.existsSync(fullPath)) {
      return fullPath;
    }
    return null;
  }

  public getSeededCachePath(recordingId: string): string | null {
    const safeRecId = recordingId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cacheDir = path.join(this.baseDir, '_seeded_cache');
    const fullPath = path.join(cacheDir, `${safeRecId}.wav`);
    if (!fullPath.startsWith(this.baseDir)) {
      return null;
    }
    return fs.existsSync(fullPath) ? fullPath : null;
  }

  public saveSeededCache(recordingId: string, buffer: Buffer): string {
    const safeRecId = recordingId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cacheDir = path.join(this.baseDir, '_seeded_cache');
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }
    const fullPath = path.join(cacheDir, `${safeRecId}.wav`);
    fs.writeFileSync(fullPath, buffer);
    return fullPath;
  }

  /**
   * Stream an absolute file path with HTTP 206 Partial Content (Range requests)
   */
  public streamFile(filePath: string, mimeType: string, req: Request, res: Response): void {
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
        res.status(416).send('Requested range not satisfiable\n' + start + ' >= ' + fileSize);
        return;
      }

      const chunksize = end - start + 1;
      const file = fs.createReadStream(filePath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': mimeType || 'audio/webm',
        'Cache-Control': 'no-cache'
      };

      res.writeHead(206, head);
      file.pipe(res);
    } else {
      const head = {
        'Content-Length': fileSize,
        'Content-Type': mimeType || 'audio/webm',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache'
      };
      res.writeHead(200, head);
      fs.createReadStream(filePath).pipe(res);
    }
  }

  /**
   * Stream audio file to HTTP response with HTTP 206 Partial Content (Range requests)
   * This is essential for HTML5 <audio> seeking and scrubbing.
   */
  public streamAudio(storageKey: string, mimeType: string, req: Request, res: Response): void {
    const filePath = this.getAbsolutePath(storageKey);
    if (!filePath) {
      res.status(404).json({ error: 'Audio file not found in storage' });
      return;
    }

    this.streamFile(filePath, mimeType, req, res);
  }
}

export const audioStorage = new AudioStorageService();
