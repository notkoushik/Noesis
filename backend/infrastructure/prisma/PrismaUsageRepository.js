import { IUsageRepository } from '../../repositories/IUsageRepository.js';
import { getPrismaClient } from './client.js';

export class PrismaUsageRepository extends IUsageRepository {
  constructor({ usageMapper }) {
    super();
    this.usageMapper = usageMapper;
  }

  async logAction({ userId = null, action, timestamp = Date.now() }) {
    const client = getPrismaClient();
    const log = await client.usageLog.create({
      data: {
        userId,
        action,
        timestamp: BigInt(timestamp)
      }
    });
    return this.usageMapper.toDTO(log);
  }

  async countActionsWithinInterval(action, startTimeMs) {
    const client = getPrismaClient();
    const count = await client.usageLog.count({
      where: {
        action,
        timestamp: {
          gt: BigInt(startTimeMs)
        }
      }
    });
    return count;
  }
}
