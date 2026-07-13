import { INoteRepository } from '../../repositories/INoteRepository.js';
import { getPrismaClient } from './client.js';
import { resolveBookId } from './utils.js';

export class PrismaNoteRepository extends INoteRepository {
  constructor({ noteMapper }) {
    super();
    this.noteMapper = noteMapper;
  }

  async getChapterNotes(userId, bookIdOrSlug, chapterNum) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return null;

    const client = getPrismaClient();
    const note = await client.note.findUnique({
      where: {
        userId_bookId_chapterNum: {
          userId,
          bookId,
          chapterNum
        }
      }
    });
    return this.noteMapper.toDTO(note);
  }

  async getAllNotes(userId, bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return [];

    const client = getPrismaClient();
    const notes = await client.note.findMany({
      where: { userId, bookId }
    });
    return notes.map(n => this.noteMapper.toDTO(n));
  }

  async saveChapterNotes(userId, bookIdOrSlug, chapterNum, { formulas = '', insights = '', problems = '', drawing = '' }) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) throw new Error(`Book not found: ${bookIdOrSlug}`);

    const client = getPrismaClient();
    const note = await client.note.upsert({
      where: {
        userId_bookId_chapterNum: {
          userId,
          bookId,
          chapterNum
        }
      },
      update: {
        formulas,
        insights,
        problems,
        drawing
      },
      create: {
        userId,
        bookId,
        chapterNum,
        formulas,
        insights,
        problems,
        drawing
      }
    });
    return this.noteMapper.toDTO(note);
  }

  async deleteNotes(userId, bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return { count: 0 };

    const client = getPrismaClient();
    return client.note.deleteMany({
      where: { userId, bookId }
    });
  }
}
