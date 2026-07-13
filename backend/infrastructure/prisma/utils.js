import { prisma } from './client.js';
import { AsyncLocalStorage } from 'async_hooks';

export const requestLocalStorage = new AsyncLocalStorage();

export async function resolveBookId(slugOrId) {
  if (!slugOrId) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(slugOrId)) {
    return slugOrId;
  }

  const store = requestLocalStorage.getStore();
  const userId = store ? store.userId : null;

  if (userId) {
    const book = await prisma.book.findFirst({
      where: { slug: slugOrId, ownerId: userId }
    });
    if (book) return book.id;
  }

  const book = await prisma.book.findFirst({
    where: { slug: slugOrId }
  });
  return book ? book.id : null;
}

import crypto from 'crypto';

export function toUUID(key) {
  if (!key) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(key)) return key.toLowerCase();

  const hash = crypto.createHash('sha1').update(key).digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    '5' + hash.substring(13, 16),
    ((parseInt(hash.substring(16, 18), 16) & 0x3f) | 0x80).toString(16) + hash.substring(18, 20),
    hash.substring(20, 32)
  ].join('-');
}
