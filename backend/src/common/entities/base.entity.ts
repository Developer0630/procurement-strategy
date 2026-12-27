import {
  BeforeInsert,
  BeforeUpdate,
  Column,
  DeleteDateColumn,
  PrimaryColumn,
} from 'typeorm';
import { getDateTimeColumnType } from '../../database/database.constants';
import { generateUuid } from '../utils/uuid.util';

/**
 * Database-agnostic abstract base entity.
 * - UUIDv4 primary key generated in application code and stored as VARCHAR(36)
 *   for identical indexing & portability on MySQL 8.4 and PostgreSQL 17.
 * - UTC timestamps stored with microsecond precision:
 *   MySQL DATETIME(6) + driver timezone 'Z' | PostgreSQL TIMESTAMPTZ(6) + UTC session.
 * - Soft-delete support via nullable deleted_at column.
 */
export abstract class BaseEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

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

  @DeleteDateColumn({
    name: 'deleted_at',
    type: getDateTimeColumnType(),
    precision: 6,
    nullable: true,
  })
  deletedAt: Date | null;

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
