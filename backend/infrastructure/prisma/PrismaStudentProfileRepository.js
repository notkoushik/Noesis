import { getPrismaClient } from './client.js';
import { resolveBookId } from './utils.js';

export class PrismaStudentProfileRepository {
  async getProfile(userId, bookId) {
    const client = getPrismaClient();
    const resolvedBookId = await resolveBookId(bookId);
    if (!resolvedBookId) return null;
    return client.studentProfile.findUnique({ where: { userId_bookId: { userId, bookId: resolvedBookId } } });
  }

  async saveProfile(userId, bookId, profile) {
    const client = getPrismaClient();
    const resolvedBookId = await resolveBookId(bookId);
    if (!resolvedBookId) throw new Error('Book workspace not found.');
    const existing = await this.getProfile(userId, resolvedBookId);
    return client.studentProfile.upsert({
      where: { userId_bookId: { userId, bookId: resolvedBookId } },
      update: { ...profile, version: (existing?.version || 0) + 1, lastCompiledAt: new Date() },
      create: { userId, bookId: resolvedBookId, ...profile, version: 1, lastCompiledAt: new Date() }
    });
  }
}

export default PrismaStudentProfileRepository;
