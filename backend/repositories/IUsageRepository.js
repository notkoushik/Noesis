export class IUsageRepository {
  async logAction({ userId, action, timestamp }) {
    throw new Error('Method logAction({ userId, action, timestamp }) not implemented');
  }

  async countActionsWithinInterval(action, startTimeMs) {
    throw new Error('Method countActionsWithinInterval(action, startTimeMs) not implemented');
  }
}
