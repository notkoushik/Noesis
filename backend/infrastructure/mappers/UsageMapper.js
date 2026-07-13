export class UsageMapper {
  toDTO(log) {
    if (!log) return null;
    return {
      id: log.id,
      userId: log.userId,
      action: log.action,
      timestamp: Number(log.timestamp)
    };
  }

  toPersistence(dto) {
    if (!dto) return null;
    return {
      id: dto.id,
      userId: dto.userId,
      action: dto.action,
      timestamp: BigInt(dto.timestamp || Date.now())
    };
  }
}
