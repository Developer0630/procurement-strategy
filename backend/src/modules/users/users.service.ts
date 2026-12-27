import { Injectable } from '@nestjs/common';
import { UsersRepository } from './repositories/users.repository';

/**
 * UsersService structural skeleton (Phase 0).
 * User management use cases will be implemented in Phase 1.
 */
@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}
}
