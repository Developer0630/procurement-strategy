import {
  BeforeInsert,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { Role } from './role.entity';
import { User } from './user.entity';

/**
 * Join entity linking users and roles (Phase 1 RBAC).
 * - Composite PK (user_id, role_id) enforces uniqueness on both MySQL 8.4 and
 *   PostgreSQL 17 without needing a redundant unique constraint.
 * - ON DELETE RESTRICT preserves SYSTEM_ADMIN assignment history because
 *   Phase 1 uses soft-delete only for users.
 */
@Entity({ name: 'user_roles' })
@Index('IDX_user_roles_role_id', ['roleId'])
export class UserRole {
  @PrimaryColumn({ name: 'user_id', type: 'varchar', length: 36 })
  userId: string;

  @PrimaryColumn({ name: 'role_id', type: 'varchar', length: 36 })
  roleId: string;

  @Column({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;

  @ManyToOne(() => User, (user) => user.userRoles, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_user_roles_user_id',
  })
  user: User;

  @ManyToOne(() => Role, (role) => role.userRoles, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'role_id',
    foreignKeyConstraintName: 'FK_user_roles_role_id',
  })
  role: Role;

  @BeforeInsert()
  protected assignCreatedAtOnInsert(): void {
    if (!this.createdAt) {
      this.createdAt = new Date();
    }
  }
}
