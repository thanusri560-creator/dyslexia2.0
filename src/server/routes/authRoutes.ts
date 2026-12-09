import { Router } from 'express';
import type { Request, Response } from 'express';
import { AuthService } from '../auth/authService.ts';
import { requireAuth } from '../auth/middleware.ts';

export const authRouter = Router();

authRouter.get('/login', (_req: Request, res: Response): void => {
  res.status(405).json({
    error: 'METHOD_NOT_ALLOWED',
    message: 'Login requires POST. Session refreshed—please retry sign in.'
  });
});

authRouter.post('/login', (req: Request, res: Response): void => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: 'INVALID_INPUT', message: 'Username and password required' });
    return;
  }

  const result = AuthService.authenticate(String(username).trim(), password);
  if (!result) {
    res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid username or password' });
    return;
  }

  res.json({
    token: result.token,
    user: result.user
  });
});

authRouter.get('/me', requireAuth, (req: Request, res: Response): void => {
  if (!req.user) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }

  const user = AuthService.getResearcherById(req.user.id);
  if (!user) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Researcher profile not found' });
    return;
  }

  res.json({ user });
});

authRouter.post('/logout', (req: Request, res: Response): void => {
  // Stateless token - client drops token
  res.json({ success: true, message: 'Logged out successfully' });
});
