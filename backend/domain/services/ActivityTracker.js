import crypto from 'crypto';
import { toUUID } from '../../infrastructure/prisma/utils.js';

const MAX_PAYLOAD_CHARS = 4000;

export class ActivityTracker {
  constructor({ activityEventRepository, profileRecompiler }) {
    this.activityEventRepository = activityEventRepository;
    this.profileRecompiler = profileRecompiler;
    this.sessions = new Map();
    this.dirtyCounts = new Map();
  }

  getSessionId(userId) {
    if (!this.sessions.has(userId)) this.sessions.set(userId, crypto.randomUUID());
    return this.sessions.get(userId);
  }

  async startSession(userId, payload = {}) {
    const sessionId = this.getSessionId(userId);
    await this.trackEvent(userId, 'SESSION_START', payload, { sessionId });
    return sessionId;
  }

  async endSession(userId, payload = {}) {
    const sessionId = this.getSessionId(userId);
    await this.trackEvent(userId, 'SESSION_END', payload, { sessionId, forceRecompile: true });
    for (const key of this.dirtyCounts.keys()) {
      if (key.startsWith(`${userId}:`)) {
        const bookId = key.slice(userId.length + 1);
        this.dirtyCounts.set(key, 0);
        this.profileRecompiler.schedule(userId, bookId, 'session-end');
      }
    }
    this.sessions.delete(userId);
  }

  async trackEvent(userId, eventType, payload = {}, context = {}) {
    const safePayload = this.sanitizePayload(payload);
    const event = await this.activityEventRepository.create({
      userId,
      bookId: context.bookId || null,
      sessionId: context.sessionId || this.getSessionId(userId),
      eventType,
      eventSubtype: context.eventSubtype || '',
      payload: JSON.stringify(safePayload),
      chapterNum: context.chapterNum ?? null,
      // Frontend cards can use friendly IDs (for example ai_card_*); persistence uses UUIDs.
      conceptId: context.conceptId ? toUUID(context.conceptId) : null,
      bloomCategory: context.bloomCategory || '',
      complexity: Number(context.complexity || 0)
    });

    if (context.bookId) {
      const key = `${userId}:${context.bookId}`;
      const count = (this.dirtyCounts.get(key) || 0) + 1;
      this.dirtyCounts.set(key, count);
      if (context.forceRecompile || count >= 5) {
        this.dirtyCounts.set(key, 0);
        this.profileRecompiler.schedule(userId, context.bookId, context.forceRecompile ? 'session-end' : 'activity-threshold');
      }
    }
    return event;
  }

  getRecentEvents(userId, bookId, limit) { return this.activityEventRepository.getRecentEvents(userId, bookId, limit); }
  getEventsByType(userId, bookId, eventType, since) { return this.activityEventRepository.getEventsByType(userId, bookId, eventType, since); }

  sanitizePayload(payload) {
    const copy = { ...payload };
    // Persist signals and metadata, not potentially sensitive student free-text.
    for (const key of ['userAnswer', 'answer', 'question', 'feedback', 'content']) {
      if (typeof copy[key] === 'string') copy[`${key}Length`] = copy[key].length;
      delete copy[key];
    }
    const json = JSON.stringify(copy);
    return json.length > MAX_PAYLOAD_CHARS ? { truncated: true, size: json.length } : copy;
  }
}

export default ActivityTracker;
