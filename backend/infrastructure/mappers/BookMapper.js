export class BookMapper {
  toDTO(book) {
    if (!book) return null;
    return {
      id: book.id,
      slug: book.slug,
      title: book.title,
      author: book.author || '',
      domain: book.domain || 'general',
      ownerId: book.ownerId
    };
  }

  toPersistence(dto) {
    if (!dto) return null;
    return {
      id: dto.id,
      slug: dto.slug,
      title: dto.title,
      author: dto.author || '',
      domain: dto.domain || 'general',
      ownerId: dto.ownerId
    };
  }
}
