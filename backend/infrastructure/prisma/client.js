import { PrismaClient } from '@prisma/client';
import { AsyncLocalStorage } from 'async_hooks';

export const prisma = new PrismaClient();
export const transactionStorage = new AsyncLocalStorage();

export function getPrismaClient() {
  const tx = transactionStorage.getStore();
  return tx || prisma;
}
