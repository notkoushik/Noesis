import { IConceptRepository } from '../../repositories/IConceptRepository.js';
import { getPrismaClient } from './client.js';
import { resolveBookId, toUUID } from './utils.js';

export class PrismaConceptRepository extends IConceptRepository {
  constructor({ conceptMapper }) {
    super();
    this.conceptMapper = conceptMapper;
  }

  async getConceptsByBook(userId, bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return [];

    const client = getPrismaClient();
    const concepts = await client.concept.findMany({
      where: { bookId },
      orderBy: { createdAt: 'asc' }
    });

    const states = await client.studentConceptState.findMany({
      where: {
        userId,
        conceptId: { in: concepts.map(c => c.id) }
      }
    });

    const statesMap = new Map(states.map(s => [s.conceptId, s]));

    return concepts.map(c => this.conceptMapper.toDTO(c, concepts, statesMap.get(c.id)));
  }

  async getConceptById(userId, id) {
    const uuid = toUUID(id);
    const client = getPrismaClient();
    const c = await client.concept.findUnique({
      where: { id: uuid }
    });
    if (!c) return null;

    const concepts = await client.concept.findMany({
      where: { bookId: c.bookId }
    });

    const state = await client.studentConceptState.findUnique({
      where: {
        userId_conceptId: { userId, conceptId: uuid }
      }
    });

    return this.conceptMapper.toDTO(c, concepts, state);
  }

  async getConceptBySqliteId(sqliteId) {
    const client = getPrismaClient();
    return client.concept.findUnique({
      where: { sqliteId }
    });
  }

  async saveConceptsForChapter(userId, bookIdOrSlug, chapterNum, concepts) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) throw new Error(`Book not found: ${bookIdOrSlug}`);

    const client = getPrismaClient();

    // 1. Get current concepts in the database for this chapter
    const existing = await client.concept.findMany({
      where: { bookId, chapterNum }
    });

    const existingIds = new Set(existing.map(e => e.id));
    const incomingRecords = concepts.map(c => this.conceptMapper.toPersistence(c, bookId, chapterNum));
    const incomingIds = new Set(incomingRecords.map(r => r.id));

    // 2. Delete only the concepts that are no longer present in the incoming list
    const idsToDelete = [...existingIds].filter(id => !incomingIds.has(id));
    if (idsToDelete.length > 0) {
      await client.concept.deleteMany({
        where: { id: { in: idsToDelete } }
      });
    }

    // 3. Upsert incoming records and preserve/upsert their corresponding student states (drawings, repetition, ease factor, etc.)
    for (let i = 0; i < incomingRecords.length; i++) {
      const record = incomingRecords[i];
      const dto = concepts[i]; // Original incoming concept containing student state fields
      
      const res = await client.concept.upsert({
        where: { id: record.id },
        update: {
          title: record.title,
          info: record.info,
          keywords: record.keywords,
          parentId: record.parentId,
          aiExplanation: record.aiExplanation,
          type: record.type,
          status: record.status
        },
        create: record
      });

      // Upsert Student State for this concept to prevent washout
      if (userId) {
        const conceptState = {
          userId,
          conceptId: res.id,
          interval: dto.interval || 0,
          repetition: dto.repetition || 0,
          easeFactor: dto.easeFactor !== undefined && dto.easeFactor !== null ? dto.easeFactor : 2.5,
          nextReview: dto.nextReview !== undefined && dto.nextReview !== null ? BigInt(dto.nextReview) : BigInt(0),
          drawing: dto.drawing || '',
          mastery: dto.mastery || 0.0,
          slipsCount: dto.slipsCount || 0,
          guessesCount: dto.guessesCount || 0
        };

        await client.studentConceptState.upsert({
          where: {
            userId_conceptId: { userId, conceptId: res.id }
          },
          update: {
            interval: conceptState.interval,
            repetition: conceptState.repetition,
            easeFactor: conceptState.easeFactor,
            nextReview: conceptState.nextReview,
            drawing: conceptState.drawing,
            mastery: conceptState.mastery,
            slipsCount: conceptState.slipsCount,
            guessesCount: conceptState.guessesCount
          },
          create: conceptState
        });
      }
    }
  }

  async upsertConcept(userId, bookIdOrSlug, concept) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) throw new Error(`Book not found: ${bookIdOrSlug}`);

    const client = getPrismaClient();
    const mapped = this.conceptMapper.toPersistence(concept, bookId);

    const res = await client.concept.upsert({
      where: { id: mapped.id },
      update: mapped,
      create: mapped
    });

    // Handle student concept state upsert
    const conceptState = {
      userId,
      conceptId: res.id,
      interval: concept.interval || 0,
      repetition: concept.repetition || 0,
      easeFactor: concept.easeFactor !== undefined ? concept.easeFactor : 2.5,
      nextReview: concept.nextReview !== undefined ? BigInt(concept.nextReview) : BigInt(0),
      drawing: concept.drawing || '',
      mastery: concept.mastery || 0.0,
      slipsCount: concept.slipsCount || 0,
      guessesCount: concept.guessesCount || 0
    };

    const stateRecord = await client.studentConceptState.upsert({
      where: {
        userId_conceptId: { userId, conceptId: res.id }
      },
      update: {
        interval: conceptState.interval,
        repetition: conceptState.repetition,
        easeFactor: conceptState.easeFactor,
        nextReview: conceptState.nextReview,
        drawing: conceptState.drawing,
        mastery: conceptState.mastery,
        slipsCount: conceptState.slipsCount,
        guessesCount: conceptState.guessesCount
      },
      create: conceptState
    });

    return this.conceptMapper.toDTO(res, [], stateRecord);
  }

  async deleteConcept(id) {
    const uuid = toUUID(id);
    const client = getPrismaClient();
    const c = await client.concept.delete({
      where: { id: uuid }
    });
    return this.conceptMapper.toDTO(c);
  }

  async deleteConceptsByBook(bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return { count: 0 };

    const client = getPrismaClient();
    return client.concept.deleteMany({
      where: { bookId }
    });
  }
}
