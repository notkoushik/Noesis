import { IUserRepository } from '../../repositories/IUserRepository.js';
import { getPrismaClient } from './client.js';

export class PrismaUserRepository extends IUserRepository {
  constructor({ userMapper }) {
    super();
    this.userMapper = userMapper;
  }

  async createUser({ id, email, name }) {
    const data = { email, name: name || '' };
    if (id) {
      data.id = id;
    }
    const client = getPrismaClient();
    const user = await client.user.create({
      data
    });
    return this.userMapper.toDTO(user);
  }

  async getUserById(id) {
    const client = getPrismaClient();
    const user = await client.user.findUnique({
      where: { id }
    });
    return this.userMapper.toDTO(user);
  }

  async getUserByEmail(email) {
    const client = getPrismaClient();
    const user = await client.user.findUnique({
      where: { email }
    });
    return this.userMapper.toDTO(user);
  }
}
