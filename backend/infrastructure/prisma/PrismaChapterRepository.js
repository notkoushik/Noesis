import { IChapterRepository } from '../../repositories/IChapterRepository.js';
import { getPrismaClient } from './client.js';
import { resolveBookId } from './utils.js';

export class PrismaChapterRepository extends IChapterRepository {
  constructor({ chapterMapper }) {
    super();
    this.chapterMapper = chapterMapper;
  }

  async getTOC(bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return [];

    const client = getPrismaClient();
    const chapters = await client.chapter.findMany({
      where: { bookId },
      orderBy: { num: 'asc' }
    });
    return chapters.map(ch => this.chapterMapper.toDTO(ch));
  }

  async saveTOC(bookIdOrSlug, chapters) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) throw new Error(`Book not found: ${bookIdOrSlug}`);

    const client = getPrismaClient();
    
    // 1. Get current chapters in the database for this book
    const existing = await client.chapter.findMany({
      where: { bookId }
    });

    const existingNums = new Set(existing.map(e => e.num));
    const incomingRecords = chapters.map(ch => this.chapterMapper.toPersistence(ch, bookId));
    const incomingNums = new Set(incomingRecords.map(r => r.num));

    // 2. Delete only the chapters that are no longer present in the incoming TOC list
    const numsToDelete = [...existingNums].filter(num => !incomingNums.has(num));
    if (numsToDelete.length > 0) {
      await client.chapter.deleteMany({
        where: { bookId, num: { in: numsToDelete } }
      });
    }

    // 3. Upsert incoming records one by one to preserve details and keys
    for (const record of incomingRecords) {
      await client.chapter.upsert({
        where: { bookId_num: { bookId, num: record.num } },
        update: {
          title: record.title,
          color: record.color,
          desc: record.desc,
          topics: record.topics,
          pages: record.pages
        },
        create: record
      });
    }
  }

  async deleteTOC(bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return { count: 0 };

    const client = getPrismaClient();
    return client.chapter.deleteMany({
      where: { bookId }
    });
  }
}
