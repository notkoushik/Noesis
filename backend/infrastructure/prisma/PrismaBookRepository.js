import { IBookRepository } from '../../repositories/IBookRepository.js';
import { getPrismaClient } from './client.js';
import { requestLocalStorage } from './utils.js';

export class PrismaBookRepository extends IBookRepository {
  constructor({ bookMapper }) {
    super();
    this.bookMapper = bookMapper;
  }

  async listAll() {
    const client = getPrismaClient();
    const store = requestLocalStorage.getStore();
    const userId = store ? store.userId : null;
    const books = await client.book.findMany({
      where: userId ? { ownerId: userId } : {},
      orderBy: { createdAt: 'asc' }
    });
    return books.map(b => this.bookMapper.toDTO(b));
  }

  async getWorkspaceBySlug(slug) {
    const client = getPrismaClient();
    const store = requestLocalStorage.getStore();
    const userId = store ? store.userId : null;

    if (userId) {
      const book = await client.book.findFirst({
        where: { slug, ownerId: userId }
      });
      if (book) return this.bookMapper.toDTO(book);
    }

    const book = await client.book.findFirst({
      where: { slug }
    });
    return this.bookMapper.toDTO(book);
  }

  async getWorkspaceById(id) {
    const client = getPrismaClient();
    const book = await client.book.findUnique({
      where: { id }
    });
    return this.bookMapper.toDTO(book);
  }

  async createWorkspace({ slug, title, author, domain, ownerId }) {
    const client = getPrismaClient();
    const book = await client.book.create({
      data: {
        slug,
        title,
        author: author || '',
        domain: domain || 'general',
        ownerId
      }
    });
    return this.bookMapper.toDTO(book);
  }

  async deleteWorkspace(id) {
    const client = getPrismaClient();
    const book = await client.book.delete({
      where: { id }
    });
    return this.bookMapper.toDTO(book);
  }
}
