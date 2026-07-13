export const RankingService = {
  /**
   * Deduplicates between Graph Traversal nodes and Semantic search chunks,
   * prioritizing structured graph nodes, and limiting the search chunks.
   */
  rankAndDeduplicate(graphNodes, searchChunks, maxChunks = 5) {
    const seenIds = new Set();
    const seenTitles = new Set();
    const resultGraph = [];
    const resultSearch = [];

    // Graph nodes represent the foundational path; add them first
    graphNodes.forEach(node => {
      seenIds.add(node.id);
      if (node.title) {
        seenTitles.add(node.title.toLowerCase());
      }
      resultGraph.push(node);
    });

    // Add search chunks that are not redundant
    searchChunks.forEach(chunk => {
      const id = chunk.id;
      const title = chunk.title || '';
      
      // Skip if already covered by graph nodes or duplicate ID
      if (seenIds.has(id) || (title && seenTitles.has(title.toLowerCase()))) {
        return;
      }
      
      seenIds.add(id);
      if (title) {
        seenTitles.add(title.toLowerCase());
      }
      resultSearch.push(chunk);
    });

    return {
      graphNodes: resultGraph,
      searchChunks: resultSearch.slice(0, maxChunks)
    };
  }
};
export default RankingService;
