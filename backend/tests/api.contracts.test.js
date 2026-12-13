import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { DomainError } from '../domain/exceptions/DomainError.js';
import { generateAccessToken } from '../infrastructure/security/auth.js';

const mockQueryRaw = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
const mockUserFindUnique = vi.fn().mockResolvedValue({
  id: 'user-1',
  email: 'koushik@noesis.ai',
  name: 'Koushik',
  learningStyleTag: 'Concept Explorer',
  masteryVelocity: 0.25
});
const mockUserUpdate = vi.fn().mockResolvedValue({});

vi.mock('../infrastructure/prisma/client.js', () => ({
  getPrismaClient: () => ({
    $queryRaw: mockQueryRaw,
    user: {
      findUnique: mockUserFindUnique,
      update: mockUserUpdate
    },
    book: {
      findFirst: vi.fn().mockResolvedValue({ id: 'demo-book-1' })
    },
    refreshToken: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({})
    }
  })
}));

vi.mock('../infrastructure/prisma/utils.js', async () => {
  const actual = await vi.importActual('../infrastructure/prisma/utils.js');
  return {
    ...actual,
    resolveBookId: vi.fn(async (slug) => (slug === 'missing_book' ? null : 'book-uuid-1'))
  };
});

import {
  createCorsMiddleware,
  cookieParserMiddleware,
  createAuthContextMiddleware,
  errorHandlerMiddleware
} from '../infrastructure/http/middleware.js';
import { createHealthRouter } from '../routes/health.js';
import { createAuthRouter } from '../routes/auth.js';
import { createBooksRouter } from '../routes/books.js';
import { createStudentRouter } from '../routes/student.js';
import { createAIRouter } from '../routes/ai.js';
import { createGraphRouter } from '../routes/graph.js';

function buildTestApp(overrides = {}) {
  const userRepository = {
    getUserById: vi.fn().mockResolvedValue({ id: 'user-1', email: 'koushik@noesis.ai', name: 'Koushik' }),
    createUser: vi.fn()
  };
  const bookRepository = {
    listAll: vi.fn().mockResolvedValue([
      { slug: 'ross_probability_statistics', title: 'Probability & Statistics', author: 'Sheldon Ross', domain: 'mathematics' }
    ]),
    createWorkspace: vi.fn().mockResolvedValue({}),
    getWorkspaceBySlug: vi.fn(async (slug) => (slug === 'missing' ? null : { id: 'book-uuid-1', slug })),
    deleteWorkspace: vi.fn().mockResolvedValue({})
  };
  const chapterRepository = {
    getTOC: vi.fn().mockResolvedValue([{ num: 1, title: 'Intro', color: 'primary', desc: '', topics: [], pages: '1-10' }]),
    saveTOC: vi.fn().mockResolvedValue({})
  };
  const noteRepository = { getAllNotes: vi.fn().mockResolvedValue([]) };
  const conceptRepository = {
    getConceptsByBook: vi.fn().mockResolvedValue([
      { id: 'c1', chapterNum: 1, title: 'Bayes Theorem', mastery: 0.9, nextReview: Date.now() + 100000, status: 'APPROVED' },
      { id: 'c2', chapterNum: 1, title: 'Conditional Prob', mastery: 0.3, nextReview: Date.now() - 5000, status: 'APPROVED' }
    ]),
    getConceptById: vi.fn(async (_uid, id) =>
      id === 'missing'
        ? null
        : { id, bookId: 'book-uuid-1', chapterNum: 1, title: 'Bayes Theorem', mastery: 0.0, interval: 0, repetition: 0, easeFactor: 2.5 }
    ),
    upsertConcept: vi.fn().mockResolvedValue({})
  };
  const activityTracker = { trackEvent: vi.fn().mockResolvedValue({}), startSession: vi.fn().mockResolvedValue({}), endSession: vi.fn().mockResolvedValue({}) };
  const knowledgeApplicationService = { saveChapterNotesAndConcepts: vi.fn().mockResolvedValue({}), ingestChapterPayload: vi.fn().mockResolvedValue({}) };
  const knowledgeService = { query: vi.fn().mockResolvedValue({ answer: 'P(A|B) = P(B|A)P(A)/P(B)', strategyUsed: 'hybrid', chunksRetrieved: [] }) };
  const graphService = { getGraphData: vi.fn().mockResolvedValue({ nodes: [], edges: [] }), addEdge: vi.fn(), removeEdge: vi.fn() };

  const app = express();
  app.use(createCorsMiddleware());
  app.use(express.json());
  app.use(cookieParserMiddleware);
  app.use(createAuthContextMiddleware({ userRepository }));

  app.use(createHealthRouter());
  app.use(createAuthRouter({ activityTracker, profileRecompiler: { schedule: vi.fn() } }));
  app.use(createBooksRouter({ bookRepository, chapterRepository, usageRepository: { countActionsWithinInterval: vi.fn(), logAction: vi.fn() } }));
  app.use(
    createStudentRouter({
      noteRepository,
      conceptRepository,
      chapterRepository,
      studentQuestionRepository: { logQuestion: vi.fn(), getBloomStatsForUserInBook: vi.fn().mockResolvedValue([]) },
      studentProfileRepository: { getProfile: vi.fn() },
      profileCompiler: { getCompiledProfile: vi.fn(), compile: vi.fn() },
      activityTracker,
      knowledgeApplicationService
    })
  );
  app.use(
    createAIRouter({
      conceptRepository,
      studentQuestionRepository: { logQuestion: vi.fn(), getBloomStatsForUserInBook: vi.fn().mockResolvedValue([]) },
      profileCompiler: { getCompiledProfile: vi.fn().mockResolvedValue('') },
      activityTracker,
      knowledgeService,
      knowledgeApplicationService
    })
  );
  app.use(createGraphRouter({ graphService }));

  if (overrides.extraRoute) overrides.extraRoute(app);
  app.use(errorHandlerMiddleware);

  return { app, mocks: { bookRepository, conceptRepository, knowledgeApplicationService } };
}

describe('Noesis Enterprise Backend HTTP Contracts', () => {
  let authCookie;

  beforeEach(() => {
    vi.clearAllMocks();
    mockQueryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const token = generateAccessToken({ id: 'user-1', email: 'koushik@noesis.ai', name: 'Koushik' });
    authCookie = `access_token=${token}`;
  });

  it('GET /api/health bypasses auth and reports DB status accurately', async () => {
    const { app } = buildTestApp();
    const okRes = await request(app).get('/api/health');
    expect(okRes.status).toBe(200);
    expect(okRes.body.status).toBe('ok');
    expect(okRes.body.checks.database).toBe('ok');

    mockQueryRaw.mockRejectedValueOnce(new Error('DB connection refused'));
    const failRes = await request(app).get('/api/health');
    expect(failRes.status).toBe(503);
    expect(failRes.body.status).toBe('degraded');
    expect(failRes.body.checks.database).toContain('error:');
  });

  it('rejects unauthenticated requests to protected endpoints with 401', async () => {
    const { app } = buildTestApp();
    const res1 = await request(app).get('/api/books');
    const res2 = await request(app).post('/api/notes/1').send({ formulas: 'x=1' });
    const res3 = await request(app).post('/api/ai/query-knowledge-engine').send({ query: 'test', book_id: 'b1' });

    expect(res1.status).toBe(401);
    expect(res2.status).toBe(401);
    expect(res3.status).toBe(401);
  });

  it('validates malformed inputs with 400/404 status codes', async () => {
    const { app } = buildTestApp();

    const rAuth = await request(app).post('/api/auth/register').send({ email: 'only@email.com' });
    expect(rAuth.status).toBe(400);

    const rBook = await request(app).post('/api/books').set('Cookie', authCookie).send({ id: 'only-id' });
    expect(rBook.status).toBe(400);

    const rDel = await request(app).delete('/api/books/missing').set('Cookie', authCookie);
    expect(rDel.status).toBe(404);

    const rNote = await request(app).post('/api/notes/not-a-num').set('Cookie', authCookie).send({});
    expect(rNote.status).toBe(400);

    const rReview = await request(app).post('/api/concepts/c1/review').set('Cookie', authCookie).send({ rating: 99 });
    expect(rReview.status).toBe(400);

    const rIngest = await request(app).post('/api/ai/ingest-chapter').set('Cookie', authCookie).send({ text: 'abc', book_id: 'b1', chapter_num: 'x' });
    expect(rIngest.status).toBe(400);

    const rTask = await request(app).get('/api/ai/ingest-status/nonexistent').set('Cookie', authCookie);
    expect(rTask.status).toBe(404);
  });

  it('handles authenticated session, books, notes save, concept review, and analytics end-to-end', async () => {
    const { app, mocks } = buildTestApp();

    const sessionRes = await request(app).get('/api/auth/session').set('Cookie', authCookie);
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body.email).toBe('koushik@noesis.ai');

    const booksRes = await request(app).get('/api/books').set('Cookie', authCookie);
    expect(booksRes.status).toBe(200);
    expect(booksRes.body).toHaveLength(1);
    expect(booksRes.body[0].id).toBe('ross_probability_statistics');

    const saveRes = await request(app)
      .post('/api/notes/1')
      .set('Cookie', authCookie)
      .send({ formulas: 'E[X]=np', insights: 'Binomial mean', book_id: 'ross_probability_statistics' });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.success).toBe(true);
    expect(mocks.knowledgeApplicationService.saveChapterNotesAndConcepts).toHaveBeenCalledWith(
      'user-1',
      'ross_probability_statistics',
      1,
      { formulas: 'E[X]=np', insights: 'Binomial mean', problems: '', drawing: '' },
      []
    );

    const reviewRes = await request(app)
      .post('/api/concepts/c1/review')
      .set('Cookie', authCookie)
      .send({ rating: 2 });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.interval).toBe(1);
    expect(reviewRes.body.repetition).toBe(1);
    expect(reviewRes.body.mastery).toBeCloseTo(0.3, 5);

    const analyticsRes = await request(app).get('/api/student/analytics?book_id=ross_probability_statistics').set('Cookie', authCookie);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.totalCards).toBe(2);
    expect(analyticsRes.body.masteredCount).toBe(1);
    expect(analyticsRes.body.masteryRate).toBe(0.5);
    expect(analyticsRes.body.reviewQueueSize).toBe(1);
  });

  it('translates DomainError into exact HTTP status codes via global errorHandlerMiddleware', async () => {
    const { app } = buildTestApp({
      extraRoute: (a) => {
        a.get('/api/test-domain-error', (_req, _res, next) => {
          next(new DomainError('Invalid graph edge cycle detected', 422));
        });
      }
    });

    const res = await request(app).get('/api/test-domain-error').set('Cookie', authCookie);
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('Invalid graph edge cycle detected');
  });

  it('POST /api/auth/demo logs in without prior auth and sets session cookies', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/demo');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.demo).toBe(true);
    expect(res.body.user.email).toBe('koushik@noesis.ai');
    const cookies = res.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.startsWith('access_token='))).toBe(true);
    expect(cookies.some((c) => c.startsWith('refresh_token='))).toBe(true);
  });
});
