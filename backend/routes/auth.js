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

  router.post(
    '/api/auth/demo',
    asyncHandler(async (_req, res) => {
      const client = getPrismaClient();
      const demoEmail = 'demo@noesis.ai';

      let user = await client.user.findUnique({ where: { email: demoEmail } });
      if (!user) {
        user = await client.user.create({
          data: {
            email: demoEmail,
            name: 'Interview Reviewer',
            passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
            learningStyleTag: 'Concept Explorer',
            masteryVelocity: 0.35
          }
        });
      }

      try {
        let book = await client.book.findFirst({
          where: { ownerId: user.id, slug: 'ross_probability_statistics' }
        });
        if (!book) {
          book = await client.book.create({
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
          await client.note.create({
            data: {
              userId: user.id,
              bookId: book.id,
              chapterNum: 2,
              formulas: "$$P(A|B) = \\frac{P(B|A)P(A)}{P(B)}$$",
              insights: "Bayes' formula updates prior belief P(A) into posterior P(A|B) after observing evidence B.",
              problems: 'Calculate P(Disease | Positive Test) given 1% prevalence and 95% sensitivity.'
            }
          });

          const c1Id = crypto.randomUUID();
          const c2Id = crypto.randomUUID();
          const c3Id = crypto.randomUUID();
          await client.concept.createMany({
            data: [
              {
                id: c1Id,
                bookId: book.id,
                chapterNum: 2,
                title: "Bayes' Formula",
                info: 'Relates conditional and marginal probabilities of random events: P(A|B) = P(B|A)P(A)/P(B).',
                keywords: JSON.stringify(['conditional probability', 'posterior', 'prior']),
                type: 'theorem',
                status: 'APPROVED'
              },
              {
                id: c2Id,
                bookId: book.id,
                chapterNum: 3,
                title: 'Expected Value & Variance',
                info: 'E[X] measures the center of a distribution; Var(X) = E[X^2] - (E[X])^2 measures spread.',
                keywords: JSON.stringify(['expectation', 'variance', 'moments']),
                type: 'definition',
                status: 'APPROVED'
              },
              {
                id: c3Id,
                bookId: book.id,
                chapterNum: 5,
                title: 'Central Limit Theorem',
                info: 'The normalized sum of i.i.d. random variables converges in distribution to a standard normal N(0,1).',
                keywords: JSON.stringify(['CLT', 'sampling distribution', 'normal']),
                type: 'theorem',
                status: 'APPROVED'
              }
            ]
          });
          await client.edge.createMany({
            data: [
              { bookId: book.id, sourceId: c1Id, targetId: c2Id, relation: 'PREREQUISITE', status: 'APPROVED' },
              { bookId: book.id, sourceId: c2Id, targetId: c3Id, relation: 'PREREQUISITE', status: 'APPROVED' }
            ]
          });
        }
      } catch (seedErr) {
        console.warn('Demo workspace seed check skipped:', seedErr.message);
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

      setAuthCookies(res, accessToken, refreshToken);
      res.json({
        success: true,
        demo: true,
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
