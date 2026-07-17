import { getPrismaClient } from './client.js';
import { resolveBookId } from './utils.js';

export class PrismaActivityEventRepository {
  async create(event) {
    const client = getPrismaClient();
    const bookId = event.bookId ? await resolveBookId(event.bookId) : null;
    return client.activityEvent.create({ data: { ...event, bookId } });
  }

  async getRecentEvents(userId, bookId, limit = 200) {
    const client = getPrismaClient();
    const resolvedBookId = bookId ? await resolveBookId(bookId) : null;
    return client.activityEvent.findMany({
      where: { userId, ...(resolvedBookId ? { bookId: resolvedBookId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }

  async getEventsByType(userId, bookId, eventType, since = null) {
    const client = getPrismaClient();
    const resolvedBookId = bookId ? await resolveBookId(bookId) : null;
    return client.activityEvent.findMany({
      where: { userId, eventType, ...(resolvedBookId ? { bookId: resolvedBookId } : {}), ...(since ? { createdAt: { gte: since } } : {}) },
      orderBy: { createdAt: 'desc' }
    });
  }
}

export default PrismaActivityEventRepository;
