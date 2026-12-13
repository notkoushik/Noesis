import { Router } from 'express';
import crypto from 'crypto';
import { getPrismaClient } from '../infrastructure/prisma/client.js';
import { resolveBookId } from '../infrastructure/prisma/utils.js';
import { asyncHandler } from '../infrastructure/http/asyncHandler.js';
import { callAI } from '../infrastructure/ai/aiClient.js';
import { getCoprocessorBaseUrl } from './student.js';

export function createAIRouter({
  conceptRepository,
  studentQuestionRepository,
  profileCompiler,
  activityTracker,
  knowledgeService,
  knowledgeApplicationService
}) {
  const router = Router();
  const ingestTasks = new Map();
  const coprocessorBase = getCoprocessorBaseUrl();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, task] of ingestTasks.entries()) {
      if (now - task.timestamp > 1800000) ingestTasks.delete(id);
    }
  }, 300000);
  cleanupTimer.unref?.();

  router.post(
    '/api/ai/explain',
    asyncHandler(async (req, res) => {
      const { text, conceptId, mode = 'simple' } = req.body || {};
      if (!text || !text.trim()) return res.status(400).json({ error: 'Text content is required' });

      let explainBookId = req.body?.book_id || 'ross_probability_statistics';
      let cachedConcept = null;

      if (conceptId) {
        cachedConcept = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
        if (cachedConcept?.bookId) explainBookId = cachedConcept.bookId;
        if (cachedConcept?.aiExplanation) {
          req.ctx.logger.log(`💡 Serving cached AI explanation for concept: ${conceptId}`);
          return res.json({ explanation: cachedConcept.aiExplanation });
        }
      }

      const explainProfile = await profileCompiler.getCompiledProfile(req.ctx.userId, explainBookId);
      activityTracker
        .trackEvent(req.ctx.userId, 'EXPLAIN_REQUEST', { conceptId, mode }, { bookId: explainBookId, conceptId, eventSubtype: `mode:${mode}` })
        .catch((err) => req.ctx.logger?.warn?.('Activity event failed:', err.message));

      const prompt = `You are an expert statistics and probability professor. 
Explain the following concept or mathematical formula in detail:
"${text}"

Mode: ${mode === 'simple' ? 'Explain with simple analogies, intuitive descriptions, and real-world examples.' : 'Provide a rigorous mathematical derivation, proof steps, formal theorem definitions, and properties.'}

${explainProfile ? `Student learning profile:\n${explainProfile}\n\nAdapt the explanation to this learner's current readiness and relevant prerequisite gaps.` : ''}

Make sure to format all equations in LaTeX using $$ for block equations and $ for inline equations. Maintain a premium, educational, and clean tone.`;

      const explanation = await callAI(prompt, {
        geminiModel: 'gemini-2.5-flash',
        groqModel: 'llama-3.1-8b-instant',
        maxTokens: 2048
      });

      if (conceptId && cachedConcept) {
        try {
          cachedConcept.aiExplanation = explanation;
          await conceptRepository.upsertConcept(req.ctx.userId, cachedConcept.bookId || 'ross_probability_statistics', cachedConcept);
        } catch (dbErr) {
          console.warn('Failed to cache explanation to database:', dbErr.message);
        }
      }

      res.json({ explanation });
    })
  );

  router.post(
    '/api/ai/generate-flashcards',
    asyncHandler(async (req, res) => {
      const { chapterNum, formulas = '', insights = '', problems = '', book_id = 'ross_probability_statistics' } = req.body || {};
      if (!chapterNum) return res.status(400).json({ error: 'Chapter number is required' });

      const flashcardProfile = await profileCompiler.getCompiledProfile(req.ctx.userId, book_id);
      const prompt = `You are an expert textbook assessment designer. Create retrieval-practice cards from the supplied notes.
Analyze the following notes written for a chapter in a textbook:
Formulas:
"${formulas}"
Insights:
"${insights}"
Problems:
"${problems}"

${flashcardProfile ? `Student learning profile:\n${flashcardProfile}\nPrioritize cards that directly strengthen the learner's weak areas and prerequisite gaps when supported by these notes.` : ''}

Generate 3 to 6 precise, answerable questions. Each question must test something the student can demonstrate from the notes.
Use a balanced mix of these question types when the notes support them:
- definition: define a term or state a rule
- explain: explain why a result is true or what a formula means
- compare: distinguish two related ideas
- apply: calculate or apply a rule to a concrete mini-example
- diagnose: identify and correct a common misconception or mistake
- derive: show the key steps of a derivation or proof

Avoid opinion prompts such as "What do you think?", "How important is ...?", or "What is your view?".
Avoid vague prompts such as "Explain this topic". Make every question specific and objectively gradable.
For apply questions, include all numbers and assumptions in the question. For derive questions, ask for a bounded set of steps.
Your response MUST be in raw JSON format matching this schema:
[
  {
    "title": "A specific, objectively answerable question?",
    "info": "Detailed answer explaining the concept, proof, or variables in the equation.",
    "keywords": ["keyword1", "keyword2"],
    "questionType": "definition|explain|compare|apply|diagnose|derive",
    "difficulty": "easy|medium|hard"
  }
]
Do not wrap the JSON in markdown code blocks or add any other text outside the JSON. Return only the raw JSON.`;

      let cleanedText = await callAI(prompt, {
        geminiModel: 'gemini-2.5-flash',
        groqModel: 'llama-3.1-8b-instant',
        maxTokens: 2048
      });

      if (cleanedText.startsWith('```')) {
        cleanedText = cleanedText.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
      }

      const cards = JSON.parse(cleanedText);
      if (!Array.isArray(cards)) throw new Error('Generated cards were not an array.');
      const allowedTypes = new Set(['definition', 'explain', 'compare', 'apply', 'diagnose', 'derive']);

      const newCardsAdded = [];
      for (const card of cards) {
        const newCard = {
          id: 'ai_card_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9),
          chapterNum,
          title: String(card.title || '').trim(),
          info: String(card.info || '').trim(),
          keywords: card.keywords || [],
          type: allowedTypes.has(card.questionType) ? card.questionType : 'explain',
          interval: 0,
          repetition: 0,
          easeFactor: 2.5,
          nextReview: 0
        };
        await conceptRepository.upsertConcept(req.ctx.userId, book_id, newCard);
        newCardsAdded.push(newCard);
      }

      activityTracker
        .trackEvent(req.ctx.userId, 'FLASHCARD_GEN', { cardsGenerated: newCardsAdded.length }, { bookId: book_id, chapterNum })
        .catch((err) => req.ctx.logger?.warn?.('Activity event failed:', err.message));

      res.json({ success: true, cards: newCardsAdded });
    })
  );

  router.post(
    '/api/ai/ingest-chapter',
    asyncHandler(async (req, res) => {
      const { text, book_id, chapter_num } = req.body || {};
      if (!text || !book_id || !chapter_num) {
        return res.status(400).json({ error: 'Text content, Book ID, and Chapter Number are required.' });
      }
      const chNum = parseInt(chapter_num, 10);
      if (isNaN(chNum)) return res.status(400).json({ error: 'Chapter Number must be an integer.' });

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found.' });

      const taskId = crypto.randomUUID();
      const userId = req.ctx.userId;
      const logger = req.ctx.logger || console;

      ingestTasks.set(taskId, { status: 'processing', progress: 10, message: 'Starting chapter ingestion...', timestamp: Date.now() });

      (async () => {
        try {
          ingestTasks.set(taskId, { status: 'processing', progress: 30, message: 'Segmenting chapter content via FastAPI Coprocessor...', timestamp: Date.now() });

          const coprocessorRes = await fetch(`${coprocessorBase}/ingest`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, book_id: resolvedBookId, chapter_num: chNum })
          });
          if (!coprocessorRes.ok) throw new Error(`Coprocessor error: ${await coprocessorRes.text()}`);

          const result = await coprocessorRes.json();
          if (!result.success) throw new Error(`Coprocessor ingestion failed: ${result.errors?.join(', ') || 'Unknown error'}`);

          ingestTasks.set(taskId, { status: 'processing', progress: 60, message: 'Persisting concepts and relationships to database...', timestamp: Date.now() });
          await knowledgeApplicationService.ingestChapterPayload(userId, resolvedBookId, chNum, result.payload);

          ingestTasks.set(taskId, { status: 'processing', progress: 80, message: 'Generating semantic vector embeddings and indexing...', timestamp: Date.now() });
          try {
            const indexRes = await fetch(`${coprocessorBase}/index`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chunks: result.payload.chunks.map((ch) => ({
                  id: ch.id,
                  book_id: resolvedBookId,
                  chapter_num: chNum,
                  chunk_type: ch.chunk_type,
                  content: ch.content,
                  tags: ch.tags
                }))
              })
            });
            if (!indexRes.ok) logger.error('Failed to index chunks into ChromaDB:', await indexRes.text());
            else logger.log(`Indexed ${result.chunks_count} chunks into ChromaDB vector store.`);
          } catch (indexErr) {
            logger.error('ChromaDB indexing request failed:', indexErr.message);
          }

          ingestTasks.set(taskId, {
            status: 'completed',
            progress: 100,
            message: `Successfully ingested chapter ${chNum}!`,
            chunksCount: result.chunks_count,
            timestamp: Date.now()
          });
        } catch (err) {
          logger.error(`Error during background ingestion for task ${taskId}:`, err.message);
          ingestTasks.set(taskId, { status: 'failed', progress: 100, message: `Ingestion failed: ${err.message}`, timestamp: Date.now() });
        }
      })();

      res.status(202).json({ success: true, taskId, status: 'processing', message: 'Chapter ingestion started in the background.' });
    })
  );

  router.get('/api/ai/ingest-status/:taskId', (req, res) => {
    const task = ingestTasks.get(req.params.taskId);
    if (!task) return res.status(404).json({ error: 'Ingestion task not found.' });
    res.json(task);
  });

  router.post(
    '/api/ai/query-knowledge-engine',
    asyncHandler(async (req, res) => {
      const { query: queryStr, book_id, chapter_num } = req.body || {};
      if (!queryStr || !book_id) return res.status(400).json({ error: 'Query and Book ID are required.' });

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found.' });

      const chNum = chapter_num ? parseInt(chapter_num, 10) : null;
      const result = await knowledgeService.query(req.ctx.userId, queryStr, resolvedBookId, chNum);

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
        let cleaned = (await callAI(classificationPrompt, { geminiModel: 'gemini-2.5-flash', maxTokens: 128 })).trim();
        if (cleaned.startsWith('```')) {
          cleaned = cleaned.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
        }
        const parsed = JSON.parse(cleaned);
        if (['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'].includes(parsed.category)) {
          category = parsed.category;
        }
        if (typeof parsed.complexity === 'number') complexity = parsed.complexity;
      } catch (err) {
        console.warn('Failed to dynamically classify query Bloom level:', err.message);
      }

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

        const client = getPrismaClient();
        const stats = await studentQuestionRepository.getBloomStatsForUserInBook(req.ctx.userId, resolvedBookId);
        if (stats && stats.length > 0) {
          let maxCount = -1;
          let primaryCategory = 'Understand';
          stats.forEach((s) => {
            if (s._count.category > maxCount) {
              maxCount = s._count.category;
              primaryCategory = s.category;
            }
          });
          const tagMap = {
            Remember: 'Fact Memorizer',
            Understand: 'Concept Explorer',
            Apply: 'Problem Solver',
            Analyze: 'Analytical Thinker',
            Evaluate: 'Critical Evaluator',
            Create: 'Creative Designer'
          };
          await client.user.update({
            where: { id: req.ctx.userId },
            data: { learningStyleTag: tagMap[primaryCategory] || 'Concept Explorer' }
          });
        }
      } catch (logErr) {
        console.error('Failed to log student question or update learningStyleTag:', logErr.message);
      }

      activityTracker
        .trackEvent(
          req.ctx.userId,
          'AI_QUESTION',
          {
            strategyUsed: result.strategyUsed,
            conceptsInvolved: (result.chunksRetrieved || []).slice(0, 8).map((item) => item.title).filter(Boolean),
            traversalPath: result.traversalPath || null
          },
          { bookId: resolvedBookId, chapterNum: chNum, eventSubtype: `bloom:${category}`, bloomCategory: category, complexity }
        )
        .catch((err) => req.ctx.logger?.warn?.('Activity event failed:', err.message));

      res.json({ ...result, classification: { category, complexity } });
    })
  );

  return router;
}
