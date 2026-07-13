export class ChunkModel {
  static validate(chunk) {
    if (!chunk.id || typeof chunk.id !== 'string') {
      throw new Error('Chunk must have a valid string id');
    }
    if (!chunk.content || typeof chunk.content !== 'string') {
      throw new Error('Chunk must have a non-empty string content');
    }
    if (chunk.chunk_type && !['formula', 'concept', 'problem'].includes(chunk.chunk_type)) {
      throw new Error(`Chunk type "${chunk.chunk_type}" is invalid. Must be formula, concept, or problem.`);
    }
    return true;
  }
}
