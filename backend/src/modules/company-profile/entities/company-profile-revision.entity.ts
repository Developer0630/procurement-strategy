import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { generateUuid } from '../../../common/utils/uuid.util';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { User } from '../../users/entities/user.entity';
import { CompanyProfileRevisionAction } from '../company-profile.enums';
import { CompanyProfile } from './company-profile.entity';

@Entity({ name: 'company_profile_revisions' })
@Index(
  'UQ_company_profile_revisions_profile_number',
  ['profileId', 'revisionNumber'],
  { unique: true },
)
@Index('IDX_company_profile_revisions_created_at', ['createdAt'])
@Index('IDX_company_profile_revisions_changed_by', ['changedBy'])
export class CompanyProfileRevision {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Column({ name: 'profile_id', type: 'varchar', length: 36 })
  profileId: string;

  @ManyToOne(() => CompanyProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'profile_id' })
  profile: CompanyProfile;

  @Column({ name: 'revision_number', type: 'int' })
  revisionNumber: number;

  @Column({ type: 'varchar', length: 20 })
  action: CompanyProfileRevisionAction;

  @Column({ type: 'json' })
  snapshot: Record<string, unknown>;

  @Column({ name: 'changed_by', type: 'varchar', length: 36, nullable: true })
  changedBy?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'changed_by' })
  changer?: User | null;

  @CreateDateColumn({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;

  @BeforeInsert()
  assignDefaultsOnInsert(): void {
    if (!this.id) this.id = generateUuid();
    if (!this.createdAt) this.createdAt = new Date();
  }
}
