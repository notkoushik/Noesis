import { getPrismaClient } from './client.js';
import { resolveBookId } from './utils.js';

export class PrismaStudentQuestionRepository {
  async logQuestion({ userId, bookId, chapterNum, question, answer, category, complexity }) {
    const resolvedBookId = await resolveBookId(bookId);
    const client = getPrismaClient();
    return client.studentQuestion.create({
      data: {
        userId,
        bookId: resolvedBookId,
        chapterNum,
        question,
        answer,
        category,
        complexity
      }
    });
  }

  async getQuestionsForUserInBook(userId, bookId) {
    const resolvedBookId = await resolveBookId(bookId);
    const client = getPrismaClient();
    return client.studentQuestion.findMany({
      where: { userId, bookId: resolvedBookId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getBloomStatsForUserInBook(userId, bookId) {
    const resolvedBookId = await resolveBookId(bookId);
    const client = getPrismaClient();
    const result = await client.studentQuestion.groupBy({
      by: ['category'],
      where: { userId, bookId: resolvedBookId },
      _count: {
        category: true
      },
      _avg: {
        complexity: true
      }
    });
    return result;
  }
}
export default PrismaStudentQuestionRepository;
