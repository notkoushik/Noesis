export class EdgeMapper {
  toDTO(edge) {
    if (!edge) return null;
    return {
      id: edge.id,
      source_id: edge.source?.sqliteId || edge.sourceId,
      target_id: edge.target?.sqliteId || edge.targetId,
      relation: edge.relation,
      status: edge.status
    };
  }

  toPersistence(dto, bookId) {
    if (!dto) return null;
    return {
      id: dto.id,
      bookId,
      sourceId: dto.sourceId || dto.source_id,
      targetId: dto.targetId || dto.target_id,
      relation: dto.relation,
      status: dto.status || 'PENDING'
    };
  }
}
