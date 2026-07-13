import { RELATION_TYPES } from '../models/Edge.js';

export class GraphValidator {
  constructor({ edgeRepository }) {
    this.edgeRepository = edgeRepository;
  }

  isValidRelation(relation) {
    return Object.values(RELATION_TYPES).includes(relation);
  }

  async isDuplicateEdge(book_id, source_id, target_id, relation) {
    const edges = await this.edgeRepository.getEdgesByBook(book_id);
    const duplicate = edges.some(e => 
      e.source_id === source_id && 
      e.target_id === target_id && 
      e.relation === relation
    );
    return duplicate;
  }

  /**
   * Checks if adding a directed dependency edge source_id -> target_id would create a cycle.
   * Uses DFS for cycle detection.
   */
  async wouldCreateCycle(book_id, source_id, target_id) {
    // We only care about dependency/parent cycles (depends_on, uses, extends)
    const activeRelations = [
      RELATION_TYPES.DEPENDS_ON,
      RELATION_TYPES.USES,
      RELATION_TYPES.EXTENDS
    ];

    const edges = await this.edgeRepository.getEdgesByBook(book_id);
    const activeEdges = edges.filter(e => activeRelations.includes(e.relation));

    // Build adjacency list
    const adj = {};
    activeEdges.forEach(e => {
      if (!adj[e.source_id]) adj[e.source_id] = [];
      adj[e.source_id].push(e.target_id);
    });

    // Temporarily add the proposed edge
    if (!adj[source_id]) adj[source_id] = [];
    adj[source_id].push(target_id);

    // DFS Cycle detection states: visiting=1, visited=2
    const state = {};

    const dfs = (node) => {
      state[node] = 1;
      const neighbors = adj[node] || [];
      for (const neighbor of neighbors) {
        if (state[neighbor] === 1) {
          return true; // Detected a back-edge (cycle)
        }
        if (!state[neighbor]) {
          if (dfs(neighbor)) return true;
        }
      }
      state[node] = 2;
      return false;
    };

    // Run DFS starting from the source node
    return dfs(source_id);
  }
}
