import cors from 'cors';
import crypto from 'crypto';
import { DomainError } from '../../domain/exceptions/DomainError.js';
import { RequestContext } from '../../domain/context/RequestContext.js';
import { getPrismaClient } from '../prisma/client.js';
import { requestLocalStorage } from '../prisma/utils.js';
import { verifyAccessToken, generateAccessToken, generateRefreshToken } from '../security/auth.js';
import { asyncHandler } from './asyncHandler.js';
import { parseCookies, setAuthCookies } from './cookies.js';

function matchesAllowedOrigin(origin, configuredOrigins) {
  for (const pattern of configuredOrigins) {
    if (pattern === origin) return true;
    if (pattern.includes('*')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      if (new RegExp(`^${escaped}$`).test(origin)) return true;
    }
  }
  if (/^https:\/\/noesis(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)) {
    return true;
  }
  return false;
}

export function createCorsMiddleware() {
  const configuredOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (matchesAllowedOrigin(origin, configuredOrigins)) return callback(null, true);
      if (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS origin not allowed: ${origin}`));
    },
    credentials: true
  });
}

export function cookieParserMiddleware(req, _res, next) {
  req.cookies = parseCookies(req.headers.cookie || '');
  next();
}

const PUBLIC_PATHS = new Set([
  '/api/health',
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/logout',
  '/api/auth/demo'
]);

export function createAuthContextMiddleware({ userRepository }) {
  return asyncHandler(async (req, res, next) => {
    const client = getPrismaClient();
    let userId = null;

    const accessToken = req.cookies.access_token;
    const payload = verifyAccessToken(accessToken);

    if (payload) {
      userId = payload.userId;
    } else {
      const refreshToken = req.cookies.refresh_token;
      if (refreshToken) {
        const tokenRecord = await client.refreshToken.findUnique({
          where: { token: refreshToken },
          include: { user: true }
        });

        if (tokenRecord && !tokenRecord.revoked && tokenRecord.expiresAt > new Date()) {
          userId = tokenRecord.userId;
          const newRefreshToken = generateRefreshToken();
          const newAccessToken = generateAccessToken(tokenRecord.user);

          await client.$transaction([
            client.refreshToken.delete({ where: { id: tokenRecord.id } }),
            client.refreshToken.create({
              data: {
                token: newRefreshToken,
                userId: tokenRecord.userId,
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
              }
            })
          ]);

          setAuthCookies(res, newAccessToken, newRefreshToken);
        }
      }
    }

    if (!userId && !PUBLIC_PATHS.has(req.path)) {
      return res.status(401).json({ error: 'Unauthorized. Please login.' });
    }

    if (userId) {
      try {
        const existing = await userRepository.getUserById(userId);
        if (!existing) {
          await userRepository.createUser({
            id: userId,
            email: `${userId}@local`,
            name: `Student ${userId.slice(0, 4)}`
          });
        }
      } catch (err) {
        console.error('Failed to ensure student user profile exists:', err.message);
      }
    }

    const requestId = crypto.randomUUID();
    const requestLogger = {
      log: (...args) => console.log(`[${requestId}]`, ...args),
      warn: (...args) => console.warn(`[${requestId}]`, ...args),
      error: (...args) => console.error(`[${requestId}]`, ...args)
    };

    req.ctx = new RequestContext({
      userId,
      requestId,
      logger: requestLogger,
      timestamp: Date.now()
    });

    requestLocalStorage.run(req.ctx, () => next());
  });
}

export function errorHandlerMiddleware(err, req, res, _next) {
  const logger = req.ctx?.logger || console;

  if (err instanceof DomainError) {
    logger.warn(`Domain error: ${err.message}`);
    return res.status(err.statusCode).json({ error: err.message });
  }
  if (err?.message?.startsWith('CORS origin not allowed')) {
    return res.status(403).json({ error: err.message });
  }
  logger.error('Internal Server Error:', err);
  return res.status(500).json({ error: 'An unexpected internal server error occurred.' });
}
