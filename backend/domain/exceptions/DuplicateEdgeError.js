import { DomainError } from './DomainError.js';

export class DuplicateEdgeError extends DomainError {
  constructor(sourceId, targetId, relation) {
    super(`Edge relationship "${relation}" already exists between source "${sourceId}" and target "${targetId}".`, 400);
  }
}
