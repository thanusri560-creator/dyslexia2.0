/**
 * SQLite Database Manager using sql.js
 * Persistent to disk at /data/research.sqlite
 */

import fs from 'fs';
import path from 'path';
import initSqlJs from 'sql.js';
import type { Database as SqlJsDatabase } from 'sql.js';
import { SCHEMA_SQL } from './schema.ts';
import { seedDatabase, seedAllChildrenTrialData } from './seed.ts';

export class Database {
  private db: SqlJsDatabase | null = null;
  private dbFilePath: string;
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor(filePath?: string) {
    const dataDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.dbFilePath = filePath || path.join(dataDir, 'research.sqlite');
  }

  public async initialize(): Promise<void> {
    const SQL = await initSqlJs();

    if (fs.existsSync(this.dbFilePath)) {
      const fileBuffer = fs.readFileSync(this.dbFilePath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
      this.db.run(SCHEMA_SQL);
      seedDatabase(this.db);
      this.saveImmediate();
    }

    // Ensure foreign keys enabled
    this.db.run("PRAGMA foreign_keys = ON;");

    // Dynamic schema migrations for backwards compatibility
    try {
      this.db.run("ALTER TABLE participants ADD COLUMN student_name TEXT;");
    } catch {}
    try {
      this.db.run("ALTER TABLE responses ADD COLUMN accuracy_score REAL;");
    } catch {}
    try {
      this.db.run("ALTER TABLE analyses ADD COLUMN accuracy_percentage REAL;");
    } catch {}
    try {
      this.db.run("ALTER TABLE analyses ADD COLUMN correct_words_count INTEGER;");
    } catch {}
    try {
      this.db.run("ALTER TABLE analyses ADD COLUMN total_target_words INTEGER;");
    } catch {}
    try {
      this.db.run("ALTER TABLE analyses ADD COLUMN hesitation_count INTEGER;");
    } catch {}
    try {
      this.db.run("ALTER TABLE analyses ADD COLUMN fluency_band TEXT;");
    } catch {}
    try {
      this.db.run("ALTER TABLE analyses ADD COLUMN ml_model_used TEXT;");
    } catch {}

    // Ensure all 4 seeded participants have complete research battery responses & analyses
    try {
      const respCount = this.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM responses');
      if (!respCount || respCount.cnt < 15) {
        seedAllChildrenTrialData(this.db);
      }
    } catch (e) {
      console.warn('Child trial enrichment note:', e);
    }

    this.saveImmediate();
  }

  public getRawDb(): SqlJsDatabase {
    if (!this.db) throw new Error("Database not initialized");
    return this.db;
  }

  public query<T = any>(sql: string, params: any[] = []): T[] {
    if (!this.db) throw new Error("Database not initialized");

    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as unknown as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  public queryOne<T = any>(sql: string, params: any[] = []): T | null {
    const rows = this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  public run(sql: string, params: any[] = []): void {
    if (!this.db) throw new Error("Database not initialized");

    this.db.run(sql, params);
    this.scheduleSave();
  }

  public transaction<T>(fn: () => T): T {
    if (!this.db) throw new Error("Database not initialized");

    this.db.run("BEGIN TRANSACTION;");
    try {
      const result = fn();
      this.db.run("COMMIT;");
      this.scheduleSave();
      return result;
    } catch (err) {
      this.db.run("ROLLBACK;");
      throw err;
    }
  }

  private scheduleSave(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    this.saveTimeout = setTimeout(() => {
      this.saveImmediate();
    }, 200);
  }

  public saveImmediate(): void {
    if (!this.db) return;
    try {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      const tempPath = `${this.dbFilePath}.tmp`;
      fs.writeFileSync(tempPath, buffer);
      fs.renameSync(tempPath, this.dbFilePath);
    } catch (err) {
      console.error("Failed to persist SQLite database to disk:", err);
    }
  }
}

export const db = new Database();
