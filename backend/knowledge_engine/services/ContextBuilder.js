export const ContextBuilder = {
  /**
   * Formats graph nodes and search chunks into structured markdown blocks.
   */
  buildContext(graphNodes, searchChunks) {
    let graphContext = '';
    if (graphNodes && graphNodes.length > 0) {
      graphContext = graphNodes.map((node, i) => {
        const masteryPct = Math.round((node.mastery || 0) * 100);
        const isDue = node.nextReview > 0 && Number(node.nextReview) <= Date.now();
        const statusStr = isDue ? 'Due for Review' : (node.mastery >= 0.8 ? 'Mastered' : 'Learning');
        return `[Concept Node ${i+1}] (Title: ${node.title}, Type: ${node.type || 'concept'}, Chapter: ${node.chapter_num}, Student Mastery: ${masteryPct}% [Status: ${statusStr}]):\n${node.info}`;
      }).join('\n\n');
    }

    let searchContext = '';
    if (searchChunks && searchChunks.length > 0) {
      searchContext = searchChunks.map((c, i) => 
        `[Search Chunk ${i+1}] (Title: ${c.title || 'Untitled'}, Chapter: ${c.chapter_num || 'General'}):\n${c.content || c.info || ''}`
      ).join('\n\n');
    }

    const traversalPath = graphNodes.map(n => n.title).join(' ➔ ');

    return {
      graphContext,
      searchContext,
      traversalPath
    };
  }
};
export default ContextBuilder;
