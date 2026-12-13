import { Router } from 'express';
import { getPrismaClient } from '../infrastructure/prisma/client.js';
import { resolveBookId } from '../infrastructure/prisma/utils.js';
import { asyncHandler } from '../infrastructure/http/asyncHandler.js';

export function createTutorRouter() {
  const router = Router();

  router.get(
    '/api/tutor/concepts',
    asyncHandler(async (req, res) => {
      const { book_id, chapter_num, status } = req.query;
      if (!book_id) return res.status(400).json({ error: 'Book ID is required' });

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found' });

      const prisma = getPrismaClient();
      const whereClause = { bookId: resolvedBookId };
      if (chapter_num) whereClause.chapterNum = parseInt(chapter_num, 10);
      if (status) whereClause.status = status;

      const concepts = await prisma.concept.findMany({
        where: whereClause,
        orderBy: { createdAt: 'asc' }
      });

      res.json({ success: true, concepts });
    })
  );

  router.post(
    '/api/tutor/concepts/update',
    asyncHandler(async (req, res) => {
      const { id, title, info, keywords, aiExplanation, type, status } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Concept ID is required' });

      const prisma = getPrismaClient();
      const updateData = {};
      if (title !== undefined) updateData.title = title;
      if (info !== undefined) updateData.info = info;
      if (keywords !== undefined) {
        updateData.keywords = typeof keywords === 'string' ? keywords : JSON.stringify(keywords);
      }
      if (aiExplanation !== undefined) updateData.aiExplanation = aiExplanation;
      if (type !== undefined) updateData.type = type;
      if (status !== undefined) updateData.status = status;

      const concept = await prisma.concept.update({
        where: { id },
        data: updateData
      });

      res.json({ success: true, message: 'Concept updated successfully', concept });
    })
  );

  router.post(
    '/api/tutor/concepts/approve',
    asyncHandler(async (req, res) => {
      const { ids } = req.body || {};
      if (!Array.isArray(ids)) return res.status(400).json({ error: 'An array of concept IDs is required' });

      const prisma = getPrismaClient();
      const result = await prisma.concept.updateMany({
        where: { id: { in: ids } },
        data: { status: 'APPROVED' }
      });

      res.json({ success: true, message: `Successfully approved ${result.count} concepts!`, count: result.count });
    })
  );

  router.get(
    '/api/tutor/edges',
    asyncHandler(async (req, res) => {
      const { book_id } = req.query;
      if (!book_id) return res.status(400).json({ error: 'Book ID is required' });

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found' });

      const prisma = getPrismaClient();
      const edges = await prisma.edge.findMany({
        where: { bookId: resolvedBookId },
        include: {
          source: { select: { id: true, title: true } },
          target: { select: { id: true, title: true } }
        }
      });

      res.json({ success: true, edges });
    })
  );

  router.post(
    '/api/tutor/edges/create',
    asyncHandler(async (req, res) => {
      const { book_id, source_id, target_id, relation = 'PREREQUISITE' } = req.body || {};
      if (!book_id || !source_id || !target_id) {
        return res.status(400).json({ error: 'Book ID, Source ID, and Target ID are required' });
      }

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found' });

      const prisma = getPrismaClient();
      const edge = await prisma.edge.upsert({
        where: {
          bookId_sourceId_targetId_relation: {
            bookId: resolvedBookId,
            sourceId: source_id,
            targetId: target_id,
            relation
          }
        },
        update: { status: 'APPROVED' },
        create: {
          bookId: resolvedBookId,
          sourceId: source_id,
          targetId: target_id,
          relation,
          status: 'APPROVED'
        }
      });

      res.json({ success: true, message: 'Prerequisite edge linked successfully', edge });
    })
  );

  router.post(
    '/api/tutor/edges/delete',
    asyncHandler(async (req, res) => {
      const { id } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Edge ID is required' });

      const prisma = getPrismaClient();
      await prisma.edge.delete({ where: { id } });

      res.json({ success: true, message: 'Prerequisite edge unlinked successfully' });
    })
  );

  router.post(
    '/api/tutor/publish',
    asyncHandler(async (req, res) => {
      const { book_id, chapter_num } = req.body || {};
      if (!book_id || !chapter_num) {
        return res.status(400).json({ error: 'Book ID and Chapter Number are required' });
      }

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found' });

      const prisma = getPrismaClient();
      const chNum = parseInt(chapter_num, 10);

      const conceptRes = await prisma.concept.updateMany({
        where: { bookId: resolvedBookId, chapterNum: chNum },
        data: { status: 'APPROVED' }
      });

      const concepts = await prisma.concept.findMany({
        where: { bookId: resolvedBookId, chapterNum: chNum },
        select: { id: true }
      });
      const conceptIds = concepts.map((c) => c.id);

      const edgeRes = await prisma.edge.updateMany({
        where: {
          bookId: resolvedBookId,
          OR: [{ sourceId: { in: conceptIds } }, { targetId: { in: conceptIds } }]
        },
        data: { status: 'APPROVED' }
      });

      res.json({
        success: true,
        message: `Published chapter ${chNum} successfully!`,
        conceptsCount: conceptRes.count,
        edgesCount: edgeRes.count
      });
    })
  );

  router.get(
    '/api/tutor/class-analytics',
    asyncHandler(async (req, res) => {
      const { book_id, chapter_num, struggle_threshold = 0.3 } = req.query;
      if (!book_id) return res.status(400).json({ error: 'Book ID is required' });

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found' });

      const prisma = getPrismaClient();
      const threshold = parseFloat(struggle_threshold);

      const conceptWhere = { bookId: resolvedBookId, status: 'APPROVED' };
      if (chapter_num) conceptWhere.chapterNum = parseInt(chapter_num, 10);

      const concepts = await prisma.concept.findMany({
        where: conceptWhere,
        select: {
          id: true,
          title: true,
          chapterNum: true,
          type: true,
          studentStates: {
            select: {
              userId: true,
              mastery: true,
              slipsCount: true,
              guessesCount: true,
              easeFactor: true,
              repetition: true
            }
          }
        },
        orderBy: { createdAt: 'asc' }
      });

      const edges = await prisma.edge.findMany({
        where: { bookId: resolvedBookId, status: 'APPROVED' },
        select: {
          sourceId: true,
          targetId: true,
          relation: true,
          source: { select: { id: true, title: true, chapterNum: true } },
          target: { select: { id: true, title: true, chapterNum: true } }
        }
      });

      const prerequisiteMap = {};
      edges.forEach((e) => {
        if (!prerequisiteMap[e.targetId]) prerequisiteMap[e.targetId] = [];
        prerequisiteMap[e.targetId].push({
          id: e.sourceId,
          title: e.source.title,
          chapterNum: e.source.chapterNum
        });
      });

      const conceptMetrics = concepts.map((c) => {
        const states = c.studentStates;
        const enrolledStudents = states.length;
        if (enrolledStudents === 0) {
          return {
            id: c.id,
            title: c.title,
            chapterNum: c.chapterNum,
            type: c.type,
            enrolledStudents: 0,
            avgMastery: 0,
            totalSlips: 0,
            totalGuesses: 0,
            avgEaseFactor: 2.5,
            strugglingPct: 0,
            heatLevel: 'cold',
            prerequisites: prerequisiteMap[c.id] || []
          };
        }

        const sumMastery = states.reduce((acc, s) => acc + s.mastery, 0);
        const sumSlips = states.reduce((acc, s) => acc + s.slipsCount, 0);
        const sumGuesses = states.reduce((acc, s) => acc + s.guessesCount, 0);
        const sumEase = states.reduce((acc, s) => acc + s.easeFactor, 0);
        const strugglingStudents = states.filter((s) => s.mastery < threshold).length;

        const avgMastery = sumMastery / enrolledStudents;
        const strugglingPct = strugglingStudents / enrolledStudents;

        let heatLevel = 'cold';
        if (avgMastery < 0.2 || strugglingPct >= 0.8) heatLevel = 'critical';
        else if (avgMastery < 0.4 || strugglingPct >= 0.5) heatLevel = 'hot';
        else if (avgMastery < 0.6 || strugglingPct >= 0.3) heatLevel = 'warm';

        return {
          id: c.id,
          title: c.title,
          chapterNum: c.chapterNum,
          type: c.type,
          enrolledStudents,
          avgMastery: Number(avgMastery.toFixed(3)),
          totalSlips: sumSlips,
          totalGuesses: sumGuesses,
          avgEaseFactor: Number((sumEase / enrolledStudents).toFixed(2)),
          strugglingPct: Number(strugglingPct.toFixed(2)),
          heatLevel,
          prerequisites: prerequisiteMap[c.id] || []
        };
      });

      const heatOrder = { critical: 0, hot: 1, warm: 2, cold: 3 };
      conceptMetrics.sort((a, b) => {
        if (heatOrder[a.heatLevel] !== heatOrder[b.heatLevel]) {
          return heatOrder[a.heatLevel] - heatOrder[b.heatLevel];
        }
        return a.avgMastery - b.avgMastery;
      });

      const suggestions = [];
      conceptMetrics.forEach((cm) => {
        if (cm.strugglingPct >= 0.8 && cm.enrolledStudents > 0) {
          const prereqs = cm.prerequisites;
          suggestions.push({
            severity: 'critical',
            conceptTitle: cm.title,
            chapterNum: cm.chapterNum,
            strugglingPct: cm.strugglingPct,
            message:
              prereqs.length > 0
                ? `${Math.round(cm.strugglingPct * 100)}% of students are struggling with "${cm.title}". Consider revisiting prerequisite${prereqs.length > 1 ? 's' : ''}: ${prereqs.map((p) => `"${p.title}" (Ch ${p.chapterNum})`).join(', ')}.`
                : `${Math.round(cm.strugglingPct * 100)}% of students are struggling with "${cm.title}". This concept has no mapped prerequisites -- consider adding foundational links or dedicating extra lecture time.`
          });
        } else if (cm.strugglingPct >= 0.5 && cm.enrolledStudents > 0) {
          suggestions.push({
            severity: 'warning',
            conceptTitle: cm.title,
            chapterNum: cm.chapterNum,
            strugglingPct: cm.strugglingPct,
            message: `${Math.round(cm.strugglingPct * 100)}% of students have low mastery on "${cm.title}" (avg ${(cm.avgMastery * 100).toFixed(0)}%). Consider supplementary exercises or office-hour focus sessions.`
          });
        }

        if (cm.totalSlips >= 5 && cm.enrolledStudents > 0) {
          const avgSlips = (cm.totalSlips / cm.enrolledStudents).toFixed(1);
          if (avgSlips >= 2) {
            suggestions.push({
              severity: 'slip-alert',
              conceptTitle: cm.title,
              chapterNum: cm.chapterNum,
              avgSlipsPerStudent: Number(avgSlips),
              message: `"${cm.title}" has an unusually high slip rate (avg ${avgSlips} slips/student). Students may be confusing this with similar concepts -- consider adding disambiguation flashcards.`
            });
          }
        }
      });

      const chapterAggregates = {};
      conceptMetrics.forEach((cm) => {
        const ch = cm.chapterNum;
        if (!chapterAggregates[ch]) {
          chapterAggregates[ch] = {
            chapterNum: ch,
            totalConcepts: 0,
            criticalConcepts: 0,
            hotConcepts: 0,
            warmConcepts: 0,
            coldConcepts: 0,
            avgMasterySum: 0,
            totalSlips: 0,
            totalEnrolled: 0
          };
        }
        const agg = chapterAggregates[ch];
        agg.totalConcepts += 1;
        agg[`${cm.heatLevel}Concepts`] += 1;
        agg.avgMasterySum += cm.avgMastery;
        agg.totalSlips += cm.totalSlips;
        agg.totalEnrolled = Math.max(agg.totalEnrolled, cm.enrolledStudents);
      });

      const chapterSummaries = Object.values(chapterAggregates)
        .map((agg) => ({
          chapterNum: agg.chapterNum,
          totalConcepts: agg.totalConcepts,
          criticalConcepts: agg.criticalConcepts,
          hotConcepts: agg.hotConcepts,
          warmConcepts: agg.warmConcepts,
          coldConcepts: agg.coldConcepts,
          avgChapterMastery: agg.totalConcepts > 0 ? Number((agg.avgMasterySum / agg.totalConcepts).toFixed(3)) : 0,
          totalSlips: agg.totalSlips,
          enrolledStudents: agg.totalEnrolled
        }))
        .sort((a, b) => a.chapterNum - b.chapterNum);

      res.json({
        success: true,
        bookId: resolvedBookId,
        totalConcepts: conceptMetrics.length,
        totalStudentsTracked: [...new Set(concepts.flatMap((c) => c.studentStates.map((s) => s.userId)))].length,
        conceptHeatmap: conceptMetrics,
        chapterSummaries,
        curriculumSuggestions: suggestions
      });
    })
  );

  router.post(
    '/api/tutor/assignments',
    asyncHandler(async (req, res) => {
      const { title, bookId, conceptIds, dueDate } = req.body || {};
      if (!title || !bookId || !Array.isArray(conceptIds) || conceptIds.length === 0) {
        return res.status(400).json({ error: 'Title, Book ID, and a non-empty array of concept IDs are required.' });
      }

      const resolvedBookId = await resolveBookId(bookId);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found.' });

      const prisma = getPrismaClient();
      const assignment = await prisma.assignment.create({
        data: {
          title,
          bookId: resolvedBookId,
          conceptIds: JSON.stringify(conceptIds),
          dueDate: dueDate ? new Date(dueDate) : null
        }
      });

      res.json({ success: true, message: 'Assignment created successfully!', assignment });
    })
  );

  router.get(
    '/api/tutor/assignments',
    asyncHandler(async (req, res) => {
      const { book_id } = req.query;
      if (!book_id) return res.status(400).json({ error: 'Book ID is required.' });

      const resolvedBookId = await resolveBookId(book_id);
      if (!resolvedBookId) return res.status(404).json({ error: 'Book workspace not found.' });

      const prisma = getPrismaClient();
      const assignments = await prisma.assignment.findMany({
        where: { bookId: resolvedBookId },
        include: {
          submissions: {
            select: { id: true, score: true, status: true, userId: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      res.json({ success: true, assignments });
    })
  );

  router.get(
    '/api/tutor/assignments/:id/gradebook',
    asyncHandler(async (req, res) => {
      const assignmentId = req.params.id;
      const prisma = getPrismaClient();
      const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId } });
      if (!assignment) return res.status(404).json({ error: 'Assignment not found.' });

      const submissions = await prisma.assignmentSubmission.findMany({
        where: { assignmentId },
        include: {
          user: { select: { id: true, name: true, email: true } }
        },
        orderBy: { createdAt: 'desc' }
      });

      res.json({
        success: true,
        assignment: {
          id: assignment.id,
          title: assignment.title,
          conceptIds: JSON.parse(assignment.conceptIds || '[]'),
          dueDate: assignment.dueDate
        },
        submissions
      });
    })
  );

  return router;
}
