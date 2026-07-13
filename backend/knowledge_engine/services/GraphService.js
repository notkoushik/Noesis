import { ConceptModel } from '../models/Concept.js';
import { EdgeModel, EDGE_STATUS } from '../models/Edge.js';
import { CircularDependencyError } from '../../domain/exceptions/CircularDependencyError.js';
import { DuplicateEdgeError } from '../../domain/exceptions/DuplicateEdgeError.js';

export class GraphService {
  constructor({ conceptRepository, edgeRepository, graphValidator }) {
    this.conceptRepository = conceptRepository;
    this.edgeRepository = edgeRepository;
    this.graphValidator = graphValidator;
  }

  // --- Node (Concept) CRUD ---
  async addNode(userId, node) {
    // Fill defaults
    const nodeToValidate = {
      id: node.id,
      title: node.title,
      type: node.type || 'concept',
      info: node.info || '',
      book_id: node.book_id || 'ross_probability_statistics',
      chapter_num: node.chapter_num || 1,
      keywords: typeof node.keywords === 'string' ? node.keywords : JSON.stringify(node.keywords || [])
    };

    ConceptModel.validate(nodeToValidate);

    await this.conceptRepository.upsertConcept(userId, nodeToValidate.book_id, nodeToValidate);

    return nodeToValidate;
  }

  async removeNode(id) {
    if (!id) throw new Error('Node ID is required for deletion');
    
    // Note: Edge deletion is handled automatically via database cascade deletes
    await this.conceptRepository.deleteConcept(id);
    return { success: true, id };
  }

  // --- Edge (Relationship) CRUD ---
  async addEdge(edge) {
    const edgeToValidate = {
      book_id: edge.book_id || 'ross_probability_statistics',
      source_id: edge.source_id,
      target_id: edge.target_id,
      relation: edge.relation,
      status: edge.status || EDGE_STATUS.PENDING
    };

    // Validate structural schema rules
    EdgeModel.validate(edgeToValidate);

    // Check duplicate
    const isDuplicate = await this.graphValidator.isDuplicateEdge(
      edgeToValidate.book_id,
      edgeToValidate.source_id,
      edgeToValidate.target_id,
      edgeToValidate.relation
    );
    if (isDuplicate) {
      throw new DuplicateEdgeError(edgeToValidate.source_id, edgeToValidate.target_id, edgeToValidate.relation);
    }

    // Check cycle if a dependency relation
    const causesCycle = await this.graphValidator.wouldCreateCycle(
      edgeToValidate.book_id,
      edgeToValidate.source_id,
      edgeToValidate.target_id
    );
    if (causesCycle) {
      throw new CircularDependencyError(edgeToValidate.source_id, edgeToValidate.target_id);
    }

    const res = await this.edgeRepository.createRelation({
      bookIdOrSlug: edgeToValidate.book_id,
      sourceId: edgeToValidate.source_id,
      targetId: edgeToValidate.target_id,
      relation: edgeToValidate.relation,
      status: edgeToValidate.status
    });

    return { id: res.id, ...edgeToValidate };
  }

  async removeEdge(book_id, source_id, target_id, relation) {
    await this.edgeRepository.deleteRelationUnique(book_id, source_id, target_id, relation);
    return { success: true };
  }

  // --- Graph Fetch ---
  async getGraphData(userId, book_id) {
    const nodes = await this.conceptRepository.getConceptsByBook(userId, book_id);
    const edges = await this.edgeRepository.getEdgesByBook(book_id);
    
    return {
      nodes,
      edges
    };
  }
}
