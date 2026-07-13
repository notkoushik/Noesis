import { RELATION_TYPES } from '../models/Edge.js';

export class GraphTraversal {
  constructor({ conceptRepository, edgeRepository }) {
    this.conceptRepository = conceptRepository;
    this.edgeRepository = edgeRepository;
  }

  // Find direct parents
  async findParents(userId, id) {
    const neighbors = await this.edgeRepository.getGraphNeighborhood(id);
    const parentIds = neighbors
      .filter(e => e.source_id === id)
      .map(e => e.target_id);

    const parentConcepts = [];
    for (const pid of parentIds) {
      const c = await this.conceptRepository.getConceptById(userId, pid);
      if (c) parentConcepts.push(c);
    }
    return parentConcepts;
  }

  // Find direct children
  async findChildren(userId, id) {
    const neighbors = await this.edgeRepository.getGraphNeighborhood(id);
    const childIds = neighbors
      .filter(e => e.target_id === id)
      .map(e => e.source_id);

    const childConcepts = [];
    for (const cid of childIds) {
      const c = await this.conceptRepository.getConceptById(userId, cid);
      if (c) childConcepts.push(c);
    }
    return childConcepts;
  }

  // Find all direct neighbors
  async findRelated(userId, id) {
    const neighbors = await this.edgeRepository.getGraphNeighborhood(id);
    const relatedIds = new Set();
    neighbors.forEach(e => {
      if (e.source_id !== id) relatedIds.add(e.source_id);
      if (e.target_id !== id) relatedIds.add(e.target_id);
    });

    const relatedConcepts = [];
    for (const rid of relatedIds) {
      const c = await this.conceptRepository.getConceptById(userId, rid);
      if (c) relatedConcepts.push(c);
    }
    return relatedConcepts;
  }

  // Shortest Path BFS between two concept nodes
  async shortestPath(startId, endId) {
    if (startId === endId) return [startId];

    const queue = [[startId]];
    const visited = new Set([startId]);

    while (queue.length > 0) {
      const path = queue.shift();
      const current = path[path.length - 1];

      // Get neighbors
      const neighbors = await this.edgeRepository.getGraphNeighborhood(current);
      const nextNodeIds = neighbors.map(e => e.source_id === current ? e.target_id : e.source_id);

      for (const nextNode of nextNodeIds) {
        if (nextNode === endId) {
          return [...path, endId];
        }
        if (!visited.has(nextNode)) {
          visited.add(nextNode);
          queue.push([...path, nextNode]);
        }
      }
    }

    return null; // No path found
  }

  // Get all recursive prerequisites
  async getPrerequisites(userId, id) {
    const visited = new Set();
    const result = [];

    const dfs = async (currentId) => {
      if (visited.has(currentId)) return;
      visited.add(currentId);

      const neighbors = await this.edgeRepository.getGraphNeighborhood(currentId);
      const parentIds = neighbors
        .filter(e => e.source_id === currentId && [
          RELATION_TYPES.DEPENDS_ON,
          RELATION_TYPES.USES,
          RELATION_TYPES.EXTENDS,
          RELATION_TYPES.BELONGS_TO
        ].includes(e.relation))
        .map(e => e.target_id);

      for (const pid of parentIds) {
        await dfs(pid);
      }

      const node = await this.conceptRepository.getConceptById(userId, currentId);
      if (node) {
        result.push(node);
      }
    };

    await dfs(id);
    return result;
  }
}
export default GraphTraversal;
