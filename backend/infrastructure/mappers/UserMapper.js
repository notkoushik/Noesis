export class UserMapper {
  toDTO(user) {
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name || ''
    };
  }

  toPersistence(dto) {
    if (!dto) return null;
    return {
      id: dto.id,
      email: dto.email,
      name: dto.name || ''
    };
  }
}
