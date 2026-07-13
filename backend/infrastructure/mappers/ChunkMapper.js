export class ChunkMapper {
  toDTO(chunk) {
    if (!chunk) return null;
    let tags = [];
    let metadata = {};
    try {
      tags = typeof chunk.tags === 'string' ? JSON.parse(chunk.tags) : (chunk.tags || []);
    } catch (e) {
      tags = [];
    }
    try {
      metadata = typeof chunk.metadata === 'string' ? JSON.parse(chunk.metadata) : (chunk.metadata || {});
    } catch (e) {
      metadata = {};
    }

    return {
      id: chunk.sqliteId || chunk.id,
      book_id: chunk.bookId,
      chapter_num: chunk.chapterNum,
      chunk_type: chunk.chunkType,
      content: chunk.content,
      tags,
      metadata
    };
  }

  toPersistence(dto, bookId) {
    if (!dto) return null;
    return {
      sqliteId: dto.id,
      bookId,
      chapterNum: dto.chapter_num,
      chunkType: dto.chunk_type || 'concept',
      content: dto.content,
      tags: JSON.stringify(dto.tags || []),
      metadata: JSON.stringify(dto.metadata || {})
    };
  }
}
