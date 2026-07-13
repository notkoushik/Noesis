import { DomainError } from './DomainError.js';

export class EntityNotFoundError extends DomainError {
  constructor(entityName, identity) {
    super(`${entityName} with identifier "${identity}" was not found.`, 404);
  }
}
