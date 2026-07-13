export class KnowledgeApplicationService {
  constructor({ noteRepository, conceptRepository, chunkRepository, edgeRepository, unitOfWork }) {
    this.noteRepository = noteRepository;
    this.conceptRepository = conceptRepository;
    this.chunkRepository = chunkRepository;
    this.edgeRepository = edgeRepository;
    this.unitOfWork = unitOfWork;
  }

  async saveChapterNotesAndConcepts(userId, bookId, chapterNum, notesData, concepts) {
    return this.unitOfWork.runInTransaction(async () => {
      // 1. Save note details
      await this.noteRepository.saveChapterNotes(userId, bookId, chapterNum, notesData);

      // 2. Save concepts details
      await this.conceptRepository.saveConceptsForChapter(userId, bookId, chapterNum, concepts);

      // 3. Sync bi-directional links (edges) based on markdown links
      await this.syncConceptLinks(userId, bookId, concepts);
    });
  }

  async syncConceptLinks(userId, bookId, savedConcepts) {
    // A. Fetch all concepts in the book to map titles -> database IDs
    const allConcepts = await this.conceptRepository.getConceptsByBook(userId, bookId);
    
    // Create a normalized mapping of title -> ID
    const titleToConceptMap = new Map();
    allConcepts.forEach(c => {
      if (c.title) {
        titleToConceptMap.set(c.title.toLowerCase().trim(), c.id);
      }
    });

    // B. Parse markdown links [[Concept Title]] inside each concept
    const linkRegex = /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g;

    for (const conceptDto of savedConcepts) {
      const sourceId = conceptDto.id; // custom string ID / UUID
      if (!sourceId) continue;

      // Clean old outgoing connections of relation type 'uses'
      await this.edgeRepository.deleteOutgoingRelations(sourceId, 'uses');

      const infoText = conceptDto.info || '';
      const matches = [...infoText.matchAll(linkRegex)];
      const uniqueTargets = new Set();

      for (const match of matches) {
        const targetTitle = match[1].trim().toLowerCase();
        const targetId = titleToConceptMap.get(targetTitle);
        // Avoid linking to self
        if (targetId && targetId !== sourceId) {
          uniqueTargets.add(targetId);
        }
      }

      // Create new edges for unique matched targets
      for (const targetId of uniqueTargets) {
        try {
          await this.edgeRepository.createRelation({
            bookIdOrSlug: bookId,
            sourceId,
            targetId,
            relation: 'uses',
            status: 'APPROVED' // Auto-approve markdown parsing links
          });
        } catch (err) {
          console.warn(`[KnowledgeApplicationService] Failed to auto-link concept (${sourceId} -> ${targetId}):`, err.message);
        }
      }
    }
  }

  async ingestChapterPayload(userId, bookId, chapterNum, payload) {
    return this.unitOfWork.runInTransaction(async () => {
      // 1. Save Notes text
      await this.noteRepository.saveChapterNotes(userId, bookId, chapterNum, {
        formulas: payload.notes.formulas,
        problems: payload.notes.problems,
        insights: '',
        drawing: ''
      });

      // 2. Clear out old chunks for this book/chapter
      await this.chunkRepository.deleteByBookIdAndChapter(bookId, chapterNum);

      // 3. Save new chunks
      if (payload.chunks && payload.chunks.length > 0) {
        await this.chunkRepository.saveChunks(payload.chunks.map(c => ({
          ...c,
          book_id: bookId,
          chapter_num: chapterNum
        })));
      }

      // 4. Save Concepts (handles clearing old ones for the chapter automatically)
      if (payload.concepts && payload.concepts.length > 0) {
        await this.conceptRepository.saveConceptsForChapter(userId, bookId, chapterNum, payload.concepts);
      }

      // 5. Insert new dependency Edges
      if (payload.edges && payload.edges.length > 0) {
        for (const edge of payload.edges) {
          try {
            await this.edgeRepository.createRelation({
              bookIdOrSlug: bookId,
              sourceId: edge.source_id,
              targetId: edge.target_id,
              relation: edge.relation,
              status: 'PENDING'
            });
          } catch (err) {
            console.warn(`Skipped adding edge (${edge.source_id} -> ${edge.target_id}):`, err.message);
          }
        }
      }

      // 6. Sync bi-directional links for newly ingested concepts
      if (payload.concepts && payload.concepts.length > 0) {
        await this.syncConceptLinks(userId, bookId, payload.concepts);
      }
    });
  }
}
export default KnowledgeApplicationService;

