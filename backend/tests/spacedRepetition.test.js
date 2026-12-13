import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUserUpdate = vi.fn().mockResolvedValue({});
const mockUserFindUnique = vi.fn().mockResolvedValue({ id: 'u1', masteryVelocity: 0.2 });

vi.mock('../infrastructure/prisma/client.js', () => ({
  getPrismaClient: () => ({
    user: {
      findUnique: mockUserFindUnique,
      update: mockUserUpdate
    }
  })
}));

import { calculateMastery, applySpacedRepetitionReview } from '../domain/services/spacedRepetition.js';

describe('SM-2 Spaced Repetition & Mastery Engine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes bounded mastery values from repetition and easeFactor', () => {
    expect(calculateMastery(0, 2.5)).toBe(0.0);
    expect(calculateMastery(1, 2.5)).toBeCloseTo(0.3, 5);
    expect(calculateMastery(5, 2.8)).toBe(1.0);
    expect(calculateMastery(1, 1.3)).toBeCloseTo(0.18, 5);
  });

  it('handles Rating 1 (Hard) by resetting repetition, reducing ease, and detecting slips', async () => {
    const concept = {
      id: 'c1',
      bookId: 'book-1',
      title: 'Bayes Theorem',
      mastery: 0.85,
      interval: 12,
      repetition: 3,
      easeFactor: 2.5,
      slipsCount: 0,
      guessesCount: 0
    };
    const conceptRepository = { upsertConcept: vi.fn().mockResolvedValue(concept) };

    const res = await applySpacedRepetitionReview({ concept, rating: 1, userId: 'u1', conceptRepository });

    expect(res.repetition).toBe(0);
    expect(res.interval).toBe(1);
    expect(res.easeFactor).toBeCloseTo(2.3, 5);
    expect(res.mastery).toBe(0.0);
    expect(res.slipsCount).toBe(1);
    expect(res.slipDetected).toBe(true);
    expect(res.guessDetected).toBe(false);
    expect(conceptRepository.upsertConcept).toHaveBeenCalledTimes(1);
    expect(mockUserUpdate).toHaveBeenCalledTimes(1);
  });

  it('handles Rating 2 (Good) interval progression 1 -> 6 -> ceil(interval * ease)', async () => {
    const conceptRepository = { upsertConcept: vi.fn().mockResolvedValue({}) };
    const concept = { id: 'c2', bookId: 'b1', title: 'MGF', mastery: 0.0, interval: 0, repetition: 0, easeFactor: 2.5 };

    const r1 = await applySpacedRepetitionReview({ concept, rating: 2, userId: 'u1', conceptRepository });
    expect(r1.repetition).toBe(1);
    expect(r1.interval).toBe(1);

    const r2 = await applySpacedRepetitionReview({ concept, rating: 2, userId: 'u1', conceptRepository });
    expect(r2.repetition).toBe(2);
    expect(r2.interval).toBe(6);

    const r3 = await applySpacedRepetitionReview({ concept, rating: 2, userId: 'u1', conceptRepository });
    expect(r3.repetition).toBe(3);
    expect(r3.interval).toBe(15);
  });

  it('handles Rating 3 (Easy) by boosting easeFactor (capped at 3.0) and detecting lucky guesses', async () => {
    const conceptRepository = { upsertConcept: vi.fn().mockResolvedValue({}) };
    const concept = {
      id: 'c3',
      bookId: 'b1',
      title: 'Central Limit Theorem',
      mastery: 0.1,
      interval: 0,
      repetition: 0,
      easeFactor: 2.95,
      slipsCount: 0,
      guessesCount: 0
    };

    const res = await applySpacedRepetitionReview({ concept, rating: 3, userId: 'u1', conceptRepository });
    expect(res.repetition).toBe(1);
    expect(res.interval).toBe(3);
    expect(res.easeFactor).toBe(3.0);
    expect(res.guessesCount).toBe(1);
    expect(res.guessDetected).toBe(true);
  });
});
