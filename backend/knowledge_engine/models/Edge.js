export const RELATION_TYPES = {
  DEPENDS_ON: 'depends_on',
  BELONGS_TO: 'belongs_to',
  USES: 'uses',
  EXTENDS: 'extends',
  EXAMPLE_OF: 'example_of',
  SIMILAR_TO: 'similar_to',
  OPPOSITE_OF: 'opposite_of'
};

export const EDGE_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED'
};

export class EdgeModel {
  static validate(edge) {
    if (!edge.source_id || typeof edge.source_id !== 'string') {
      throw new Error('Edge must have a valid string source_id');
    }
    if (!edge.target_id || typeof edge.target_id !== 'string') {
      throw new Error('Edge must have a valid string target_id');
    }
    if (!edge.relation || !Object.values(RELATION_TYPES).includes(edge.relation)) {
      throw new Error(`Edge relation "${edge.relation}" is invalid. Allowed relations: ${Object.values(RELATION_TYPES).join(', ')}`);
    }
    if (edge.status && !Object.values(EDGE_STATUS).includes(edge.status)) {
      throw new Error(`Edge status "${edge.status}" is invalid. Allowed statuses: ${Object.values(EDGE_STATUS).join(', ')}`);
    }
    return true;
  }
}
