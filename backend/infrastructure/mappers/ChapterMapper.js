export class ChapterMapper {
  toDTO(chapter) {
    if (!chapter) return null;
    let topics = [];
    try {
      topics = typeof chapter.topics === 'string' ? JSON.parse(chapter.topics) : (chapter.topics || []);
    } catch (e) {
      topics = [];
    }
    return {
      num: chapter.num,
      title: chapter.title,
      color: chapter.color || 'primary',
      desc: chapter.desc || '',
      topics,
      pages: chapter.pages || ''
    };
  }

  toPersistence(dto, bookId) {
    if (!dto) return null;
    return {
      bookId,
      num: dto.num,
      title: dto.title || 'Untitled Chapter',
      color: dto.color || 'primary',
      desc: dto.desc || '',
      topics: JSON.stringify(dto.topics || []),
      pages: dto.pages || ''
    };
  }
}
