export class NoteMapper {
  toDTO(note) {
    if (!note) return null;
    return {
      id: note.id,
      userId: note.userId,
      bookId: note.bookId,
      chapterNum: note.chapterNum,
      formulas: note.formulas || '',
      insights: note.insights || '',
      problems: note.problems || '',
      drawing: note.drawing || ''
    };
  }

  toPersistence(dto) {
    if (!dto) return null;
    return {
      id: dto.id,
      userId: dto.userId,
      bookId: dto.bookId,
      chapterNum: dto.chapterNum,
      formulas: dto.formulas || '',
      insights: dto.insights || '',
      problems: dto.problems || '',
      drawing: dto.drawing || ''
    };
  }
}
