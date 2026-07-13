import { IEdgeRepository } from '../../repositories/IEdgeRepository.js';
import { getPrismaClient } from './client.js';
import { toUUID, resolveBookId } from './utils.js';

export class PrismaEdgeRepository extends IEdgeRepository {
  constructor({ edgeMapper }) {
    super();
    this.edgeMapper = edgeMapper;
  }

  async getGraphNeighborhood(conceptId) {
    const uuid = toUUID(conceptId);
    const client = getPrismaClient();
    
    // Find all edges where conceptId is either source or target
    const edges = await client.edge.findMany({
      where: {
        OR: [
          { sourceId: uuid },
          { targetId: uuid }
        ]
      },
      include: {
        source: true,
        target: true
      }
    });

    return edges.map(e => this.edgeMapper.toDTO(e));
  }

  async getEdgesByBook(bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return [];

    const client = getPrismaClient();
    const edges = await client.edge.findMany({
      where: { bookId },
      include: {
        source: true,
        target: true
      }
    });

    return edges.map(e => this.edgeMapper.toDTO(e));
  }

  async createRelation({ bookIdOrSlug, sourceId, targetId, relation, status = 'PENDING' }) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) throw new Error(`Book not found: ${bookIdOrSlug}`);

    const sourceUuid = toUUID(sourceId);
    const targetUuid = toUUID(targetId);

    const client = getPrismaClient();
    const edge = await client.edge.create({
      data: {
        bookId,
        sourceId: sourceUuid,
        targetId: targetUuid,
        relation,
        status
      }
    });
    return this.edgeMapper.toDTO(edge);
  }

  async deleteRelation(id) {
    const client = getPrismaClient();
    const edge = await client.edge.delete({
      where: { id }
    });
    return this.edgeMapper.toDTO(edge);
  }

  async deleteRelationUnique(bookIdOrSlug, sourceId, targetId, relation) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return { count: 0 };

    const sourceUuid = toUUID(sourceId);
    const targetUuid = toUUID(targetId);

    const client = getPrismaClient();
    const edge = await client.edge.delete({
      where: {
        bookId_sourceId_targetId_relation: {
          bookId,
          sourceId: sourceUuid,
          targetId: targetUuid,
          relation
        }
      }
    });
    return this.edgeMapper.toDTO(edge);
  }

  async deleteRelationsByConcept(conceptId) {
    const uuid = toUUID(conceptId);
    const client = getPrismaClient();
    return client.edge.deleteMany({
      where: {
        OR: [
          { sourceId: uuid },
          { targetId: uuid }
        ]
      }
    });
  }

  async deleteRelationsByBook(bookIdOrSlug) {
    const bookId = await resolveBookId(bookIdOrSlug);
    if (!bookId) return { count: 0 };

    const client = getPrismaClient();
    return client.edge.deleteMany({
      where: { bookId }
    });
  }

  async deleteOutgoingRelations(sourceId, relation) {
    const sourceUuid = toUUID(sourceId);
    const client = getPrismaClient();
    return client.edge.deleteMany({
      where: {
        sourceId: sourceUuid,
        relation
      }
    });
  }
}
