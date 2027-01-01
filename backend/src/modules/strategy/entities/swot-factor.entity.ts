import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { SwotAnalysis } from './swot-analysis.entity';
import { SwotEvidence } from './swot-evidence.entity';
import { SwotFactorOrigin, SwotQuadrant } from './swot.enums';

@Entity('swot_factors')
@Index(
  'UQ_swot_factors_report_quadrant_order',
  ['swotAnalysisId', 'quadrant', 'sortOrder'],
  { unique: true },
)
@Check(
  'CHK_swot_factors_quadrant',
  "quadrant IN ('STRENGTHS', 'WEAKNESSES', 'OPPORTUNITIES', 'THREATS')",
)
@Check(
  'CHK_swot_factors_origin',
  "origin IN ('RULE_GENERATED', 'USER_ENTERED', 'AI_RESEARCH', 'LEGACY_UNATTRIBUTED')",
)
@Check('CHK_swot_factors_sort_order', 'sort_order >= 0')
export class SwotFactor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'swot_analysis_id', type: 'uuid' })
  swotAnalysisId: string;

  @ManyToOne(() => SwotAnalysis, (analysis) => analysis.factors, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'swot_analysis_id' })
  swotAnalysis: SwotAnalysis;

  @Column({ type: 'varchar', length: 20 })
  quadrant: SwotQuadrant;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'sort_order', type: 'int' })
  sortOrder: number;

  @Column({ type: 'varchar', length: 30 })
  origin: SwotFactorOrigin;

  @Column({ type: 'json', nullable: true })
  provenance?: Record<string, unknown> | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36, nullable: true })
  createdBy?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator?: User | null;

  @OneToMany(() => SwotEvidence, (evidence) => evidence.factor)
  evidence: SwotEvidence[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
