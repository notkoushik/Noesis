import { getPrismaClient } from '../../infrastructure/prisma/client.js';

export function calculateMastery(repetition, easeFactor) {
  if (repetition === 0) return 0.0;
  const baseMastery = 0.3 + 0.2 * (repetition - 1);
  const easeModifier = (easeFactor - 2.5) * 0.1;
  return Math.max(0.1, Math.min(1.0, baseMastery + easeModifier));
}

export async function applySpacedRepetitionReview({ concept, rating, userId, conceptRepository }) {
  const oldMastery = concept.mastery || 0.0;
  let slipsCount = concept.slipsCount || 0;
  let guessesCount = concept.guessesCount || 0;

  if (rating === 1 && oldMastery >= 0.7) {
    slipsCount += 1;
  } else if (rating === 3 && oldMastery < 0.3) {
    guessesCount += 1;
  }

  let interval = concept.interval || 0;
  let repetition = concept.repetition || 0;
  let easeFactor =
    concept.easeFactor !== null && concept.easeFactor !== undefined ? concept.easeFactor : 2.5;

  if (rating === 1) {
    repetition = 0;
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (rating === 2) {
    repetition += 1;
    if (repetition === 1) interval = 1;
    else if (repetition === 2) interval = 6;
    else interval = Math.ceil(interval * easeFactor);
  } else {
    repetition += 1;
    if (repetition === 1) interval = 3;
    else if (repetition === 2) interval = 8;
    else interval = Math.ceil(interval * easeFactor * 1.2);
    easeFactor = Math.min(3.0, easeFactor + 0.15);
  }

  const nextReview = Date.now() + interval * 24 * 60 * 60 * 1000;
  const newMastery = calculateMastery(repetition, easeFactor);
  const delta = newMastery - oldMastery;

  concept.interval = interval;
  concept.repetition = repetition;
  concept.easeFactor = easeFactor;
  concept.nextReview = nextReview;
  concept.mastery = newMastery;
  concept.slipsCount = slipsCount;
  concept.guessesCount = guessesCount;

  const resolvedSlugOrId = concept.bookId || 'ross_probability_statistics';
  await conceptRepository.upsertConcept(userId, resolvedSlugOrId, concept);

  const client = getPrismaClient();
  const user = await client.user.findUnique({ where: { id: userId } });
  if (user) {
    const nextVelocity = Number((user.masteryVelocity * 0.9 + delta * 0.1).toFixed(4));
    await client.user.update({
      where: { id: userId },
      data: { masteryVelocity: nextVelocity }
    });
  }

  return {
    oldMastery,
    newMastery,
    interval,
    repetition,
    easeFactor,
    nextReview,
    mastery: newMastery,
    slipsCount,
    guessesCount,
    slipDetected: rating === 1 && oldMastery >= 0.7,
    guessDetected: rating === 3 && oldMastery < 0.3
  };
}
