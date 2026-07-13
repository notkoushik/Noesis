import { prisma, transactionStorage } from './client.js';

export class PrismaUnitOfWork {
  async runInTransaction(callback) {
    return prisma.$transaction(async (tx) => {
      return transactionStorage.run(tx, callback);
    });
  }
}
