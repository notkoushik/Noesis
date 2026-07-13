export class IConceptRepository {
  async getConceptsByBook(userId, bookId) {
    throw new Error('Method getConceptsByBook(userId, bookId) not implemented');
  }

  async getConceptById(userId, id) {
    throw new Error('Method getConceptById(userId, id) not implemented');
  }

  async getConceptBySqliteId(sqliteId) {
    throw new Error('Method getConceptBySqliteId(sqliteId) not implemented');
  }

  async saveConceptsForChapter(bookId, chapterNum, concepts) {
    throw new Error('Method saveConceptsForChapter(bookId, chapterNum, concepts) not implemented');
  }

  async upsertConcept(userId, bookId, concept) {
    throw new Error('Method upsertConcept(userId, bookId, concept) not implemented');
  }

  async deleteConcept(id) {
    throw new Error('Method deleteConcept(id) not implemented');
  }

  async deleteConceptsByBook(bookId) {
    throw new Error('Method deleteConceptsByBook(bookId) not implemented');
  }
}
export default IConceptRepository;
