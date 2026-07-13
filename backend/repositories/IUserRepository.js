export class IUserRepository {
  async createUser({ id, email, name }) {
    throw new Error('Method createUser({ id, email, name }) not implemented');
  }

  async getUserById(id) {
    throw new Error('Method getUserById(id) not implemented');
  }

  async getUserByEmail(email) {
    throw new Error('Method getUserByEmail(email) not implemented');
  }
}
