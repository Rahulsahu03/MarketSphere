import crypto from 'crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID as uuidv4 } from 'crypto';
import { z } from 'zod';
import { env } from '../config/env';
import { ConflictError, UnauthorizedError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth, signAccessToken, signRefreshToken } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { hashPassword, store, verifyPassword } from '../store/inMemoryStore';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().min(2).max(80),
  role: z.enum(['CUSTOMER', 'SELLER']).optional().default('CUSTOMER'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

authRouter.post('/register', validateBody(registerSchema), (req, res, next) => {
  const { email, password, name, role } = req.body;
  const existing = store.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    return next(new ConflictError('Email is already registered'));
  }

  const user = {
    id: uuidv4(),
    email: email.toLowerCase(),
    passwordHash: hashPassword(password),
    name,
    role,
    isActive: true,
    createdAt: new Date(),
  };
  store.users.push(user);

  const accessToken = signAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = signRefreshToken({ userId: user.id, email: user.email, role: user.role });
  store.refreshTokens.push({
    id: uuidv4(),
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
    revokedAt: null,
  });

  return res.status(201).json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    accessToken,
    refreshToken,
  });
});

authRouter.post('/login', validateBody(loginSchema), (req, res, next) => {
  const { email, password } = req.body;
  const user = store.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return next(new UnauthorizedError('Invalid email or password'));
  }
  if (!user.isActive) {
    return next(new UnauthorizedError('Account is disabled'));
  }

  const accessToken = signAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = signRefreshToken({ userId: user.id, email: user.email, role: user.role });
  store.refreshTokens.push({
    id: uuidv4(),
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
    revokedAt: null,
  });

  return res.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    accessToken,
    refreshToken,
  });
});

authRouter.post('/refresh', validateBody(z.object({ refreshToken: z.string().min(10) })), (req, res, next) => {
  const { refreshToken } = req.body;
  const tokenHash = hashToken(refreshToken);
  const record = store.refreshTokens.find((t) => t.tokenHash === tokenHash);
  if (!record || record.revokedAt || record.expiresAt < new Date()) {
    return next(new UnauthorizedError('Refresh token is invalid or revoked'));
  }

  try {
    const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as { userId: string; email: string; role: 'CUSTOMER' };
    const user = store.users.find((u) => u.id === decoded.userId);
    if (!user) return next(new UnauthorizedError('User not found'));

    // Rotate refresh token
    record.revokedAt = new Date();
    const newAccess = signAccessToken({ userId: user.id, email: user.email, role: user.role });
    const newRefresh = signRefreshToken({ userId: user.id, email: user.email, role: user.role });
    store.refreshTokens.push({
      id: uuidv4(),
      userId: user.id,
      tokenHash: hashToken(newRefresh),
      expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      revokedAt: null,
    });
    return res.json({ accessToken: newAccess, refreshToken: newRefresh });
  } catch {
    return next(new UnauthorizedError('Invalid refresh token'));
  }
});

authRouter.post('/logout', validateBody(z.object({ refreshToken: z.string().min(10) })), (req, res) => {
  const tokenHash = hashToken(req.body.refreshToken);
  const record = store.refreshTokens.find((t) => t.tokenHash === tokenHash);
  if (record && !record.revokedAt) {
    record.revokedAt = new Date();
  }
  return res.json({ message: 'Logged out successfully' });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = store.users.find((u) => u.id === req.user!.userId);
  if (!user) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
  const seller = store.sellers.find((s) => s.userId === user.id) || null;
  return res.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    seller,
  });
});
