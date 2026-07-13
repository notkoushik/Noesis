import { DomainError } from './DomainError.js';

export class CircularDependencyError extends DomainError {
  constructor(sourceId, targetId) {
    super(`Cannot add dependency from "${sourceId}" to "${targetId}": this link creates a circular dependency loop!`, 400);
  }
}
