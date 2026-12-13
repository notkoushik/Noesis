import { Router } from 'express';
import { getPrismaClient } from '../infrastructure/prisma/client.js';
import { asyncHandler } from '../infrastructure/http/asyncHandler.js';

export function createHealthRouter() {
  const router = Router();

  router.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      const checks = { database: 'unknown', coprocessor: 'unknown' };

      try {
        const client = getPrismaClient();
        await client.$queryRaw`SELECT 1`;
        checks.database = 'ok';
      } catch (err) {
        checks.database = `error: ${err.message}`;
      }

      const coprocessorPort = process.env.COPROCESSOR_PORT || '8000';
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 1000);
        const resp = await fetch(`http://127.0.0.1:${coprocessorPort}/health`, { signal: ctrl.signal });
        clearTimeout(timer);
        checks.coprocessor = resp.ok ? 'ok' : `http_${resp.status}`;
      } catch {
        checks.coprocessor = 'offline';
      }

      const healthy = checks.database === 'ok';
      res.status(healthy ? 200 : 503).json({
        status: healthy ? 'ok' : 'degraded',
        uptimeSeconds: Math.floor(process.uptime()),
        checks
      });
    })
  );

  return router;
}
