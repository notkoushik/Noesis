import { Router } from 'express';
import { asyncHandler } from '../infrastructure/http/asyncHandler.js';

export function createGraphRouter({ graphService }) {
  const router = Router();

  router.get(
    '/api/graph/data',
    asyncHandler(async (req, res) => {
      const { book_id } = req.query;
      if (!book_id) return res.status(400).json({ error: 'Book ID is required' });
      const data = await graphService.getGraphData(req.ctx.userId, book_id);
      res.json(data);
    })
  );

  router.post(
    '/api/graph/edges',
    asyncHandler(async (req, res) => {
      const { book_id, source_id, target_id, relation, status } = req.body || {};
      const edge = await graphService.addEdge({ book_id, source_id, target_id, relation, status });
      res.json({ success: true, edge });
    })
  );

  router.delete(
    '/api/graph/edges',
    asyncHandler(async (req, res) => {
      const { book_id, source_id, target_id, relation } = req.body || {};
      await graphService.removeEdge(book_id, source_id, target_id, relation);
      res.json({ success: true });
    })
  );

  return router;
}
