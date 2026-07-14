import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenerativeAI } from '@google/generative-ai';
import Groq from 'groq-sdk';
import crypto from 'crypto';
import { 
  bookRepository, 
  chapterRepository, 
  noteRepository, 
  conceptRepository, 
  edgeRepository, 
  usageRepository,
  userRepository,
  studentQuestionRepository,
  knowledgeService,
  graphService,
  knowledgeApplicationService
} from './container.js';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import net from 'net';

import { RequestContext } from './domain/context/RequestContext.js';
import { DomainError } from './domain/exceptions/DomainError.js';
import { getPrismaClient } from './infrastructure/prisma/client.js';
import { 
  hashPassword, 
  verifyPassword, 
  generateAccessToken, 
  verifyAccessToken, 
  generateRefreshToken 
} from './infrastructure/security/auth.js';
import { requestLocalStorage, resolveBookId } from './infrastructure/prisma/utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

// Patch BigInt serialization globally to prevent JSON stringify crashes
BigInt.prototype.toJSON = function () {
  return Number(this);
};

const app = express();
const PORT = process.env.PORT || 5000;

const SYSTEM_USER_ID = '88888888-8888-4888-8888-888888888888';

let coprocessorProcess = null;

// Express async error handling helper
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

function checkPortOccupied(port) {
  return new Promise((resolve) => {
    const s = net.createServer()
      .once('error', (err) => {
        if (err.code === 'EADDRINUSE') resolve(true);
        else resolve(false);
      })
      .once('listening', () => {
        s.once('close', () => resolve(false)).close();
      })
      .listen(port, '127.0.0.1');
  });
}

async function pollCoprocessorHealth(maxRetries = 15, delay = 500) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch('http://127.0.0.1:8000/health');
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'ok') {
          console.log('✅ FastAPI Coprocessor handshake successful! Health status: ok');
          return true;
        }
      }
    } catch (err) {
      // Ignore connection failures during startup polling
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  console.warn('⚠️ FastAPI Coprocessor health check timed out. Startup might be delayed.');
  return false;
}

function startFastAPICoprocessor() {
  const isWindows = process.platform === 'win32';
  const pythonExe = isWindows 
    ? path.join(__dirname, 'venv', 'Scripts', 'python.exe')
    : path.join(__dirname, 'venv', 'bin', 'python');
  
  const coprocessorScript = path.join(__dirname, 'scripts', 'main.py');
  
  console.log(`🚀 Spawning persistent FastAPI Coprocessor: ${pythonExe} ${coprocessorScript}`);
  
  const env = { ...process.env, COPROCESSOR_PORT: '8000' };
  
  coprocessorProcess = spawn(pythonExe, [coprocessorScript], { env, cwd: __dirname });
  
  coprocessorProcess.stdout.on('data', (data) => {
    console.log(`[Coprocessor]: ${data.toString().trim()}`);
  });
  
  coprocessorProcess.stderr.on('data', (data) => {
    console.error(`[Coprocessor Error]: ${data.toString().trim()}`);
  });
  
  coprocessorProcess.on('close', (code) => {
    console.log(`[Coprocessor] exited with code ${code}`);
  });
  
  coprocessorProcess.on('error', (err) => {
    console.error(`[Coprocessor] process error:`, err);
  });
}

process.on('SIGINT', () => {
  if (coprocessorProcess) {
    console.log('Stopping FastAPI Coprocessor...');
    coprocessorProcess.kill();
  }
  process.exit();
});

process.on('SIGTERM', () => {
  if (coprocessorProcess) {
    console.log('Stopping FastAPI Coprocessor...');
    coprocessorProcess.kill();
  }
  process.exit();
});

process.on('exit', () => {
  if (coprocessorProcess) {
    coprocessorProcess.kill();
  }
});

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (isLocalhost) {
      return callback(null, true);
    }
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  limit: '50mb'
}));
app.use(express.json({ limit: '50mb' }));

// Custom NATIVE Cookie Parser Middleware
app.use((req, res, next) => {
  const cookieHeader = req.headers.cookie || '';
  const cookies = {};
  cookieHeader.split(';').forEach(cookie => {
    const parts = cookie.split('=');
    if (parts[0]) {
      cookies[parts[0].trim()] = decodeURIComponent(parts[1] || '').trim();
    }
  });
  req.cookies = cookies;
  next();
});

// RequestContext propagation middleware
app.use(asyncHandler(async (req, res, next) => {
  const client = getPrismaClient();
  let userId = null;

  // 1. Check Access Token in cookies
  const accessToken = req.cookies.access_token;
  let payload = verifyAccessToken(accessToken);

  if (payload) {
    userId = payload.userId;
  } else {
    // 2. Access Token expired/missing, check Refresh Token
    const refreshToken = req.cookies.refresh_token;
    if (refreshToken) {
      const tokenRecord = await client.refreshToken.findUnique({
        where: { token: refreshToken },
        include: { user: true }
      });

      if (tokenRecord && !tokenRecord.revoked && tokenRecord.expiresAt > new Date()) {
        userId = tokenRecord.userId;

        // Rotate Refresh Token
        const newRefreshToken = generateRefreshToken();
        const newAccessToken = generateAccessToken(tokenRecord.user);

        // Delete old token and create new one in transaction
        await client.$transaction([
          client.refreshToken.delete({ where: { id: tokenRecord.id } }),
          client.refreshToken.create({
            data: {
              token: newRefreshToken,
              userId: tokenRecord.userId,
              expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
            }
          })
        ]);

        // Set cookies
        res.cookie('access_token', newAccessToken, {
          httpOnly: true,
          secure: false, // Set true in production if SSL is enabled
          sameSite: 'strict',
          maxAge: 15 * 60 * 1000 // 15 min
        });

        res.cookie('refresh_token', newRefreshToken, {
          httpOnly: true,
          secure: false, // Set true in production if SSL is enabled
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });
      }
    }
  }

  // Allow bypass for auth routes
  const isAuthRoute = req.path.startsWith('/api/auth/');
  
  if (!userId && !isAuthRoute) {
    return res.status(401).json({ error: 'Unauthorized. Please login.' });
  }

  // Ensure user profile exists in database if auth succeeded
  if (userId) {
    try {
      const existing = await userRepository.getUserById(userId);
      if (!existing) {
        // Fallback profile creation if not exists
        const email = `${userId}@local`;
        await userRepository.createUser({ id: userId, email, name: `Student ${userId.slice(0, 4)}` });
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

  requestLocalStorage.run(req.ctx, () => {
    next();
  });
}));

// --- Auth Routes ---
app.post('/api/auth/register', asyncHandler(async (req, res) => {
  const { email, password, name } = req.body;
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
    data: {
      email,
      name: name || '',
      passwordHash
    }
  });

  // Automatically seed standard sheldon ross workspace or defaults for the user
  try {
    const bookUuid = crypto.randomUUID();
    const book = await client.book.create({
      data: {
        id: bookUuid,
        slug: 'ross_probability_statistics',
        title: 'Introduction to Probability and Statistics',
        author: 'Sheldon Ross',
        domain: 'Mathematics',
        ownerId: user.id
      }
    });
    // Create default chapters for the new student
    const chapterData = DEFAULT_CHAPTERS.map(ch => ({
      bookId: book.id,
      num: ch.num,
      title: ch.title,
      color: ch.color,
      desc: ch.desc,
      topics: JSON.stringify(ch.topics),
      pages: ch.pages
    }));
    await client.chapter.createMany({ data: chapterData });
    console.log(`📚 Initialized default Sheldon Ross workspace for new user: ${user.email}`);
  } catch (seedErr) {
    console.error('Failed to auto-seed workspace for new user:', seedErr.message);
  }

  res.json({ success: true, message: 'Successfully registered student account!' });
}));

app.post('/api/auth/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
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

  // Save refresh token
  await client.refreshToken.create({
    data: {
      token: refreshToken,
      userId: user.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    }
  });

  // Set cookies
  res.cookie('access_token', accessToken, {
    httpOnly: true,
    secure: false, // Strict for development HTTP
    sameSite: 'strict',
    maxAge: 15 * 60 * 1000 // 15 min
  });

  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure: false,
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });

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
}));

app.post('/api/auth/logout', asyncHandler(async (req, res) => {
  const refreshToken = req.cookies.refresh_token;
  if (refreshToken) {
    const client = getPrismaClient();
    await client.refreshToken.deleteMany({ where: { token: refreshToken } });
  }

  res.clearCookie('access_token');
  res.clearCookie('refresh_token');
  res.json({ success: true, message: 'Logged out successfully.' });
}));

app.get('/api/auth/session', asyncHandler(async (req, res) => {
  if (!req.ctx || !req.ctx.userId) {
    return res.status(401).json({ error: 'No active session' });
  }
  const client = getPrismaClient();
  const user = await client.user.findUnique({
    where: { id: req.ctx.userId }
  });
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
}));

// Initialize Gemini Client
const aiKey = process.env.GEMINI_API_KEY;
let aiClient = null;
if (aiKey) {
  try {
    aiClient = new GoogleGenerativeAI(aiKey);
    console.log('✅ Gemini API Client initialized.');
  } catch (err) {
    console.error('Failed to initialize Gemini API Client:', err);
  }
} else {
  console.warn('⚠️  GEMINI_API_KEY not found. AI explain/flashcard features disabled.');
}

// Initialize Groq Client
const groqKey = process.env.Groq_API_KEY;
let groqClient = null;
if (groqKey) {
  try {
    groqClient = new Groq({ apiKey: groqKey });
    console.log('✅ Groq API Client initialized (llama-3.1-8b-instant ready).');
  } catch (err) {
    console.error('Failed to initialize Groq API Client:', err);
  }
} else {
  console.warn('⚠️  Groq_API_KEY not found. Book domain classification will use Gemini fallback.');
}

// Helper: Call Groq with a prompt, return text response
async function groqChat(prompt, model = 'llama-3.1-8b-instant', maxTokens = 512) {
  if (!groqClient) throw new Error('Groq client not initialized');
  const response = await groqClient.chat.completions.create({
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
    max_tokens: maxTokens
  });
  return response.choices[0]?.message?.content?.trim() || '';
}

// ── Resilient AI helper ───────────────────────────────────────────────────────
// Tries Gemini (gemini-1.5-flash — more stable quota), retries once on 503,
// then automatically falls back to Groq. No endpoint ever needs to handle
// provider errors manually.
async function callAI(parts, { geminiModel = 'gemini-1.5-flash', groqModel = 'llama-3.3-70b-versatile', maxTokens = 4096, retries = 1 } = {}) {
  // --- Try Gemini ---
  if (aiClient) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const modelInstance = aiClient.getGenerativeModel({ model: geminiModel });
        const result = await modelInstance.generateContent(parts);
        const text = result.response.text();
        if (text && text.trim().length > 0) {
          return text.trim();
        }
      } catch (err) {
        const is503 = err?.status === 503 || err?.message?.includes('503') || err?.message?.includes('Service Unavailable') || err?.message?.includes('high demand');
        const isLast = attempt >= retries;
        if (is503 && !isLast) {
          console.warn(`[callAI] Gemini 503 (attempt ${attempt + 1}/${retries + 1}), retrying in 2s...`);
          await new Promise(r => setTimeout(r, 2000));
          continue;
        }
        console.warn(`[callAI] Gemini failed (${err?.status || err?.message}). Falling back to Groq...`);
        break;
      }
    }
  }

  // --- Groq fallback (text-only, images not supported) ---
  if (groqClient) {
    const textParts = Array.isArray(parts)
      ? parts.filter(p => typeof p === 'string').join('\n\n')
      : String(parts);
    if (textParts.trim().length > 0) {
      console.log(`[callAI] Using Groq fallback (${groqModel})...`);
      const response = await groqClient.chat.completions.create({
        model: groqModel,
        messages: [{ role: 'user', content: textParts }],
        temperature: 0.1,
        max_tokens: maxTokens
      });
      const text = response.choices[0]?.message?.content;
      if (text && text.trim().length > 0) return text.trim();
    }
  }

  throw new Error('All AI providers failed. Please try again in a moment.');
}
// ─────────────────────────────────────────────────────────────────────────────

// Default Sheldon Ross chapters for reset
const DEFAULT_CHAPTERS = [
  {num:1,title:"Introduction to Statistics",color:"primary",desc:"Descriptive statistics, frequency distributions, histograms, sample mean, variance, and standard deviation.",topics:["Descriptive Statistics","Frequency Tables","Histograms","Sample Mean","Variance"],pages:"1–35"},
  {num:2,title:"Elements of Probability",color:"blue",desc:"Sample spaces, events, axioms of probability, equally likely outcomes, conditional probability, Bayes' formula.",topics:["Sample Space","Bayes' Formula","Conditional Probability","Independence"],pages:"37–90"},
  {num:3,title:"Random Variables & Expectation",color:"purple",desc:"Discrete and continuous random variables, expectation, variance, covariance, and moment generating functions.",topics:["Discrete RV","Continuous RV","Expectation","Variance","MGF"],pages:"91–154"},
  {num:4,title:"Special Random Variables",color:"gold",desc:"Binomial, Poisson, hypergeometric, normal, exponential, gamma, chi-square, and t-distributions.",topics:["Binomial","Poisson","Normal","Exponential","t-Distribution"],pages:"155–228"},
  {num:5,title:"Distributions of Sampling Statistics",color:"orange",desc:"Sampling distributions, Central Limit Theorem, distributions of sample mean and variance.",topics:["Central Limit Theorem","Sample Mean Dist.","Sample Variance Dist."],pages:"229–262"},
  {num:6,title:"Parameter Estimation",color:"primary",desc:"Maximum likelihood estimation, confidence intervals for mean, proportion, and variance.",topics:["MLE","Confidence Intervals","Point Estimation","Interval Estimation"],pages:"263–330"},
  {num:7,title:"Hypothesis Testing",color:"blue",desc:"Significance tests, p-values, t-tests, chi-square tests, F-tests, and power of a test.",topics:["p-values","t-test","Chi-square Test","Type I/II Errors","Power"],pages:"331–406"},
  {num:8,title:"Regression",color:"purple",desc:"Simple and multiple linear regression, least squares, coefficient of determination, and prediction intervals.",topics:["Simple Regression","Multiple Regression","Least Squares","R-squared"],pages:"407–480"},
  {num:9,title:"Analysis of Variance",color:"gold",desc:"One-way ANOVA, two-way ANOVA, F-test for regression, interaction effects.",topics:["One-way ANOVA","Two-way ANOVA","F-test","Interaction"],pages:"481–530"},
  {num:10,title:"Goodness of Fit Tests",color:"orange",desc:"Chi-square goodness-of-fit tests, tests for independence in contingency tables.",topics:["Chi-square GoF","Contingency Tables","Independence Tests"],pages:"531–564"},
  {num:11,title:"Nonparametric Hypothesis Tests",color:"primary",desc:"Sign test, signed-rank test, rank-sum test, runs test, Spearman rank correlation.",topics:["Sign Test","Wilcoxon","Rank-Sum Test","Spearman Correlation"],pages:"565–614"},
  {num:12,title:"Quality Control",color:"blue",desc:"Control charts for measurements and attributes, X-bar, R, p, and c charts, acceptance sampling.",topics:["Control Charts","X-bar Chart","R Chart","Acceptance Sampling"],pages:"615–654"},
  {num:13,title:"Life Testing",color:"purple",desc:"Hazard rate, exponential and Weibull models, reliability, censored data analysis.",topics:["Hazard Rate","Exponential Model","Weibull Model","Reliability"],pages:"655–692"},
  {num:14,title:"Simulation, Bootstrap & Permutation Tests",color:"gold",desc:"Monte Carlo simulation, bootstrap confidence intervals, permutation tests.",topics:["Monte Carlo","Bootstrap","Permutation Tests","Simulation"],pages:"693–730"},
  {num:15,title:"Appendix: Tables & References",color:"orange",desc:"Standard normal table, t-table, chi-square table, F-distribution table, and references.",topics:["Z-table","t-table","Chi-square Table","F-table"],pages:"731–760"}
];

// Helper to convert base64 image data url to Gemini format
function base64ToGenerativePart(base64DataUrl) {
  const matches = base64DataUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
  if (!matches || matches.length !== 3) {
    throw new Error('Invalid base64 data URL');
  }
  return {
    inlineData: {
      data: matches[2],
      mimeType: matches[1]
    },
  };
}

// Get list of all book workspaces
app.get('/api/books', asyncHandler(async (req, res) => {
  const books = await bookRepository.listAll();
  const mapped = books.map(b => ({
    id: b.slug,
    title: b.title,
    author: b.author,
    domain: b.domain
  }));
  res.json(mapped);
}));

// Classify book domain using Groq
async function classifyBookDomain(title, author) {
  const prompt = `You are a book domain classifier. Given the title and author of a book, classify it into exactly ONE of these domains:
- mathematics  (statistics, probability, calculus, algebra, geometry)
- business      (MBA, management, finance, marketing, strategy, economics, accounting)
- medicine      (MBBS, anatomy, pharmacology, physiology, pathology, clinical, surgery)
- physics       (mechanics, electrodynamics, optics, quantum, thermodynamics)
- chemistry     (organic, inorganic, biochemistry, physical chemistry)
- computer_science (algorithms, programming, data structures, networking, AI, ML)
- law           (legal, jurisprudence, contracts, constitutional)
- humanities    (history, philosophy, literature, sociology, psychology)
- general       (does not clearly fit any specific domain above)

Book Title: "${title}"
Author: "${author || 'Unknown'}"

Respond with ONLY the single domain word from the list above. No explanation, no punctuation.`;

  try {
    if (groqClient) {
      const domain = await groqChat(prompt);
      const valid = ['mathematics','business','medicine','physics','chemistry','computer_science','law','humanities','general'];
      return valid.includes(domain.toLowerCase()) ? domain.toLowerCase() : 'general';
    }
    if (aiClient) {
      const model = aiClient.getGenerativeModel({ model: 'gemini-1.5-flash-lite' });
      const result = await model.generateContent(prompt);
      const domain = result.response.text().trim().toLowerCase();
      const valid = ['mathematics','business','medicine','physics','chemistry','computer_science','law','humanities','general'];
      return valid.includes(domain) ? domain : 'general';
    }
  } catch (err) {
    console.warn('Domain classification failed, defaulting to general:', err.message);
  }
  return 'general';
}

// Create a new book workspace
app.post('/api/books', asyncHandler(async (req, res) => {
  const { id, title, author = '' } = req.body;
  if (!id || !title) {
    return res.status(400).json({ error: 'Book ID and Title are required' });
  }
  const domain = await classifyBookDomain(title, author);
  req.ctx.logger.log(`📚 Book "${title}" classified as domain: [${domain}]`);
  await bookRepository.createWorkspace({
    slug: id,
    title,
    author,
    domain,
    ownerId: req.ctx.userId
  });
  res.json({ success: true, message: `Created book workspace "${title}"!`, domain });
}));

// Delete a book workspace and all related data via Postgres cascade delete
app.delete('/api/books/:id', asyncHandler(async (req, res) => {
  const bookSlug = req.params.id;
  if (!bookSlug) {
    return res.status(400).json({ error: 'Book ID is required' });
  }
  const book = await bookRepository.getWorkspaceBySlug(bookSlug);
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }
  await bookRepository.deleteWorkspace(book.id);
  res.json({ success: true, message: `Successfully deleted book workspace "${bookSlug}"!` });
}));

// Get dynamic chapters list scoped by book_id
app.get('/api/chapters', asyncHandler(async (req, res) => {
  const bookId = req.query.book_id || 'ross_probability_statistics';
  const chapters = await chapterRepository.getTOC(bookId);
  res.json(chapters);
}));

// Reset chapters back to default index for a book workspace
app.post('/api/book/reset', asyncHandler(async (req, res) => {
  const bookId = req.body.book_id || 'ross_probability_statistics';
  if (bookId === 'ross_probability_statistics') {
    await chapterRepository.saveTOC(bookId, DEFAULT_CHAPTERS);
  } else if (bookId === 'atomic_habits') {
    const habitsChapters = [
      {num:1,title:"The Surprising Power of Atomic Habits",color:"primary",desc:"The fundamentals of how small habits compound into massive changes.",topics:["Compound effect","1% better","System vs goals"],pages:"13–28"},
      {num:2,title:"How Your Habits Shape Your Identity",color:"blue",desc:"Identity-based habits and the three layers of behavior change.",topics:["Identity","Outcomes","Processes"],pages:"29–42"},
      {num:3,title:"How to Build Better Habits in 4 Simple Steps",color:"purple",desc:"The Cue, Craving, Response, and Reward feedback loop.",topics:["Cue","Craving","Response","Reward"],pages:"43–58"},
      {num:4,title:"The Man Who Didn't Look Right",color:"gold",desc:"How the brain automatically tracks and executes habits without conscious thought.",topics:["Habit scorecard","Awareness","Automaticity"],pages:"59–68"},
      {num:5,title:"The Best Way to Start a New Habit",color:"orange",desc:"Implementation intentions and habit stacking.",topics:["Habit stacking","Time and location","Implementation"],pages:"69–80"}
    ];
    await chapterRepository.saveTOC(bookId, habitsChapters);
  } else {
    await chapterRepository.saveTOC(bookId, []);
  }
  
  res.json({ success: true, message: `Reset index for book workspace "${bookId}" successfully.` });
}));

// AI Endpoint: Parse Index image upload or plain text
app.post('/api/book/index', asyncHandler(async (req, res) => {
  if (!aiClient && !groqClient) {
    return res.status(503).json({ error: 'AI features are disabled (no API keys configured).' });
  }

  const { image, images, text } = req.body;

  const PARSE_PROMPT = `You are a professional textbook parsing assistant.
Scan the provided index page / Table of Contents data (which may be text or image(s) representing consecutive pages).
Extract the chapters into a single chronological structured JSON list matching this schema:
[
  {
    "num": 1,
    "title": "Introduction to Probability",
    "color": "primary",
    "desc": "Short 1-2 sentence description of what the chapter covers based on the index subtopics.",
    "topics": ["Sample Spaces", "Events", "Axioms"],
    "pages": "1-30"
  }
]
Ensure the output is valid JSON. Do not wrap in markdown or add text outside of JSON. Return only the raw JSON.`;

  let rawText;

  if (text && text.trim().length > 0) {
    req.ctx.logger.log('Parsing index via plain text input...');
    // callAI handles Gemini → retry → Groq fallback automatically
    rawText = await callAI(
      [PARSE_PROMPT, `Raw Index Text Input:\n${text}`],
      { geminiModel: 'gemini-1.5-flash', groqModel: 'llama-3.3-70b-versatile', maxTokens: 4096 }
    );
  } else {
    let base64Images = [];
    if (Array.isArray(images)) {
      base64Images = images;
    } else if (image) {
      base64Images = [image];
    }

    if (base64Images.length === 0) {
      return res.status(400).json({ error: 'Either plain text or at least one base64 image is required.' });
    }

    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const count = await usageRepository.countActionsWithinInterval('image_index_parse', oneDayAgo);
    if (count >= 2) {
      return res.status(429).json({
        error: 'Daily image scanning limit reached (2/2). Please paste plain text of the Table of Contents instead, or try again in 24 hours to conserve API quota.'
      });
    }

    req.ctx.logger.log(`Parsing index via ${base64Images.length} image(s)...`);
    const imageParts = base64Images.map(img => base64ToGenerativePart(img));
    // Images require Gemini (Groq doesn't support vision) — callAI will retry on 503
    rawText = await callAI(
      [PARSE_PROMPT, ...imageParts],
      { geminiModel: 'gemini-1.5-flash', maxTokens: 4096 }
    );

    await usageRepository.logAction({ userId: req.ctx.userId, action: 'image_index_parse', timestamp: Date.now() });
  }

  let cleanedText = rawText.trim();
  if (cleanedText.startsWith('```')) {
    cleanedText = cleanedText.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
  }

  let newChapters;
  try {
    newChapters = JSON.parse(cleanedText);
  } catch {
    return res.status(422).json({ error: 'AI returned invalid JSON. Try rephrasing the text or uploading a clearer image.' });
  }

  if (!Array.isArray(newChapters) || newChapters.length === 0) {
    return res.status(422).json({ error: 'Failed to extract any chapters. Try uploading a clearer picture or pasting clear index text.' });
  }

  res.json({ success: true, message: `Parsed ${newChapters.length} chapters successfully!`, chapters: newChapters });
}));

// Endpoint to save final edited chapters list
app.post('/api/book/chapters/save', asyncHandler(async (req, res) => {
  const { chapters, book_id = 'ross_probability_statistics' } = req.body;
  if (!Array.isArray(chapters)) {
    return res.status(400).json({ error: 'An array of chapters is required' });
  }

  await chapterRepository.saveTOC(book_id, chapters);
  res.json({ success: true, message: `Successfully saved ${chapters.length} chapters!` });
}));

// Get all notes with their concepts for a book workspace
app.get('/api/notes', asyncHandler(async (req, res) => {
  const bookId = req.query.book_id || 'ross_probability_statistics';
  const notesRows = await noteRepository.getAllNotes(req.ctx.userId, bookId);
  const conceptsRows = await conceptRepository.getConceptsByBook(req.ctx.userId, bookId);

  // Group concepts by chapter
  const conceptsByChapter = {};
  conceptsRows.forEach(c => {
    if (!conceptsByChapter[c.chapterNum]) {
      conceptsByChapter[c.chapterNum] = [];
    }
    conceptsByChapter[c.chapterNum].push({
      id: c.id,
      title: c.title,
      info: c.info,
      keywords: c.keywords,
      interval: c.interval || 0,
      repetition: c.repetition || 0,
      easeFactor: c.easeFactor !== null && c.easeFactor !== undefined ? c.easeFactor : 2.5,
      nextReview: c.nextReview || 0,
      drawing: c.drawing || '',
      mastery: c.mastery || 0.0,
      parentId: c.parentId || null,
      aiExplanation: c.aiExplanation,
      chapterNum: c.chapterNum
    });
  });

  // Build the full store structure
  const notesStore = {};

  // 1. Initialize from Chapters TOC first
  try {
    const chaptersList = await chapterRepository.getTOC(bookId);
    chaptersList.forEach(ch => {
      notesStore[ch.num] = {
        formulas: '',
        insights: '',
        problems: '',
        drawing: '',
        concepts: conceptsByChapter[ch.num] || []
      };
    });
  } catch (tocErr) {
    console.error("Failed to pre-populate notesStore from TOC:", tocErr.message);
  }

  // 2. Populate notes content from Note rows
  notesRows.forEach(n => {
    if (!notesStore[n.chapterNum]) {
      notesStore[n.chapterNum] = {
        formulas: '',
        insights: '',
        problems: '',
        drawing: '',
        concepts: conceptsByChapter[n.chapterNum] || []
      };
    }
    notesStore[n.chapterNum].formulas = n.formulas || '';
    notesStore[n.chapterNum].insights = n.insights || '';
    notesStore[n.chapterNum].problems = n.problems || '';
    notesStore[n.chapterNum].drawing = n.drawing || '';
  });

  // 3. Guarantee any chapters that only have concepts but no notes or TOC entry are also covered
  Object.keys(conceptsByChapter).forEach(chNumStr => {
    const chNum = parseInt(chNumStr, 10);
    if (!notesStore[chNum]) {
      notesStore[chNum] = {
        formulas: '',
        insights: '',
        problems: '',
        drawing: '',
        concepts: conceptsByChapter[chNum]
      };
    }
  });

  res.json(notesStore);
}));

// Save notes and concepts for a chapter inside a book workspace (Transactional via Application Layer)
app.post('/api/notes/:chapterNum', asyncHandler(async (req, res) => {
  const chapterNum = parseInt(req.params.chapterNum, 10);
  const { formulas = '', insights = '', problems = '', drawing = '', concepts = [], book_id = 'ross_probability_statistics' } = req.body;

  if (isNaN(chapterNum)) {
    return res.status(400).json({ error: 'Invalid chapter number' });
  }

  // Delegate coordinating notes and concepts save atomically to the Application Service
  await knowledgeApplicationService.saveChapterNotesAndConcepts(
    req.ctx.userId,
    book_id,
    chapterNum,
    { formulas, insights, problems, drawing },
    concepts
  );

  res.json({ success: true, message: `Notes saved for chapter ${chapterNum} of book ${book_id}` });
}));

// AI Endpoint: Explain Formula / Concept
app.post('/api/ai/explain', asyncHandler(async (req, res) => {
  const { text, conceptId, mode = 'simple' } = req.body;
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'Text content is required' });
  }

  // Check if explanation is already cached in database
  if (conceptId) {
    try {
      const c = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
      if (c && c.aiExplanation) {
        req.ctx.logger.log(`💡 Serving cached AI explanation for concept: ${conceptId}`);
        return res.json({ explanation: c.aiExplanation });
      }
    } catch (dbErr) {
      console.warn('Failed to retrieve cached explanation:', dbErr.message);
    }
  }

  const prompt = `You are an expert statistics and probability professor. 
Explain the following concept or mathematical formula in detail:
"${text}"

Mode: ${mode === 'simple' ? 'Explain with simple analogies, intuitive descriptions, and real-world examples.' : 'Provide a rigorous mathematical derivation, proof steps, formal theorem definitions, and properties.'}

Make sure to format all equations in LaTeX using $$ for block equations and $ for inline equations. Maintain a premium, educational, and clean tone.`;

  let explanation = '';
  try {
    if (!aiClient) throw new Error('Gemini API client not initialized');
    const model = aiClient.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const result = await model.generateContent(prompt);
    explanation = result.response.text();

    // Cache the successful explanation
    if (conceptId) {
      try {
        const concept = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
        if (concept) {
          concept.aiExplanation = explanation;
          await conceptRepository.upsertConcept(req.ctx.userId, concept.bookId || 'ross_probability_statistics', concept);
        }
      } catch (dbErr) {
        console.warn('Failed to cache explanation to database:', dbErr.message);
      }
    }

    res.json({ explanation });
  } catch (err) {
    req.ctx.logger.warn('Gemini explain failed, falling back to Groq:', err.message);
    if (groqClient) {
      try {
        explanation = await groqChat(prompt, 'llama-3.1-8b-instant', 2048);

        // Cache the successful explanation
        if (conceptId) {
          try {
            const concept = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
            if (concept) {
              concept.aiExplanation = explanation;
              await conceptRepository.upsertConcept(req.ctx.userId, concept.bookId || 'ross_probability_statistics', concept);
            }
          } catch (dbErr) {
            console.warn('Failed to cache explanation to database:', dbErr.message);
          }
        }

        res.json({ explanation });
      } catch (groqErr) {
        res.status(500).json({ error: 'Failed to generate explanation. Both Gemini and Groq are unavailable.' });
      }
    } else {
      res.status(500).json({ error: 'Failed to generate explanation (Gemini rate-limited/unavailable and Groq not configured).' });
    }
  }
}));

// AI Endpoint: Generate Active Recall Flashcards
app.post('/api/ai/generate-flashcards', asyncHandler(async (req, res) => {
  const { chapterNum, formulas = '', insights = '', problems = '', book_id = 'ross_probability_statistics' } = req.body;

  if (!chapterNum) {
    return res.status(400).json({ error: 'Chapter number is required' });
  }

  const prompt = `You are a cognitive science expert who specializes in active recall and spaced repetition flashcard design.
Analyze the following notes written for a chapter in a textbook:
Formulas:
"${formulas}"
Insights:
"${insights}"
Problems:
"${problems}"

Generate a list of 3 to 6 high-quality flashcards (Question & Answer pairs) covering the most important formulas, rules, and proofs mentioned in these notes.
Your response MUST be in raw JSON format matching this schema:
[
  {
    "title": "Question/Formula definition prompt?",
    "info": "Detailed answer explaining the concept, proof, or variables in the equation.",
    "keywords": ["keyword1", "keyword2"]
  }
]
Do not wrap the JSON in markdown code blocks or add any other text outside the JSON. Return only the raw JSON.`;

  let cleanedText = '';
  try {
    if (!aiClient) throw new Error('Gemini API client not initialized');
    const model = aiClient.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const result = await model.generateContent(prompt);
    cleanedText = result.response.text().trim();
  } catch (err) {
    req.ctx.logger.warn('Gemini flashcard generation failed, falling back to Groq:', err.message);
    if (groqClient) {
      try {
        cleanedText = await groqChat(prompt, 'llama-3.1-8b-instant', 2048);
      } catch (groqErr) {
        return res.status(500).json({ error: 'Failed to generate flashcards. Both Gemini and Groq are unavailable.' });
      }
    } else {
      return res.status(500).json({ error: 'Failed to generate flashcards (Gemini rate-limited/unavailable and Groq not configured).' });
    }
  }

  try {
    if (cleanedText.startsWith('```')) {
      cleanedText = cleanedText.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
    }

    const cards = JSON.parse(cleanedText);

    // Save generated cards to database for this chapter
    const newCardsAdded = [];
    for (const card of cards) {
      const cardId = 'ai_card_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
      const newCard = {
        id: cardId,
        chapterNum,
        title: card.title,
        info: card.info,
        keywords: card.keywords || [],
        interval: 0,
        repetition: 0,
        easeFactor: 2.5,
        nextReview: 0
      };
      await conceptRepository.upsertConcept(req.ctx.userId, book_id, newCard);
      newCardsAdded.push(newCard);
    }

    res.json({ success: true, cards: newCardsAdded });
  } catch (err) {
    res.status(500).json({ error: 'Failed to parse generated active recall cards.' });
  }
}));

function calculateMastery(repetition, easeFactor) {
  if (repetition === 0) return 0.0;
  const baseMastery = 0.3 + 0.2 * (repetition - 1);
  const easeModifier = (easeFactor - 2.5) * 0.1;
  return Math.max(0.1, Math.min(1.0, baseMastery + easeModifier));
}

// Review Endpoint: Updates concept Spaced Repetition values using SM-2
app.post('/api/concepts/:id/review', asyncHandler(async (req, res) => {
  const conceptId = req.params.id;
  const { rating } = req.body; // 1 = Hard, 2 = Good, 3 = Easy

  if (!conceptId || ![1, 2, 3].includes(rating)) {
    return res.status(400).json({ error: 'Concept ID and valid rating (1, 2, or 3) are required' });
  }

  const concept = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
  if (!concept) {
    return res.status(404).json({ error: 'Concept not found' });
  }

  const oldMastery = concept.mastery || 0.0;
  let slipsCount = concept.slipsCount || 0;
  let guessesCount = concept.guessesCount || 0;

  if (rating === 1 && oldMastery >= 0.7) {
    slipsCount += 1;
  } else if (rating === 3 && oldMastery < 0.3) {
    guessesCount += 1;
  }

  let interval = concept.interval || 0;
  let repetition = concept.repetition || 0;
  let easeFactor = concept.easeFactor !== null && concept.easeFactor !== undefined ? concept.easeFactor : 2.5;

  if (rating === 1) {
    repetition = 0;
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (rating === 2) {
    repetition += 1;
    if (repetition === 1) {
      interval = 1;
    } else if (repetition === 2) {
      interval = 6;
    } else {
      interval = Math.ceil(interval * easeFactor);
    }
  } else {
    repetition += 1;
    if (repetition === 1) {
      interval = 3;
    } else if (repetition === 2) {
      interval = 8;
    } else {
      interval = Math.ceil(interval * easeFactor * 1.2);
    }
    easeFactor = Math.min(3.0, easeFactor + 0.15);
  }

  const nextReview = Date.now() + interval * 24 * 60 * 60 * 1000;
  const newMastery = calculateMastery(repetition, easeFactor);
  const delta = newMastery - oldMastery;

  concept.interval = interval;
  concept.repetition = repetition;
  concept.easeFactor = easeFactor;
  concept.nextReview = nextReview;
  concept.mastery = newMastery;
  concept.slipsCount = slipsCount;
  concept.guessesCount = guessesCount;

  await conceptRepository.upsertConcept(req.ctx.userId, concept.bookId || 'ross_probability_statistics', concept);

  // Update user masteryVelocity using exponential moving average
  const client = getPrismaClient();
  const user = await client.user.findUnique({ where: { id: req.ctx.userId } });
  if (user) {
    const nextVelocity = Number((user.masteryVelocity * 0.9 + delta * 0.1).toFixed(4));
    await client.user.update({
      where: { id: req.ctx.userId },
      data: { masteryVelocity: nextVelocity }
    });
  }

  res.json({
    success: true,
    conceptId,
    interval,
    repetition,
    easeFactor,
    nextReview,
    mastery: concept.mastery,
    slipsCount,
    guessesCount
  });
}));

// Active Recall LLM-as-a-Judge Evaluation Endpoint
app.post('/api/concepts/:id/evaluate', asyncHandler(async (req, res) => {
  const conceptId = req.params.id;
  const { userAnswer } = req.body;

  if (!conceptId) {
    return res.status(400).json({ error: 'Concept ID is required.' });
  }

  const concept = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
  if (!concept) {
    return res.status(404).json({ error: 'Concept card not found.' });
  }

  // Direct user attempt to FastAPI Coprocessor Evaluator Agent
  const coprocessorRes = await fetch('http://127.0.0.1:8000/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      concept_title: concept.title,
      reference_answer: concept.info,
      user_answer: userAnswer || ''
    })
  });

  if (!coprocessorRes.ok) {
    const errorText = await coprocessorRes.text();
    throw new Error(`Coprocessor evaluation failed: ${errorText}`);
  }

  const { rating, feedback } = await coprocessorRes.json();

  const oldMastery = concept.mastery || 0.0;
  let slipsCount = concept.slipsCount || 0;
  let guessesCount = concept.guessesCount || 0;

  if (rating === 1 && oldMastery >= 0.7) {
    slipsCount += 1;
  } else if (rating === 3 && oldMastery < 0.3) {
    guessesCount += 1;
  }

  // Compute spaced repetition updates using SM-2 algorithm based on AI rating
  let interval = concept.interval || 0;
  let repetition = concept.repetition || 0;
  let easeFactor = concept.easeFactor !== null && concept.easeFactor !== undefined ? concept.easeFactor : 2.5;

  if (rating === 1) {
    repetition = 0;
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (rating === 2) {
    repetition += 1;
    if (repetition === 1) {
      interval = 1;
    } else if (repetition === 2) {
      interval = 6;
    } else {
      interval = Math.ceil(interval * easeFactor);
    }
  } else {
    repetition += 1;
    if (repetition === 1) {
      interval = 3;
    } else if (repetition === 2) {
      interval = 8;
    } else {
      interval = Math.ceil(interval * easeFactor * 1.2);
    }
    easeFactor = Math.min(3.0, easeFactor + 0.15);
  }

  const nextReview = Date.now() + interval * 24 * 60 * 60 * 1000;
  const newMastery = calculateMastery(repetition, easeFactor);
  const delta = newMastery - oldMastery;

  concept.interval = interval;
  concept.repetition = repetition;
  concept.easeFactor = easeFactor;
  concept.nextReview = nextReview;
  concept.mastery = newMastery;
  concept.slipsCount = slipsCount;
  concept.guessesCount = guessesCount;

  await conceptRepository.upsertConcept(req.ctx.userId, concept.bookId || 'ross_probability_statistics', concept);

  // Update user masteryVelocity using exponential moving average
  const client = getPrismaClient();
  const user = await client.user.findUnique({ where: { id: req.ctx.userId } });
  if (user) {
    const nextVelocity = Number((user.masteryVelocity * 0.9 + delta * 0.1).toFixed(4));
    await client.user.update({
      where: { id: req.ctx.userId },
      data: { masteryVelocity: nextVelocity }
    });
  }

  res.json({
    success: true,
    rating,
    feedback,
    interval,
    repetition,
    easeFactor,
    nextReview,
    mastery: concept.mastery,
    slipsCount,
    guessesCount
  });
}));

// Student Learning Analytics Endpoint
app.get('/api/student/analytics', asyncHandler(async (req, res) => {
  const { book_id = 'ross_probability_statistics' } = req.query;
  const userId = req.ctx.userId;

  const concepts = await conceptRepository.getConceptsByBook(userId, book_id);

  const now = Date.now();
  const analyticsByChapter = {};
  let totalCards = 0;
  let masteredCount = 0;
  let queueSize = 0;

  concepts.forEach(c => {
    const ch = c.chapterNum || 1;
    if (!analyticsByChapter[ch]) {
      analyticsByChapter[ch] = {
        chapterNum: ch,
        totalCards: 0,
        masteredCards: 0,
        reviewQueueCount: 0,
        sumMastery: 0.0,
        avgMastery: 0.0
      };
    }

    const state = analyticsByChapter[ch];
    state.totalCards += 1;
    totalCards += 1;

    const mastery = c.mastery || 0.0;
    state.sumMastery += mastery;
    if (mastery >= 0.8) {
      state.masteredCards += 1;
      masteredCount += 1;
    }

    const isDue = c.nextReview > 0 && c.nextReview <= now;
    if (isDue) {
      state.reviewQueueCount += 1;
      queueSize += 1;
    }
  });

  const chaptersList = Object.values(analyticsByChapter).map(ch => {
    ch.avgMastery = ch.totalCards > 0 ? Number((ch.sumMastery / ch.totalCards).toFixed(2)) : 0.0;
    delete ch.sumMastery;
    return ch;
  });

  res.json({
    book_id,
    totalCards,
    masteredCount,
    masteryRate: totalCards > 0 ? Number((masteredCount / totalCards).toFixed(2)) : 0.0,
    reviewQueueSize: queueSize,
    chapters: chaptersList
  });
}));

// AI Coaching Insight Endpoint: Generates natural narrative mentor coaching briefings
app.get('/api/student/coaching-insight', asyncHandler(async (req, res) => {
  const { book_id = 'ross_probability_statistics' } = req.query;
  const userId = req.ctx.userId;
  const bookId = await resolveBookId(book_id);

  const client = getPrismaClient();
  const user = await client.user.findUnique({ where: { id: userId } });
  if (!user) {
    return res.status(404).json({ error: 'Student profile not found.' });
  }

  // Aggregate active recall data
  const states = await client.studentConceptState.findMany({
    where: { userId, concept: { bookId } }
  });

  let totalReviews = 0;
  let totalSlips = 0;
  let totalGuesses = 0;
  let sumMastery = 0;
  
  states.forEach(s => {
    totalSlips += s.slipsCount || 0;
    totalGuesses += s.guessesCount || 0;
    totalReviews += s.repetition || 0;
    sumMastery += s.mastery || 0;
  });

  const avgMastery = states.length > 0 ? (sumMastery / states.length) : 0;

  // Retrieve cognitive question history categorized by Bloom's Taxonomy
  const questionStats = await studentQuestionRepository.getBloomStatsForUserInBook(userId, bookId);
  const bloomSummary = questionStats.map(s => 
    `* ${s.category}: ${s._count.category} question(s) (Avg complexity: ${Number((s._avg.complexity || 0).toFixed(2))})`
  ).join('\n') || '* No questions logged yet.';

  const coachingPrompt = `
You are an expert academic coach and study mentor. Write a personalized, motivating coaching briefing for the student based on the following verified facts of their study workspace:

## Student Profile
- Name: ${user.name || 'Student'}
- Learning Style Tag: ${user.learningStyleTag || 'Concept Explorer'}
- Mastery Velocity (Relative progress trend): ${user.masteryVelocity.toFixed(4)}

## Active Recall Stats
- Concepts Reviewed: ${states.length}
- Total Active Recall Repetitions: ${totalReviews}
- Average Concept Mastery: ${(avgMastery * 100).toFixed(1)}%
- Total Careless Slips (High mastery but incorrect recall): ${totalSlips}
- Total Lucky Guesses (Low mastery but correct recall): ${totalGuesses}

## Cognitive Question Classification (Bloom's Taxonomy Distribution)
${bloomSummary}

---
Task:
Provide 2-3 short, highly actionable paragraphs of mentor-style narrative coaching.
- Ground your analysis in Bloom's Taxonomy levels of their questions (e.g. explain if they are stuck at "Apply" calculations vs "Understand" concepts).
- Discuss their relative mastery velocity and slip/guess patterns (e.g., if slips are high, warn them against rushing through familiar topics).
- Keep it highly professional, premium, encouraging, and clear. Avoid listing raw numbers directly in text unless explaining the trend. Use standard markdown.
`;

  let insight = "Ask some questions to the AI Tutor or review your concepts first to receive personalized coaching insights.";
  try {
    if (states.length > 0 || questionStats.length > 0) {
      insight = await callAI(coachingPrompt, {
        geminiModel: 'gemini-1.5-flash',
        maxTokens: 1024
      });
    }
  } catch (err) {
    console.error('Failed to generate coaching insights:', err.message);
    insight = "Coaching insight compilation failed due to AI provider limit. Please try again in a moment.";
  }

  res.json({
    insight,
    stats: {
      totalSlips,
      totalGuesses,
      masteryVelocity: user.masteryVelocity,
      learningStyleTag: user.learningStyleTag
    }
  });
}));

// Ingestion endpoint: receives raw textbook chapter text and sends to FastAPI Coprocessor (Decoupled)
app.post('/api/ai/ingest-chapter', asyncHandler(async (req, res) => {
  const { text, book_id, chapter_num } = req.body;
  if (!text || !book_id || !chapter_num) {
    return res.status(400).json({ error: 'Text content, Book ID, and Chapter Number are required.' });
  }
  
  const chNum = parseInt(chapter_num, 10);
  if (isNaN(chNum)) {
    return res.status(400).json({ error: 'Chapter Number must be an integer.' });
  }

  const resolvedBookId = await resolveBookId(book_id);
  if (!resolvedBookId) {
    return res.status(404).json({ error: 'Book workspace not found.' });
  }

  // 1. Invoke Python state graph to segment notes and generate edges
  const coprocessorRes = await fetch('http://127.0.0.1:8000/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      book_id: resolvedBookId,
      chapter_num: chNum
    })
  });

  if (!coprocessorRes.ok) {
    const errorText = await coprocessorRes.text();
    throw new Error(`Coprocessor error: ${errorText}`);
  }

  const result = await coprocessorRes.json();
  
  if (result.success) {
    // 2. Persist the returned payload into PostgreSQL in Node.js
    await knowledgeApplicationService.ingestChapterPayload(
      req.ctx.userId,
      resolvedBookId,
      chNum,
      result.payload
    );

    // 3. Dynamically index the new text chunks into the Coprocessor ChromaDB vector store
    try {
      const indexRes = await fetch('http://127.0.0.1:8000/index', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chunks: result.payload.chunks.map(ch => ({
            id: ch.id,
            book_id: resolvedBookId,
            chapter_num: chNum,
            chunk_type: ch.chunk_type,
            content: ch.content,
            tags: ch.tags
          }))
        })
      });
      if (!indexRes.ok) {
        const errorText = await indexRes.text();
        req.ctx.logger.error('Failed to index chunks into ChromaDB:', errorText);
      } else {
        req.ctx.logger.log(`Indexed ${result.chunks_count} chunks into ChromaDB vector store.`);
      }
    } catch (indexErr) {
      req.ctx.logger.error('ChromaDB indexing request failed:', indexErr.message);
    }

    res.json({ success: true, message: `Successfully ingested chapter ${chNum}!`, chunksCount: result.chunks_count });
  } else {
    res.status(500).json({ error: 'Ingestion failed.', details: result.errors });
  }
}));

// Graph data fetching endpoint
app.get('/api/graph/data', asyncHandler(async (req, res) => {
  const { book_id } = req.query;
  if (!book_id) return res.status(400).json({ error: 'Book ID is required' });
  const data = await graphService.getGraphData(req.ctx.userId, book_id);
  res.json(data);
}));

// Graph add edge endpoint
app.post('/api/graph/edges', asyncHandler(async (req, res) => {
  const { book_id, source_id, target_id, relation, status } = req.body;
  const edge = await graphService.addEdge({ book_id, source_id, target_id, relation, status });
  res.json({ success: true, edge });
}));

// Graph delete edge endpoint
app.delete('/api/graph/edges', asyncHandler(async (req, res) => {
  const { book_id, source_id, target_id, relation } = req.body;
  await graphService.removeEdge(book_id, source_id, target_id, relation);
  res.json({ success: true });
}));

// Q&A search endpoint: queries the Autonomous Knowledge Engine
app.post('/api/ai/query-knowledge-engine', asyncHandler(async (req, res) => {
  const { query: queryStr, book_id, chapter_num } = req.body;
  if (!queryStr || !book_id) {
    return res.status(400).json({ error: 'Query and Book ID are required.' });
  }

  const resolvedBookId = await resolveBookId(book_id);
  if (!resolvedBookId) {
    return res.status(404).json({ error: 'Book workspace not found.' });
  }
  
  const chNum = chapter_num ? parseInt(chapter_num, 10) : null;
  const result = await knowledgeService.query(req.ctx.userId, queryStr, resolvedBookId, chNum);

  // Dynamic Bloom's Taxonomy Classification
  let category = 'Understand';
  let complexity = 2.0;

  const classificationPrompt = `
You are an educational AI assistant. Analyze the following question asked by a student in a textbook learning workspace:
"${queryStr}"

Classify this question into exactly one of the six levels of Bloom's Taxonomy:
- Remember (Recalls facts, equations, terms directly)
- Understand (Explains concepts, interprets distributions)
- Apply (Uses formula to solve numeric problems or calculate values)
- Analyze (Compares concepts, critiques proofs, breaks down systems)
- Evaluate (Justifies decision, checks correctness of another claim)
- Create (Generates proof, design, or structures new context)

Also estimate the cognitive complexity level as a float between 1.0 (simplest Remember) and 6.0 (highest Create).

Respond ONLY with a valid JSON block containing:
{
  "category": "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create",
  "complexity": 2.5
}
`;

  try {
    const rawClassify = await callAI(classificationPrompt, {
      geminiModel: 'gemini-1.5-flash',
      maxTokens: 128
    });
    let cleaned = rawClassify.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
    }
    const parsed = JSON.parse(cleaned);
    if (['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'].includes(parsed.category)) {
      category = parsed.category;
    }
    if (typeof parsed.complexity === 'number') {
      complexity = parsed.complexity;
    }
  } catch (err) {
    console.warn('Failed to dynamically classify query Bloom level:', err.message);
  }

  // Log question to DB
  try {
    await studentQuestionRepository.logQuestion({
      userId: req.ctx.userId,
      bookId: resolvedBookId,
      chapterNum: chNum || 1,
      question: queryStr,
      answer: result.answer,
      category,
      complexity
    });

    // Recompute User learningStyleTag dynamically based on history
    const client = getPrismaClient();
    const stats = await studentQuestionRepository.getBloomStatsForUserInBook(req.ctx.userId, book_id);
    if (stats && stats.length > 0) {
      let maxCount = -1;
      let primaryCategory = 'Understand';
      stats.forEach(s => {
        if (s._count.category > maxCount) {
          maxCount = s._count.category;
          primaryCategory = s.category;
        }
      });

      const tagMap = {
        'Remember': 'Fact Memorizer',
        'Understand': 'Concept Explorer',
        'Apply': 'Problem Solver',
        'Analyze': 'Analytical Thinker',
        'Evaluate': 'Critical Evaluator',
        'Create': 'Creative Designer'
      };
      
      const learningStyleTag = tagMap[primaryCategory] || 'Concept Explorer';
      await client.user.update({
        where: { id: req.ctx.userId },
        data: { learningStyleTag }
      });
    }
  } catch (logErr) {
    console.error('Failed to log student question or update learningStyleTag:', logErr.message);
  }

  res.json({
    ...result,
    classification: {
      category,
      complexity
    }
  });
}));

// Global error handling middleware for DomainError translation
app.use((err, req, res, next) => {
  const logger = (req.ctx && req.ctx.logger) ? req.ctx.logger : console;

  if (err instanceof DomainError) {
    logger.warn(`Domain error occurred: ${err.message}`);
    return res.status(err.statusCode).json({ error: err.message });
  }
  logger.error(`Internal Server Error:`, err);
  res.status(500).json({ error: 'An unexpected internal server error occurred.' });
});

app.listen(PORT, async () => {
  console.log(`Ross Notes Server running on http://localhost:${PORT}`);
  
  const isOccupied = await checkPortOccupied(8000);
  if (isOccupied) {
    console.log('ℹ️ Port 8000 is occupied. Checking coprocessor health...');
    const healthy = await pollCoprocessorHealth(3, 200);
    if (healthy) {
      console.log('✅ Port 8000 contains a healthy running Coprocessor. Reusing existing process.');
      return;
    }
    console.warn('⚠️ Port 8000 occupied but unresponsive. Attempting to launch anyway...');
  }
  
  startFastAPICoprocessor();
  await pollCoprocessorHealth();
});
