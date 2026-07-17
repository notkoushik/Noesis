export class StudentConceptStateMapper {
  toDTO(dbRecord) {
    if (!dbRecord) return null;
    return {
      id: dbRecord.id,
      userId: dbRecord.userId,
      conceptId: dbRecord.conceptId,
      interval: dbRecord.interval,
      repetition: dbRecord.repetition,
      easeFactor: dbRecord.easeFactor,
      nextReview: Number(dbRecord.nextReview),
      drawing: dbRecord.drawing || '',
      mastery: dbRecord.mastery || 0.0,
      slipsCount: dbRecord.slipsCount || 0,
      guessesCount: dbRecord.guessesCount || 0
    };
  }

  toPersistence(dto) {
    if (!dto) return null;
    return {
      id: dto.id || undefined,
      userId: dto.userId,
      conceptId: dto.conceptId,
      interval: dto.interval || 0,
      repetition: dto.repetition || 0,
      easeFactor: dto.easeFactor !== undefined ? dto.easeFactor : 2.5,
      nextReview: BigInt(dto.nextReview || 0),
      drawing: dto.drawing || '',
      mastery: dto.mastery || 0.0,
      slipsCount: dto.slipsCount || 0,
      guessesCount: dto.guessesCount || 0
    };
  }
}
export default StudentConceptStateMapper;
