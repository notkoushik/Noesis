import { Router } from 'express';
import { asyncHandler } from '../infrastructure/http/asyncHandler.js';
import {
  callAI,
  base64ToGenerativePart,
  classifyBookDomain,
  hasAIConfigured,
  hasVisionConfigured,
  DEFAULT_CHAPTERS
} from '../infrastructure/ai/aiClient.js';

function extractChapterArray(rawText) {
  const text = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end <= start) throw new Error('No JSON array found in the model response.');
  const parsed = JSON.parse(text.slice(start, end + 1));
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('The model response did not contain chapter entries.');
  }
  return parsed;
}

function splitIndexText(text, maxChars = 7500) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const chunks = [];
  let chunk = '';
  for (const line of lines) {
    if (chunk && chunk.length + line.length + 1 > maxChars) {
      chunks.push(chunk);
      chunk = '';
    }
    chunk += `${line}\n`;
  }
  if (chunk.trim()) chunks.push(chunk);
  return chunks.length ? chunks : [String(text)];
}

function normalizeChapters(rawChapters) {
  const seen = new Set();
  const colors = ['primary', 'blue', 'purple', 'gold', 'orange'];
  const unique = rawChapters.filter((chapter) => {
    const title = String(chapter?.title || '').trim();
    if (!title) return false;
    const key = `${chapter?.num || ''}:${title.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique
    .map((chapter, index) => ({
      num: Number.isFinite(Number(chapter.num)) ? Number(chapter.num) : index + 1,
      title: String(chapter.title).trim(),
      color: colors[index % colors.length],
      desc: typeof chapter.desc === 'string' && chapter.desc.trim() ? chapter.desc.trim() : 'Table of contents entry.',
      topics: Array.isArray(chapter.topics)
        ? chapter.topics.filter((t) => typeof t === 'string' && t.trim()).slice(0, 12)
        : [],
      pages: chapter.pages === undefined || chapter.pages === null ? '' : String(chapter.pages).trim()
    }))
    .sort((a, b) => a.num - b.num);
}

const ATOMIC_HABITS_CHAPTERS = [
  { num: 1, title: 'The Surprising Power of Atomic Habits', color: 'primary', desc: 'The fundamentals of how small habits compound into massive changes.', topics: ['Compound effect', '1% better', 'System vs goals'], pages: '13–28' },
  { num: 2, title: 'How Your Habits Shape Your Identity', color: 'blue', desc: 'Identity-based habits and the three layers of behavior change.', topics: ['Identity', 'Outcomes', 'Processes'], pages: '29–42' },
  { num: 3, title: 'How to Build Better Habits in 4 Simple Steps', color: 'purple', desc: 'The Cue, Craving, Response, and Reward feedback loop.', topics: ['Cue', 'Craving', 'Response', 'Reward'], pages: '43–58' },
  { num: 4, title: "The Man Who Didn't Look Right", color: 'gold', desc: 'How the brain automatically tracks and executes habits without conscious thought.', topics: ['Habit scorecard', 'Awareness', 'Automaticity'], pages: '59–68' },
  { num: 5, title: 'The Best Way to Start a New Habit', color: 'orange', desc: 'Implementation intentions and habit stacking.', topics: ['Habit stacking', 'Time and location', 'Implementation'], pages: '69–80' }
];

export function createBooksRouter({ bookRepository, chapterRepository, usageRepository }) {
  const router = Router();

  router.get(
    '/api/books',
    asyncHandler(async (_req, res) => {
      const books = await bookRepository.listAll();
      res.json(
        books.map((b) => ({
          id: b.slug,
          title: b.title,
          author: b.author,
          domain: b.domain
        }))
      );
    })
  );

  router.post(
    '/api/books',
    asyncHandler(async (req, res) => {
      const { id, title, author = '' } = req.body || {};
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
    })
  );

  router.delete(
    '/api/books/:id',
    asyncHandler(async (req, res) => {
      const bookSlug = req.params.id;
      if (!bookSlug) return res.status(400).json({ error: 'Book ID is required' });
      const book = await bookRepository.getWorkspaceBySlug(bookSlug);
      if (!book) return res.status(404).json({ error: 'Book not found' });
      await bookRepository.deleteWorkspace(book.id);
      res.json({ success: true, message: `Successfully deleted book workspace "${bookSlug}"!` });
    })
  );

  router.get(
    '/api/chapters',
    asyncHandler(async (req, res) => {
      const bookId = req.query.book_id || 'ross_probability_statistics';
      const chapters = await chapterRepository.getTOC(bookId);
      res.json(chapters);
    })
  );

  router.post(
    '/api/book/reset',
    asyncHandler(async (req, res) => {
      const bookId = req.body?.book_id || 'ross_probability_statistics';
      if (bookId === 'ross_probability_statistics') {
        await chapterRepository.saveTOC(bookId, DEFAULT_CHAPTERS);
      } else if (bookId === 'atomic_habits') {
        await chapterRepository.saveTOC(bookId, ATOMIC_HABITS_CHAPTERS);
      } else {
        await chapterRepository.saveTOC(bookId, []);
      }
      res.json({ success: true, message: `Reset index for book workspace "${bookId}" successfully.` });
    })
  );

  router.post(
    '/api/book/index',
    asyncHandler(async (req, res) => {
      if (!hasAIConfigured()) {
        return res.status(503).json({ error: 'AI features are disabled (no API keys configured).' });
      }

      const { image, images, text } = req.body || {};
      const PARSE_PROMPT = `You extract textbook chapter headings from a table of contents.
Scan the provided index page / Table of Contents data (which may be text or image(s) representing consecutive pages).
Return ONLY actual top-level chapters or numbered units, not every subsection, index entry, or page heading.
Extract a chronological JSON array matching this minimal schema:
[
  {
    "num": 1,
    "title": "Introduction to Probability",
    "pages": "1-30"
  }
]
If a chapter number or page range is not present, use null or an empty string. Do not invent descriptions or topics.
Return valid JSON only: no markdown, explanation, or code fences.`;

      let rawText;
      if (text && text.trim().length > 0) {
        const chunks = splitIndexText(text);
        const extracted = [];
        for (const [index, chunk] of chunks.entries()) {
          req.ctx.logger.log(`Parsing index text chunk ${index + 1}/${chunks.length}...`);
          const response = await callAI(
            [PARSE_PROMPT, `Raw Index Text Input (chunk ${index + 1} of ${chunks.length}):\n${chunk}`],
            {
              geminiModel: 'gemini-2.5-flash',
              groqModel: 'llama-3.3-70b-versatile',
              maxTokens: 2048,
              localFormat: 'json',
              localOptions: { num_predict: 2048 },
              validateLocalResponse: (candidate) => {
                try {
                  extractChapterArray(candidate);
                  return true;
                } catch {
                  return false;
                }
              }
            }
          );
          extracted.push(...extractChapterArray(response));
        }
        rawText = JSON.stringify(extracted);
      } else {
        const base64Images = Array.isArray(images) ? images : image ? [image] : [];
        if (base64Images.length === 0) {
          return res.status(400).json({ error: 'Either plain text or at least one base64 image is required.' });
        }
        if (!hasVisionConfigured()) {
          return res.status(400).json({
            error: 'Image scanning requires GEMINI_API_KEY on the server. Please use "Paste Raw Text" or "Manage Chapters" instead.'
          });
        }

        const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
        const count = await usageRepository.countActionsWithinInterval('image_index_parse', oneDayAgo);
        if (count >= 2) {
          return res.status(429).json({
            error: 'Daily image scanning limit reached (2/2). Please paste plain text of the Table of Contents instead, or try again in 24 hours to conserve API quota.'
          });
        }

        const imageParts = base64Images.map((img) => base64ToGenerativePart(img));
        rawText = await callAI([PARSE_PROMPT, ...imageParts], { geminiModel: 'gemini-2.5-flash', maxTokens: 2048 });
        await usageRepository.logAction({ userId: req.ctx.userId, action: 'image_index_parse', timestamp: Date.now() });
      }

      let newChapters;
      try {
        newChapters = normalizeChapters(extractChapterArray(rawText));
      } catch (error) {
        return res.status(422).json({ error: `AI returned an invalid chapter list: ${error.message}` });
      }

      if (!Array.isArray(newChapters) || newChapters.length === 0) {
        return res.status(422).json({ error: 'Failed to extract any chapters. Try uploading a clearer picture or pasting clear index text.' });
      }

      res.json({ success: true, message: `Parsed ${newChapters.length} chapters successfully!`, chapters: newChapters });
    })
  );

  router.post(
    '/api/book/chapters/save',
    asyncHandler(async (req, res) => {
      const { chapters, book_id = 'ross_probability_statistics' } = req.body || {};
      if (!Array.isArray(chapters)) {
        return res.status(400).json({ error: 'An array of chapters is required' });
      }
      await chapterRepository.saveTOC(book_id, chapters);
      res.json({ success: true, message: `Successfully saved ${chapters.length} chapters!` });
    })
  );

  return router;
}
