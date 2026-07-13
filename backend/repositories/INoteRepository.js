export class INoteRepository {
  async getChapterNotes(userId, bookId, chapterNum) {
    throw new Error('Method getChapterNotes(userId, bookId, chapterNum) not implemented');
  }

  async getAllNotes(userId, bookId) {
    throw new Error('Method getAllNotes(userId, bookId) not implemented');
  }

  async saveChapterNotes(userId, bookId, chapterNum, notes) {
    throw new Error('Method saveChapterNotes(userId, bookId, chapterNum, ...) not implemented');
  }

  async deleteNotes(userId, bookId) {
    throw new Error('Method deleteNotes(userId, bookId) not implemented');
  }
}
export default INoteRepository;
