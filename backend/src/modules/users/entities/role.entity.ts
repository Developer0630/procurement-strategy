import {
  BeforeInsert,
  BeforeUpdate,
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { generateUuid } from '../../../common/utils/uuid.util';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { UserRole } from './user-role.entity';

/**
 * Role reference entity (Phase 1 RBAC).
 * Stores canonical system roles (SYSTEM_ADMIN, PROCUREMENT_MANAGER,
 * PROCUREMENT_ANALYST, MANAGEMENT_VIEWER) and supports future expansion.
 */
@Entity({ name: 'roles' })
export class Role {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Index('UQ_roles_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;

  @Column({
    name: 'updated_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  updatedAt: Date;

  @OneToMany(() => UserRole, (userRole) => userRole.role)
  userRoles: UserRole[];

  @BeforeInsert()
  protected assignDefaultsOnInsert(): void {
    if (!this.id) {
      this.id = generateUuid();
    }
    const nowUtc = new Date();
    if (!this.createdAt) {
      this.createdAt = nowUtc;
    }
    if (!this.updatedAt) {
      this.updatedAt = nowUtc;
    }
  }

  @BeforeUpdate()
  protected updateTimestampOnModify(): void {
    this.updatedAt = new Date();
  }
}
