import { IChunkRepository } from '../../repositories/IChunkRepository.js';
import { getPrismaClient } from './client.js';
import { resolveBookId } from './utils.js';

export class PrismaChunkRepository extends IChunkRepository {
  constructor({ chunkMapper }) {
    super();
    this.chunkMapper = chunkMapper;
  }

  async retrieveFormulaContext(bookIdOrSlug, chapterNum = null) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return [];

    const whereClause = {
      bookId,
      chunkType: 'formula'
    };
    if (chapterNum !== null && chapterNum !== undefined) {
      whereClause.chapterNum = chapterNum;
    }

    const client = getPrismaClient();
    const chunks = await client.chunk.findMany({
      where: whereClause
    });

    return chunks.map(ch => this.chunkMapper.toDTO(ch));
  }

  async retrieveSemanticChunks(bookIdOrSlug, queryStr, chapterNum = null) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return [];

    const whereClause = {
      bookId
    };
    if (chapterNum !== null && chapterNum !== undefined) {
      whereClause.chapterNum = chapterNum;
    }

    const client = getPrismaClient();
    const chunks = await client.chunk.findMany({
      where: whereClause
    });

    const parsedChunks = chunks.map(ch => this.chunkMapper.toDTO(ch));

    // Perform same keyword overlap scoring as in old RetrievalService
    const queryWords = queryStr.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    if (queryWords.length === 0) {
      return parsedChunks.slice(0, 5); // Fallback
    }

    const scored = parsedChunks.map(chunk => {
      let score = 0;
      const text = (chunk.content + ' ' + chunk.tags.join(' ')).toLowerCase();
      queryWords.forEach(word => {
        if (text.includes(word)) score += 1;
      });
      return { chunk, score };
    });

    return scored
      .filter(s => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(s => s.chunk)
      .slice(0, 6);
  }

  async saveChunks(chunks) {
    if (chunks.length === 0) return;

    const firstBookIdOrSlug = chunks[0].book_id;
    const bookId = await resolveBookId(firstBookIdOrSlug);
    if (!bookId) throw new Error(`Book not found: ${firstBookIdOrSlug}`);

    const client = getPrismaClient();
    const records = chunks.map(ch => this.chunkMapper.toPersistence(ch, bookId));

    if (records.length > 0) {
      await client.chunk.createMany({
        data: records
      });
    }
  }

  async getChunksByIds(ids) {
    if (!ids || ids.length === 0) return [];

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const uuids = ids.filter(id => uuidRegex.test(id));
    const nonUuids = ids.filter(id => !uuidRegex.test(id));

    const orClauses = [];
    if (uuids.length > 0) {
      orClauses.push({ id: { in: uuids } });
    }
    if (nonUuids.length > 0) {
      orClauses.push({ sqliteId: { in: nonUuids } });
    }

    if (orClauses.length === 0) return [];

    const client = getPrismaClient();
    const chunks = await client.chunk.findMany({
      where: {
        OR: orClauses
      }
    });

    const chunkMap = new Map();
    chunks.forEach(ch => {
      const dto = this.chunkMapper.toDTO(ch);
      chunkMap.set(dto.id, dto);
      if (ch.id) chunkMap.set(ch.id, dto);
      if (ch.sqliteId) chunkMap.set(ch.sqliteId, dto);
    });

    return ids.map(id => chunkMap.get(id)).filter(Boolean);
  }

  async getAllChunksByBook(bookIdOrSlug, chapterNum = null) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return [];

    const whereClause = { bookId };
    if (chapterNum !== null && chapterNum !== undefined) {
      whereClause.chapterNum = chapterNum;
    }

    const client = getPrismaClient();
    const chunks = await client.chunk.findMany({
      where: whereClause
    });
    return chunks.map(ch => this.chunkMapper.toDTO(ch));
  }

  async deleteByBookId(bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return { count: 0 };

    const client = getPrismaClient();
    return client.chunk.deleteMany({
      where: { bookId }
    });
  }

  async deleteByBookIdAndChapter(bookIdOrSlug, chapterNum) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return { count: 0 };

    const client = getPrismaClient();
    return client.chunk.deleteMany({
      where: { bookId, chapterNum }
    });
  }
}
