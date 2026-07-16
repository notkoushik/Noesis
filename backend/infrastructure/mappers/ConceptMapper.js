import { toUUID } from '../prisma/utils.js';

export class ConceptMapper {
  constructor({ textCompressionService }) {
    this.textCompressionService = textCompressionService;
  }

  toDTO(concept, allConceptsInBook = [], studentState = null) {
    if (!concept) return null;
    let keywords = [];
    try {
      keywords = typeof concept.keywords === 'string' ? JSON.parse(concept.keywords) : (concept.keywords || []);
    } catch (e) {
      keywords = [];
    }

    let parentId = concept.parentId;
    if (parentId && allConceptsInBook.length > 0) {
      const parent = allConceptsInBook.find(p => p.id === parentId);
      if (parent) {
        parentId = parent.sqliteId || parent.id;
      }
    }

    return {
      id: concept.sqliteId || concept.id,
      title: concept.title,
      info: concept.info,
      keywords,
      interval: studentState ? studentState.interval : 0,
      repetition: studentState ? studentState.repetition : 0,
      easeFactor: studentState ? studentState.easeFactor : 2.5,
      nextReview: studentState ? studentState.nextReview : 0,
      drawing: studentState ? studentState.drawing : '',
      mastery: studentState ? studentState.mastery : 0.0,
      slipsCount: studentState ? studentState.slipsCount : 0,
      guessesCount: studentState ? studentState.guessesCount : 0,
      parentId,
      aiExplanation: this.textCompressionService.decompress(concept.aiExplanation),
      type: concept.type,
      chapterNum: concept.chapterNum,
      status: concept.status || 'PENDING'
    };
  }

  toPersistence(dto, bookId, chapterNum) {
    if (!dto) return null;
    const parentUuid = dto.parentId ? toUUID(dto.parentId) : null;
    return {
      id: toUUID(dto.id),
      sqliteId: dto.id,
      bookId,
      chapterNum: chapterNum || dto.chapterNum || dto.chapter_num || 1,
      title: dto.title || '',
      info: dto.info || '',
      keywords: typeof dto.keywords === 'string' ? dto.keywords : JSON.stringify(dto.keywords || []),
      parentId: parentUuid,
      aiExplanation: dto.aiExplanation ? this.textCompressionService.compress(dto.aiExplanation) : '',
      type: dto.type || 'concept',
      status: dto.status || 'PENDING'
    };
  }
}
