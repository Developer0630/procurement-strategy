import { Column, Entity, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { UserRole } from './user-role.entity';

/**
 * User entity (Phase 1 Auth & RBAC).
 * - `passwordHash` uses `select: false` so queries never expose it by default.
 * - `tokenVersion` enables immediate JWT revocation on logout, password change,
 *   account deactivation, or role changes.
 * - Phase 1 supports soft-delete only (via BaseEntity.deletedAt) to preserve
 *   SYSTEM_ADMIN assignment history in `user_roles`.
 */
@Entity({ name: 'users' })
export class User extends BaseEntity {
  @Index('UQ_users_username', { unique: true })
  @Column({ type: 'varchar', length: 100 })
  username: string;

  @Index('UQ_users_email', { unique: true })
  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash: string;

  @Column({ name: 'full_name', type: 'varchar', length: 150 })
  fullName: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'token_version', type: 'int', default: 0 })
  tokenVersion: number;

  @OneToMany(() => UserRole, (userRole) => userRole.user)
  userRoles: UserRole[];
}
