export class IStudentConceptStateRepository {
  async getState(userId, conceptId) {
    throw new Error('Method getState(userId, conceptId) not implemented');
  }

  async saveState(state) {
    throw new Error('Method saveState(state) not implemented');
  }

  async getStatesForUserInBook(userId, bookId) {
    throw new Error('Method getStatesForUserInBook(userId, bookId) not implemented');
  }

  async deleteStatesForUser(userId) {
    throw new Error('Method deleteStatesForUser(userId) not implemented');
  }
}
export default IStudentConceptStateRepository;
