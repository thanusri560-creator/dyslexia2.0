/**
 * Researcher Authentication & Session Security
 */

import crypto from 'crypto';
import { db } from '../db/database.ts';
import type { Researcher } from '../../types/index.ts';

const SECRET_KEY = process.env.AUTH_SECRET || 'dyslexia-research-jwt-secret-key-2026-secure';

export interface TokenPayload {
  id: string;
  username: string;
  role: string;
  exp: number;
}

export class AuthService {
  public static hashPassword(password: string): string {
    const salt = 'dyslexia_research_salt_2026';
    return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  }

  public static generateToken(user: Researcher): string {
    const payload: TokenPayload = {
      id: user.id,
      username: user.username,
      role: user.role,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto
      .createHmac('sha256', SECRET_KEY)
      .update(encodedPayload)
      .digest('base64url');
    return `${encodedPayload}.${signature}`;
  }

  public static verifyToken(token: string): TokenPayload | null {
    if (!token || !token.includes('.')) return null;
    const [encodedPayload, signature] = token.split('.');
    const expectedSignature = crypto
      .createHmac('sha256', SECRET_KEY)
      .update(encodedPayload)
      .digest('base64url');

    if (signature !== expectedSignature) {
      return null;
    }

    try {
      const payload: TokenPayload = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8')
      );
      if (Date.now() > payload.exp) {
        return null; // Expired
      }
      return payload;
    } catch {
      return null;
    }
  }

  public static authenticate(username: string, password: string): { user: Researcher; token: string } | null {
    const hash = this.hashPassword(password);
    const user = db.queryOne<Researcher>(
      "SELECT id, username, full_name, role, created_at, last_login_at FROM researchers WHERE username = ? AND password_hash = ?",
      [username, hash]
    );

    if (!user) return null;

    // Update last login
    db.run("UPDATE researchers SET last_login_at = ? WHERE id = ?", [new Date().toISOString(), user.id]);

    const token = this.generateToken(user);
    return { user, token };
  }

  public static getResearcherById(id: string): Researcher | null {
    return db.queryOne<Researcher>(
      "SELECT id, username, full_name, role, created_at, last_login_at FROM researchers WHERE id = ?",
      [id]
    );
  }
}
