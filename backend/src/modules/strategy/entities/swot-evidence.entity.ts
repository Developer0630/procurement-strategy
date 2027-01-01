import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Source } from './source.entity';
import { SwotFactor } from './swot-factor.entity';

@Entity('swot_evidence')
@Index(
  'UQ_swot_evidence_fingerprint',
  ['factorId', 'sourceId', 'evidenceFingerprint'],
  { unique: true },
)
@Index('IDX_swot_evidence_source', ['sourceId'])
export class SwotEvidence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'factor_id', type: 'uuid' })
  factorId: string;

  @ManyToOne(() => SwotFactor, (factor) => factor.evidence, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'factor_id' })
  factor: SwotFactor;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId: string;

  @ManyToOne(() => Source, (source) => source.evidence, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_id' })
  source: Source;

  @Column({ type: 'text' })
  excerpt: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  locator?: string | null;

  @Column({ name: 'evidence_fingerprint', type: 'char', length: 64 })
  evidenceFingerprint: string;

  @Column({ name: 'created_by', type: 'varchar', length: 36 })
  createdBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
