export class IBookRepository {
  async listAll() {
    throw new Error('Method listAll() not implemented');
  }

  async getWorkspaceBySlug(slug) {
    throw new Error('Method getWorkspaceBySlug(slug) not implemented');
  }

  async getWorkspaceById(id) {
    throw new Error('Method getWorkspaceById(id) not implemented');
  }

  async createWorkspace({ slug, title, author, domain, ownerId }) {
    throw new Error('Method createWorkspace() not implemented');
  }

  async deleteWorkspace(id) {
    throw new Error('Method deleteWorkspace(id) not implemented');
  }
}
