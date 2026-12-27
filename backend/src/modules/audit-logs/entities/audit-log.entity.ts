import {
  BeforeInsert,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { generateUuid } from '../../../common/utils/uuid.util';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { User } from '../../users/entities/user.entity';

/**
 * Append-only security & administrative audit log entity (Phase 1).
 * - `details` stores sanitized JSON serialized as TEXT for full portability
 *   between MySQL 8.4 and PostgreSQL 17 without JSONB dependencies.
 * - `userId` is nullable so unauthenticated events (e.g. failed login for an
 *   unknown account) are still captured.
 */
@Entity({ name: 'audit_logs' })
@Index('IDX_audit_logs_user_id', ['userId'])
@Index('IDX_audit_logs_action', ['action'])
@Index('IDX_audit_logs_created_at', ['createdAt'])
@Index('IDX_audit_logs_entity', ['entityType', 'entityId'])
export class AuditLog {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Column({ name: 'user_id', type: 'varchar', length: 36, nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 64 })
  action: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 64, nullable: true })
  entityType: string | null;

  @Column({ name: 'entity_id', type: 'varchar', length: 36, nullable: true })
  entityId: string | null;

  @Column({ type: 'text', nullable: true })
  details: string | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 512, nullable: true })
  userAgent: string | null;

  @Column({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_audit_logs_user_id',
  })
  user: User | null;

  @BeforeInsert()
  protected assignDefaultsOnInsert(): void {
    if (!this.id) {
      this.id = generateUuid();
    }
    if (!this.createdAt) {
      this.createdAt = new Date();
    }
  }
}
