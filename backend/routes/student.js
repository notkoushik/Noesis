import { Router } from 'express';
import { getPrismaClient } from '../infrastructure/prisma/client.js';
import { resolveBookId, toUUID } from '../infrastructure/prisma/utils.js';
import { asyncHandler } from '../infrastructure/http/asyncHandler.js';
import { callAI } from '../infrastructure/ai/aiClient.js';
import { applySpacedRepetitionReview } from '../domain/services/spacedRepetition.js';

export function getCoprocessorBaseUrl() {
  if (process.env.COPROCESSOR_URL) return process.env.COPROCESSOR_URL.replace(/\/+$/, '');
  return `http://127.0.0.1:${process.env.COPROCESSOR_PORT || '8000'}`;
}

export function createStudentRouter({
  noteRepository,
  conceptRepository,
  chapterRepository,
  studentQuestionRepository,
  studentProfileRepository,
  profileCompiler,
  activityTracker,
  knowledgeApplicationService
}) {
  const router = Router();
  const coprocessorBase = getCoprocessorBaseUrl();

  router.get(
    '/api/student/assignments',
    asyncHandler(async (req, res) => {
      const { book_id } = req.query;
      const userId = req.ctx.userId;
      if (!book_id) return res.status(400).json({ error: 'Book ID is required.' });

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found.' });

      const prisma = getPrismaClient();
      const assignments = await prisma.assignment.findMany({
        where: { bookId: resolvedBookId },
        orderBy: { createdAt: 'desc' }
      });

      const submissions = await prisma.assignmentSubmission.findMany({
        where: { userId, assignmentId: { in: assignments.map((a) => a.id) } }
      });
      const submissionsMap = new Map(submissions.map((s) => [s.assignmentId, s]));

      const list = assignments.map((a) => {
        const submission = submissionsMap.get(a.id);
        return {
          id: a.id,
          title: a.title,
          dueDate: a.dueDate,
          conceptIdsCount: JSON.parse(a.conceptIds || '[]').length,
          status: submission ? submission.status : 'PENDING',
          score: submission ? submission.score : null,
          submissionId: submission ? submission.id : null,
          gradeReport: submission && submission.gradeReport ? JSON.parse(submission.gradeReport) : null
        };
      });

      res.json({ success: true, assignments: list });
    })
  );

  router.get(
    '/api/student/assignments/:id',
    asyncHandler(async (req, res) => {
      const assignmentId = req.params.id;
      const prisma = getPrismaClient();
      const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId } });
      if (!assignment) return res.status(404).json({ error: 'Assignment not found.' });

      const conceptIds = JSON.parse(assignment.conceptIds || '[]');
      const concepts = await prisma.concept.findMany({
        where: { id: { in: conceptIds } },
        select: { id: true, title: true, info: true, aiExplanation: true }
      });

      res.json({
        success: true,
        assignment: { id: assignment.id, title: assignment.title, dueDate: assignment.dueDate, concepts }
      });
    })
  );

  router.post(
    '/api/student/assignments/:id/submit',
    asyncHandler(async (req, res) => {
      const assignmentId = req.params.id;
      const userId = req.ctx.userId;
      const { responses = {} } = req.body || {};

      const prisma = getPrismaClient();
      const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId } });
      if (!assignment) return res.status(404).json({ error: 'Assignment not found.' });

      const conceptIds = JSON.parse(assignment.conceptIds || '[]');
      const concepts = await prisma.concept.findMany({ where: { id: { in: conceptIds } } });

      const gradeReport = {};
      let totalRatingSum = 0;
      let gradedConceptsCount = 0;

      for (const concept of concepts) {
        const userAnswer = responses[concept.id] || '';
        let rating = 1;
        let feedback = 'Failed to retrieve AI grading report.';

        try {
          const coprocessorRes = await fetch(`${coprocessorBase}/evaluate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              concept_title: concept.title,
              reference_answer: concept.info,
              user_answer: userAnswer
            })
          });
          if (coprocessorRes.ok) {
            const result = await coprocessorRes.json();
            rating = result.rating || 1;
            feedback = result.feedback || '';
          }
        } catch (err) {
          console.error(`AI Evaluation failed for concept ${concept.title}:`, err.message);
        }

        gradeReport[concept.id] = {
          conceptTitle: concept.title,
          userAnswer,
          referenceAnswer: concept.info,
          rating,
          feedback
        };
        totalRatingSum += rating;
        gradedConceptsCount += 1;
      }

      let finalScore = 0.0;
      if (gradedConceptsCount > 0) {
        const avgRating = totalRatingSum / gradedConceptsCount;
        finalScore = Number((((avgRating - 1) / 2) * 100).toFixed(1));
      }

      const submission = await prisma.assignmentSubmission.upsert({
        where: { assignmentId_userId: { assignmentId, userId } },
        update: {
          responses: JSON.stringify(responses),
          gradeReport: JSON.stringify(gradeReport),
          score: finalScore,
          status: 'GRADED'
        },
        create: {
          assignmentId,
          userId,
          responses: JSON.stringify(responses),
          gradeReport: JSON.stringify(gradeReport),
          score: finalScore,
          status: 'GRADED'
        }
      });

      const weakConcepts = Object.values(gradeReport)
        .filter((detail) => detail.rating === 1)
        .map((detail) => detail.conceptTitle);
      activityTracker
        .trackEvent(userId, 'HOMEWORK_SUBMIT', { assignmentId, conceptsCount: concepts.length, score: finalScore, weakConcepts }, { bookId: assignment.bookId, chapterNum: null })
        .catch((err) => req.ctx.logger?.warn?.('Activity event failed:', err.message));

      res.json({
        success: true,
        message: 'Assignment submitted and graded successfully!',
        submission: { id: submission.id, score: submission.score, status: submission.status, gradeReport }
      });
    })
  );

  router.get(
    '/api/notes',
    asyncHandler(async (req, res) => {
      const bookId = req.query.book_id || 'ross_probability_statistics';
      const includePending = req.query.include_pending === 'true';
      const notesRows = await noteRepository.getAllNotes(req.ctx.userId, bookId);
      let conceptsRows = await conceptRepository.getConceptsByBook(req.ctx.userId, bookId);

      if (!includePending) conceptsRows = conceptsRows.filter((c) => c.status === 'APPROVED');

      const conceptsByChapter = {};
      conceptsRows.forEach((c) => {
        if (!conceptsByChapter[c.chapterNum]) conceptsByChapter[c.chapterNum] = [];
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

      const notesStore = {};
      try {
        const chaptersList = await chapterRepository.getTOC(bookId);
        chaptersList.forEach((ch) => {
          notesStore[ch.num] = {
            formulas: '',
            insights: '',
            problems: '',
            drawing: '',
            concepts: conceptsByChapter[ch.num] || []
          };
        });
      } catch (tocErr) {
        console.error('Failed to pre-populate notesStore from TOC:', tocErr.message);
      }

      notesRows.forEach((n) => {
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

      Object.keys(conceptsByChapter).forEach((chNumStr) => {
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
    })
  );

  router.post(
    '/api/notes/:chapterNum',
    asyncHandler(async (req, res) => {
      const chapterNum = parseInt(req.params.chapterNum, 10);
      const {
        formulas = '',
        insights = '',
        problems = '',
        drawing = '',
        concepts = [],
        book_id = 'ross_probability_statistics'
      } = req.body || {};

      if (isNaN(chapterNum)) return res.status(400).json({ error: 'Invalid chapter number' });

      await knowledgeApplicationService.saveChapterNotesAndConcepts(
        req.ctx.userId,
        book_id,
        chapterNum,
        { formulas, insights, problems, drawing },
        concepts
      );

      activityTracker
        .trackEvent(
          req.ctx.userId,
          'NOTE_EDIT',
          {
            fieldsEdited: ['formulas', 'insights', 'problems', 'drawing'].filter((f) => ({ formulas, insights, problems, drawing })[f].trim()),
            contentLength: formulas.length + insights.length + problems.length + drawing.length,
            conceptsCount: concepts.length
          },
          { bookId: book_id, chapterNum }
        )
        .catch((err) => req.ctx.logger?.warn?.('Activity event failed:', err.message));

      res.json({ success: true, message: `Notes saved for chapter ${chapterNum} of book ${book_id}` });
    })
  );

  router.post(
    '/api/concepts/:id/review',
    asyncHandler(async (req, res) => {
      const conceptId = req.params.id;
      const { rating } = req.body || {};
      if (!conceptId || ![1, 2, 3].includes(rating)) {
        return res.status(400).json({ error: 'Concept ID and valid rating (1, 2, or 3) are required' });
      }

      const concept = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
      if (!concept) return res.status(404).json({ error: 'Concept not found' });

      const reviewResult = await applySpacedRepetitionReview({
        concept,
        rating,
        userId: req.ctx.userId,
        conceptRepository
      });

      activityTracker
        .trackEvent(
          req.ctx.userId,
          'CONCEPT_REVIEW',
          {
            conceptTitle: concept.title,
            rating,
            oldMastery: reviewResult.oldMastery,
            newMastery: reviewResult.newMastery,
            slipDetected: reviewResult.slipDetected,
            guessDetected: reviewResult.guessDetected
          },
          {
            bookId: concept.bookId || 'ross_probability_statistics',
            conceptId,
            chapterNum: concept.chapterNum,
            eventSubtype: `rating:${rating}`
          }
        )
        .catch((err) => req.ctx.logger?.warn?.('Activity event failed:', err.message));

      res.json({
        success: true,
        conceptId,
        interval: reviewResult.interval,
        repetition: reviewResult.repetition,
        easeFactor: reviewResult.easeFactor,
        nextReview: reviewResult.nextReview,
        mastery: reviewResult.mastery,
        slipsCount: reviewResult.slipsCount,
        guessesCount: reviewResult.guessesCount
      });
    })
  );

  router.post(
    '/api/concepts/:id/evaluate',
    asyncHandler(async (req, res) => {
      const conceptId = req.params.id;
      const { userAnswer } = req.body || {};
      if (!conceptId) return res.status(400).json({ error: 'Concept ID is required.' });

      const concept = await conceptRepository.getConceptById(req.ctx.userId, conceptId);
      if (!concept) return res.status(404).json({ error: 'Concept card not found.' });

      let prerequisites = [];
      try {
        const client = getPrismaClient();
        const conceptUuid = toUUID(conceptId);
        const prerequisiteEdges = await client.edge.findMany({
          where: { sourceId: conceptUuid, relation: { in: ['depends_on', 'uses', 'belongs_to'] } },
          include: { target: { include: { studentStates: { where: { userId: req.ctx.userId } } } } }
        });

        prerequisites = prerequisiteEdges.map((edge) => ({
          title: edge.target.title,
          mastery: edge.target.studentStates?.[0] ? edge.target.studentStates[0].mastery : -1.0
        }));
      } catch (err) {
        console.error(`⚠️ Failed to retrieve prerequisites for GraphRAG: ${err.message}`);
      }

      const coprocessorRes = await fetch(`${coprocessorBase}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept_title: concept.title,
          reference_answer: concept.info,
          user_answer: userAnswer || '',
          prerequisites
        })
      });

      if (!coprocessorRes.ok) {
        const errorText = await coprocessorRes.text();
        throw new Error(`Coprocessor evaluation failed: ${errorText}`);
      }

      const { rating, feedback } = await coprocessorRes.json();

      const reviewResult = await applySpacedRepetitionReview({
        concept,
        rating,
        userId: req.ctx.userId,
        conceptRepository
      });

      try {
        await studentQuestionRepository.logQuestion({
          userId: req.ctx.userId,
          bookId: concept.bookId || 'ross_probability_statistics',
          chapterNum: concept.chapterNum || 1,
          question: concept.title || 'Active recall card',
          answer: userAnswer || '',
          category: 'Active Recall',
          complexity: Number(rating)
        });
      } catch (historyError) {
        req.ctx.logger?.warn?.('Review mastery saved, but recall history could not be persisted:', historyError.message);
      }

      activityTracker
        .trackEvent(
          req.ctx.userId,
          'ACTIVE_RECALL',
          {
            conceptTitle: concept.title,
            rating,
            oldMastery: reviewResult.oldMastery,
            newMastery: reviewResult.newMastery,
            prerequisites: prerequisites.map((item) => item.title),
            slipDetected: reviewResult.slipDetected,
            guessDetected: reviewResult.guessDetected
          },
          {
            bookId: concept.bookId || 'ross_probability_statistics',
            conceptId,
            chapterNum: concept.chapterNum,
            eventSubtype: `rating:${rating}`,
            complexity: Number(rating)
          }
        )
        .catch((err) => req.ctx.logger?.warn?.('Activity event failed:', err.message));

      res.json({
        success: true,
        answerSaved: true,
        rating,
        feedback,
        interval: reviewResult.interval,
        repetition: reviewResult.repetition,
        easeFactor: reviewResult.easeFactor,
        nextReview: reviewResult.nextReview,
        mastery: reviewResult.mastery,
        slipsCount: reviewResult.slipsCount,
        guessesCount: reviewResult.guessesCount
      });
    })
  );

  router.get(
    '/api/student/analytics',
    asyncHandler(async (req, res) => {
      const { book_id = 'ross_probability_statistics' } = req.query;
      const concepts = await conceptRepository.getConceptsByBook(req.ctx.userId, book_id);

      const now = Date.now();
      const analyticsByChapter = {};
      let totalCards = 0;
      let masteredCount = 0;
      let queueSize = 0;

      concepts.forEach((c) => {
        const ch = c.chapterNum || 1;
        if (!analyticsByChapter[ch]) {
          analyticsByChapter[ch] = { chapterNum: ch, totalCards: 0, masteredCards: 0, reviewQueueCount: 0, sumMastery: 0.0, avgMastery: 0.0 };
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
        if (c.nextReview > 0 && c.nextReview <= now) {
          state.reviewQueueCount += 1;
          queueSize += 1;
        }
      });

      const chaptersList = Object.values(analyticsByChapter).map((ch) => {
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
    })
  );

  router.get(
    '/api/student/profile',
    asyncHandler(async (req, res) => {
      const { book_id = 'ross_probability_statistics', refresh = 'false' } = req.query;
      const userId = req.ctx.userId;
      const bookId = await resolveBookId(book_id);
      if (!bookId) return res.status(404).json({ error: 'Book workspace not found.' });

      let profile = await studentProfileRepository.getProfile(userId, bookId);
      if (!profile || refresh === 'true') profile = await profileCompiler.compile(userId, bookId);

      res.json({
        success: true,
        profileMarkdown: profile.profileMarkdown,
        cognitiveMetrics: JSON.parse(profile.cognitiveMetrics || '{}'),
        learningPatterns: JSON.parse(profile.learningPatterns || '{}'),
        errorPatterns: JSON.parse(profile.errorPatterns || '{}'),
        strengthWeaknessMap: JSON.parse(profile.strengthWeaknessMap || '{}'),
        version: profile.version,
        lastCompiledAt: profile.lastCompiledAt
      });
    })
  );

  router.get(
    '/api/student/coaching-insight',
    asyncHandler(async (req, res) => {
      const { book_id = 'ross_probability_statistics' } = req.query;
      const userId = req.ctx.userId;
      const bookId = await resolveBookId(book_id);

      const client = getPrismaClient();
      const user = await client.user.findUnique({ where: { id: userId } });
      if (!user) return res.status(404).json({ error: 'Student profile not found.' });

      let compiledProfile = await profileCompiler.getCompiledProfile(userId, bookId);
      if (!compiledProfile) {
        const profile = await profileCompiler.compile(userId, bookId);
        compiledProfile = profile.profileMarkdown;
      }

      const states = await client.studentConceptState.findMany({ where: { userId, concept: { bookId } } });
      let totalReviews = 0;
      let totalSlips = 0;
      let totalGuesses = 0;
      let sumMastery = 0;

      states.forEach((s) => {
        totalSlips += s.slipsCount || 0;
        totalGuesses += s.guessesCount || 0;
        totalReviews += s.repetition || 0;
        sumMastery += s.mastery || 0;
      });

      const avgMastery = states.length > 0 ? sumMastery / states.length : 0;
      const questionStats = await studentQuestionRepository.getBloomStatsForUserInBook(userId, bookId);
      const bloomSummary =
        questionStats
          .map((s) => `* ${s.category}: ${s._count.category} question(s) (Avg complexity: ${Number((s._avg.complexity || 0).toFixed(2))})`)
          .join('\n') || '* No questions logged yet.';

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

## Compiled Student Learning Profile
${compiledProfile}

---
Task:
Provide 2-3 short, highly actionable paragraphs of mentor-style narrative coaching.
- Ground your analysis in Bloom's Taxonomy levels of their questions (e.g. explain if they are stuck at "Apply" calculations vs "Understand" concepts).
- Discuss their relative mastery velocity and slip/guess patterns (e.g., if slips are high, warn them against rushing through familiar topics).
- Keep it highly professional, premium, encouraging, and clear. Avoid listing raw numbers directly in text unless explaining the trend. Use standard markdown.
- Treat the compiled profile as the primary source of personalization and do not characterize this as an IQ measurement.
`;

      let insight = 'Ask some questions to the AI Tutor or review your concepts first to receive personalized coaching insights.';
      try {
        if (states.length > 0 || questionStats.length > 0) {
          insight = await callAI(coachingPrompt, { geminiModel: 'gemini-2.5-flash', maxTokens: 1024 });
        }
      } catch (err) {
        console.error('Failed to generate coaching insights:', err.message);
        insight = 'Coaching insight compilation failed due to AI provider limit. Please try again in a moment.';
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
    })
  );

  return router;
}
