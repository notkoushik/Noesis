import { Router } from 'express';
import crypto from 'crypto';
import { getPrismaClient } from '../infrastructure/prisma/client.js';
import { asyncHandler } from '../infrastructure/http/asyncHandler.js';
import { setAuthCookies, clearAuthCookies } from '../infrastructure/http/cookies.js';
import { hashPassword, verifyPassword, generateAccessToken, generateRefreshToken } from '../infrastructure/security/auth.js';
import { DEFAULT_CHAPTERS } from '../infrastructure/ai/aiClient.js';

export function createAuthRouter({ activityTracker, profileRecompiler }) {
  const router = Router();

  router.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
      const { email, password, name } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const client = getPrismaClient();
      const existing = await client.user.findUnique({ where: { email } });
      if (existing) {
        return res.status(409).json({ error: 'User with this email already exists.' });
      }

      const passwordHash = hashPassword(password);
      const user = await client.user.create({
        data: { email, name: name || '', passwordHash }
      });

      try {
        const book = await client.book.create({
          data: {
            id: crypto.randomUUID(),
            slug: 'ross_probability_statistics',
            title: 'Introduction to Probability and Statistics',
            author: 'Sheldon Ross',
            domain: 'Mathematics',
            ownerId: user.id
          }
        });
        await client.chapter.createMany({
          data: DEFAULT_CHAPTERS.map((ch) => ({
            bookId: book.id,
            num: ch.num,
            title: ch.title,
            color: ch.color,
            desc: ch.desc,
            topics: JSON.stringify(ch.topics),
            pages: ch.pages
          }))
        });
      } catch (seedErr) {
        console.error('Failed to auto-seed workspace for new user:', seedErr.message);
      }

      res.json({ success: true, message: 'Successfully registered student account!' });
    })
  );

  router.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const client = getPrismaClient();
      const user = await client.user.findUnique({ where: { email } });
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const accessToken = generateAccessToken(user);
      const refreshToken = generateRefreshToken();

      await client.refreshToken.create({
        data: {
          token: refreshToken,
          userId: user.id,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        }
      });

      activityTracker
        .startSession(user.id, { loginTime: new Date().toISOString() })
        .catch((err) => console.warn('Could not start activity session:', err.message));

      client.book
        .findMany({ where: { ownerId: user.id }, select: { id: true } })
        .then((books) => books.forEach((book) => profileRecompiler.schedule(user.id, book.id, 'login')))
        .catch((err) => console.warn('Could not schedule profile refresh:', err.message));

      setAuthCookies(res, accessToken, refreshToken);

      res.json({
        success: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          learningStyleTag: user.learningStyleTag,
          masteryVelocity: user.masteryVelocity
        }
      });
    })
  );

  router.post(
    '/api/auth/logout',
    asyncHandler(async (req, res) => {
      const refreshToken = req.cookies.refresh_token;
      if (refreshToken) {
        const client = getPrismaClient();
        const storedToken = await client.refreshToken.findUnique({
          where: { token: refreshToken },
          select: { userId: true }
        });
        if (storedToken?.userId) {
          activityTracker
            .endSession(storedToken.userId, { logoutTime: new Date().toISOString() })
            .catch((err) => console.warn('Could not end activity session:', err.message));
        }
        await client.refreshToken.deleteMany({ where: { token: refreshToken } });
      }

      clearAuthCookies(res);
      res.json({ success: true, message: 'Logged out successfully.' });
    })
  );

  router.get(
    '/api/auth/session',
    asyncHandler(async (req, res) => {
      if (!req.ctx || !req.ctx.userId) {
        return res.status(401).json({ error: 'No active session' });
      }
      const client = getPrismaClient();
      const user = await client.user.findUnique({ where: { id: req.ctx.userId } });
      if (!user) {
        return res.status(401).json({ error: 'User not found' });
      }
      res.json({
        id: user.id,
        email: user.email,
        name: user.name,
        learningStyleTag: user.learningStyleTag,
        masteryVelocity: user.masteryVelocity
      });
    })
  );

  return router;
}
