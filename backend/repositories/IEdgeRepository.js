export class IEdgeRepository {
  async getGraphNeighborhood(conceptId) {
    throw new Error('Method getGraphNeighborhood(conceptId) not implemented');
  }

  async getEdgesByBook(bookId) {
    throw new Error('Method getEdgesByBook(bookId) not implemented');
  }

  async createRelation({ bookId, sourceId, targetId, relation, status }) {
    throw new Error('Method createRelation(...) not implemented');
  }

  async deleteRelation(id) {
    throw new Error('Method deleteRelation(id) not implemented');
  }

  async deleteRelationUnique(bookId, sourceId, targetId, relation) {
    throw new Error('Method deleteRelationUnique(bookId, sourceId, targetId, relation) not implemented');
  }

  async deleteRelationsByConcept(conceptId) {
    throw new Error('Method deleteRelationsByConcept(conceptId) not implemented');
  }

  async deleteRelationsByBook(bookId) {
    throw new Error('Method deleteRelationsByBook(bookId) not implemented');
  }

  async deleteOutgoingRelations(sourceId, relation) {
    throw new Error('Method deleteOutgoingRelations(sourceId, relation) not implemented');
  }
}

