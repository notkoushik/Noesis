export class IChunkRepository {
  async retrieveFormulaContext(bookId, chapterNum, keywordMatches) {
    throw new Error('Method retrieveFormulaContext(bookId, chapterNum, keywordMatches) not implemented');
  }

  async retrieveSemanticChunks(bookId, queryStr, chapterNum = null) {
    throw new Error('Method retrieveSemanticChunks(bookId, queryStr, chapterNum) not implemented');
  }

  async saveChunks(chunks) {
    throw new Error('Method saveChunks(chunks) not implemented');
  }

  async getChunksByIds(ids) {
    throw new Error('Method getChunksByIds(ids) not implemented');
  }

  async getAllChunksByBook(bookId, chapterNum) {
    throw new Error('Method getAllChunksByBook(bookId, chapterNum) not implemented');
  }

  async deleteByBookId(bookId) {
    throw new Error('Method deleteByBookId(bookId) not implemented');
  }

  async deleteByBookIdAndChapter(bookId, chapterNum) {
    throw new Error('Method deleteByBookIdAndChapter(bookId, chapterNum) not implemented');
  }
}
