export const ALLOWED_NODE_TYPES = [
  'concept',
  'formula',
  'chapter',
  'problem',
  'definition',
  'theorem',
  'example'
];

export class ConceptModel {
  static validate(node) {
    if (!node.id || typeof node.id !== 'string') {
      throw new Error('Concept must have a valid string id');
    }
    if (!node.title || typeof node.title !== 'string') {
      throw new Error('Concept must have a valid string title');
    }
    if (node.type && !ALLOWED_NODE_TYPES.includes(node.type)) {
      throw new Error(`Concept type "${node.type}" is invalid. Allowed types: ${ALLOWED_NODE_TYPES.join(', ')}`);
    }
    return true;
  }
}
