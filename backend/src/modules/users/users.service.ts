import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { Role } from './entities/role.entity';
import { UserRole } from './entities/user-role.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { RoleCode } from '../../common/constants/roles.enum';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(UserRole)
    private readonly userRoleRepository: Repository<UserRole>,
  ) {}

  private sanitizeUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isActive: user.isActive,
      roles: user.userRoles?.map((ur) => ur.role.code) ?? [],
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private async resolveRoles(roleCodes: RoleCode[]): Promise<Role[]> {
    const uniqueCodes = [...new Set(roleCodes)];
    const roles = await this.roleRepository.find({
      where: { code: In(uniqueCodes) },
    });

    if (roles.length !== uniqueCodes.length) {
      throw new BadRequestException('Một hoặc nhiều vai trò không tồn tại trong hệ thống');
    }

    return roles;
  }

  async findAll(query: QueryUsersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const qb = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.userRoles', 'userRole')
      .leftJoinAndSelect('userRole.role', 'role')
      .orderBy('user.createdAt', 'DESC');

    if (query.search?.trim()) {
      const keyword = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(user.email) LIKE :keyword OR LOWER(user.fullName) LIKE :keyword)',
        { keyword },
      );
    }

    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.role) {
      qb.andWhere('role.code = :role', { role: query.role });
    }

    const [items, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: items.map((u) => this.sanitizeUser(u)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['userRoles', 'userRoles.role'],
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    return this.sanitizeUser(user);
  }

  async create(dto: CreateUserDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const existing = await this.userRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const roles = await this.resolveRoles(dto.roleCodes);
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = this.userRepository.create({
      email: normalizedEmail,
      fullName: dto.fullName.trim(),
      passwordHash,
      isActive: true,
    });

    const savedUser = await this.userRepository.save(user);

    const userRoles = roles.map((role) =>
      this.userRoleRepository.create({
        user: savedUser,
        role,
      }),
    );
    await this.userRoleRepository.save(userRoles);

    return this.findOne(savedUser.id);
  }

  async update(id: string, dto: UpdateUserDto, currentUserId: string) {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['userRoles', 'userRoles.role'],
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    if (id === currentUserId && dto.isActive === false) {
      throw new BadRequestException('Không thể tự khóa tài khoản đang đăng nhập');
    }

    if (dto.fullName !== undefined) {
      user.fullName = dto.fullName.trim();
    }

    if (dto.isActive !== undefined) {
      user.isActive = dto.isActive;
    }

    await this.userRepository.save(user);

    if (dto.roleCodes !== undefined) {
      const roles = await this.resolveRoles(dto.roleCodes);
      await this.userRoleRepository.delete({ user: { id } });

      const newUserRoles = roles.map((role) =>
        this.userRoleRepository.create({ user, role }),
      );
      await this.userRoleRepository.save(newUserRoles);
    }

    return this.findOne(id);
  }

  async updateStatus(id: string, isActive: boolean, currentUserId: string) {
    if (id === currentUserId && !isActive) {
      throw new BadRequestException('Không thể tự khóa tài khoản đang đăng nhập');
    }

    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    user.isActive = isActive;
    await this.userRepository.save(user);

    return this.findOne(id);
  }

  async resetPassword(id: string, newPassword: string) {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await this.userRepository.save(user);

    return { message: 'Đặt lại mật khẩu thành công' };
  }
}