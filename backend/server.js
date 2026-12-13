import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import net from 'net';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

import {
  bookRepository,
  chapterRepository,
  noteRepository,
  conceptRepository,
  usageRepository,
  userRepository,
  studentQuestionRepository,
  studentProfileRepository,
  activityTracker,
  profileCompiler,
  profileRecompiler,
  knowledgeService,
  graphService,
  knowledgeApplicationService
} from './container.js';

import { initAIClients } from './infrastructure/ai/aiClient.js';
import {
  createCorsMiddleware,
  cookieParserMiddleware,
  createAuthContextMiddleware,
  errorHandlerMiddleware
} from './infrastructure/http/middleware.js';

import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createBooksRouter } from './routes/books.js';
import { createTutorRouter } from './routes/tutor.js';
import { createStudentRouter } from './routes/student.js';
import { createAIRouter } from './routes/ai.js';
import { createGraphRouter } from './routes/graph.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

// Patch BigInt serialization globally to prevent JSON stringify crashes
BigInt.prototype.toJSON = function () {
  return Number(this);
};

export function createApp() {
  initAIClients();

  const app = express();
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: '50mb' }));
  app.use(cookieParserMiddleware);
  app.use(createAuthContextMiddleware({ userRepository }));

  app.use(createHealthRouter());
  app.use(createAuthRouter({ activityTracker, profileRecompiler }));
  app.use(createBooksRouter({ bookRepository, chapterRepository, usageRepository }));
  app.use(createTutorRouter());
  app.use(
    createStudentRouter({
      noteRepository,
      conceptRepository,
      chapterRepository,
      studentQuestionRepository,
      studentProfileRepository,
      profileCompiler,
      activityTracker,
      knowledgeApplicationService
    })
  );
  app.use(
    createAIRouter({
      conceptRepository,
      studentQuestionRepository,
      profileCompiler,
      activityTracker,
      knowledgeService,
      knowledgeApplicationService
    })
  );
  app.use(createGraphRouter({ graphService }));

  app.use(errorHandlerMiddleware);
  return app;
}

// ── FastAPI Coprocessor Lifecycle ─────────────────────────────────────────────
let coprocessorProcess = null;

function checkPortOccupied(port) {
  return new Promise((resolve) => {
    const s = net
      .createServer()
      .once('error', (err) => resolve(err.code === 'EADDRUSE'))
      .once('listening', () => s.once('close', () => resolve(false)).close())
      .listen(port, '127.0.0.1');
  });
}

async function pollCoprocessorHealth(port, maxRetries = 15, delay = 500) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'ok') {
          console.log('✅ FastAPI Coprocessor handshake successful!');
          return true;
        }
      }
    } catch {
      // Coprocessor still booting
    }
    await new Promise((r) => setTimeout(r, delay));
  }
  console.warn('⚠️ FastAPI Coprocessor health check timed out. Startup might be delayed.');
  return false;
}

function startFastAPICoprocessor(port) {
  const isWindows = process.platform === 'win32';
  const pythonExe = isWindows
    ? path.join(__dirname, 'venv', 'Scripts', 'python.exe')
    : path.join(__dirname, 'venv', 'bin', 'python');
  const coprocessorScript = path.join(__dirname, 'scripts', 'main.py');

  console.log(`🚀 Spawning FastAPI Coprocessor: ${pythonExe} ${coprocessorScript}`);
  coprocessorProcess = spawn(pythonExe, [coprocessorScript], {
    env: { ...process.env, COPROCESSOR_PORT: String(port) },
    cwd: __dirname
  });

  coprocessorProcess.stdout.on('data', (d) => console.log(`[Coprocessor]: ${d.toString().trim()}`));
  coprocessorProcess.stderr.on('data', (d) => console.error(`[Coprocessor Error]: ${d.toString().trim()}`));
  coprocessorProcess.on('close', (code) => console.log(`[Coprocessor] exited with code ${code}`));
  coprocessorProcess.on('error', (err) => console.error('[Coprocessor] process error:', err));
}

function stopCoprocessor() {
  if (coprocessorProcess) {
    coprocessorProcess.kill();
    coprocessorProcess = null;
  }
}

process.on('SIGINT', () => {
  stopCoprocessor();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopCoprocessor();
  process.exit(0);
});
process.on('exit', stopCoprocessor);

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const PORT = process.env.PORT || 5000;
  const COPROCESSOR_PORT = process.env.COPROCESSOR_PORT || '8000';
  const app = createApp();

  app.listen(PORT, async () => {
    console.log(`Noesis Backend running on http://localhost:${PORT}`);
    if (process.env.SKIP_COPROCESSOR === 'true') return;

    const occupied = await checkPortOccupied(Number(COPROCESSOR_PORT));
    if (occupied) {
      const healthy = await pollCoprocessorHealth(COPROCESSOR_PORT, 3, 200);
      if (healthy) {
        console.log(`✅ Reusing existing healthy Coprocessor on port ${COPROCESSOR_PORT}.`);
        return;
      }
    }
    startFastAPICoprocessor(COPROCESSOR_PORT);
    await pollCoprocessorHealth(COPROCESSOR_PORT);
  });
}
