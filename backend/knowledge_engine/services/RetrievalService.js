export class RetrievalService {
  constructor({ chunkRepository }) {
    this.chunkRepository = chunkRepository;
  }

  /**
   * Deterministic local lookup for formula chunks.
   * Triggers if query contains math/derivation keywords.
   */
  async lookupFormula(queryStr, book_id, chapter_num = null) {
    const formulaKeywords = ['formula', 'prove', 'derive', 'equation', 'theorem', '$', '$$', '=', '+', '-', '*', '/'];
    const isFormulaQuery = formulaKeywords.some(kw => queryStr.toLowerCase().includes(kw));
    
    if (!isFormulaQuery) return null;

    const formulaChunks = await this.chunkRepository.retrieveFormulaContext(book_id, chapter_num && chapter_num > 0 ? chapter_num : null);
    if (!formulaChunks || formulaChunks.length === 0) return null;

    const queryWords = queryStr.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    let bestChunk = formulaChunks[0];
    let maxMatch = 0;
    
    formulaChunks.forEach(c => {
      let matches = 0;
      const metadata = c.metadata || {};
      
      const contentLower = c.content.toLowerCase();
      const titleLower = (metadata.title || '').toLowerCase();
      
      queryWords.forEach(word => {
        if (contentLower.includes(word)) matches += 1;
        if (titleLower.includes(word)) matches += 2;
      });
      
      if (matches > maxMatch) {
        maxMatch = matches;
        bestChunk = c;
      }
    });

    const bestMeta = bestChunk.metadata || {};
    const tags = bestChunk.tags || [];

    return [{
      id: bestChunk.id,
      chunk_type: bestChunk.chunk_type,
      content: bestChunk.content,
      tags: tags,
      title: bestMeta.title || 'Formula',
      chapter_num: bestChunk.chapter_num
    }];
  }

  /**
   * Async FastAPI coprocessor fetch for vector / BM25 chunks (Decoupled).
   */
  async retrieveSemanticChunks(queryStr, book_id, chapter_num = null) {
    let candidates = [];
    try {
      // Query local candidates for BM25 fallback comparison
      candidates = await this.chunkRepository.getAllChunksByBook(book_id, chapter_num && chapter_num > 0 ? chapter_num : null);
    } catch (err) {
      console.warn('Failed to load candidate chunks for local fallback:', err.message);
    }

    const coprocessorRes = await fetch('http://127.0.0.1:8000/retrieve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: queryStr,
        book_id,
        chapter_num: chapter_num && chapter_num > 0 ? chapter_num : null,
        candidates: candidates.map(c => ({ id: c.id, content: c.content }))
      })
    });

    if (!coprocessorRes.ok) {
      const errorText = await coprocessorRes.text();
      throw new Error(`Coprocessor error: ${errorText}`);
    }

    const matchedIds = await coprocessorRes.json();
    if (!matchedIds || matchedIds.length === 0) return [];

    // Query matched chunks from database in Node.js
    const matchedChunks = await this.chunkRepository.getChunksByIds(matchedIds);
    return matchedChunks;
  }
}
export default RetrievalService;
