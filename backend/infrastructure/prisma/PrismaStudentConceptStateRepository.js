import { IStudentConceptStateRepository } from '../../repositories/IStudentConceptStateRepository.js';
import { getPrismaClient } from './client.js';
import { resolveBookId } from './utils.js';

export class PrismaStudentConceptStateRepository extends IStudentConceptStateRepository {
  constructor({ studentConceptStateMapper }) {
    super();
    this.studentConceptStateMapper = studentConceptStateMapper;
  }

  async getState(userId, conceptId) {
    const client = getPrismaClient();
    const record = await client.studentConceptState.findUnique({
      where: {
        userId_conceptId: { userId, conceptId }
      }
    });
    return this.studentConceptStateMapper.toDTO(record);
  }

  async saveState(state) {
    const client = getPrismaClient();
    const mapped = this.studentConceptStateMapper.toPersistence(state);

    const record = await client.studentConceptState.upsert({
      where: {
        userId_conceptId: { userId: mapped.userId, conceptId: mapped.conceptId }
      },
      update: {
        interval: mapped.interval,
        repetition: mapped.repetition,
        easeFactor: mapped.easeFactor,
        nextReview: mapped.nextReview,
        drawing: mapped.drawing,
        mastery: mapped.mastery,
        slipsCount: mapped.slipsCount,
        guessesCount: mapped.guessesCount
      },
      create: mapped
    });

    return this.studentConceptStateMapper.toDTO(record);
  }

  async getStatesForUserInBook(userId, bookId) {
    const resolvedBookId = await resolveBookId(bookId);
    const client = getPrismaClient();
    const records = await client.studentConceptState.findMany({
      where: {
        userId,
        concept: { bookId: resolvedBookId }
      }
    });
    return records.map(r => this.studentConceptStateMapper.toDTO(r));
  }

  async deleteStatesForUser(userId) {
    const client = getPrismaClient();
    return client.studentConceptState.deleteMany({
      where: { userId }
    });
  }
}
export default PrismaStudentConceptStateRepository;
