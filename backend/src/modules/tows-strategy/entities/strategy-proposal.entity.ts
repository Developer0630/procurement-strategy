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
  UpdateDateColumn,
} from 'typeorm';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { ProcurementItem } from '../../master-data/entities/procurement-item.entity';
import { SwotAnalysis } from '../../strategy/entities/swot-analysis.entity';
import { SwotScope } from '../../strategy/entities/swot.enums';
import { User } from '../../users/entities/user.entity';
import {
  StrategyProposalStatus,
  TowsQuadrant,
  TowsStrategyPriority,
} from '../tows-strategy.enums';
import { StrategyProposalDecision } from './strategy-proposal-decision.entity';
import { StrategyProposalFactor } from './strategy-proposal-factor.entity';
import { StrategyRecommendationRun } from './strategy-recommendation-run.entity';
import { TowsMatrix } from './tows-matrix.entity';
import { TowsStrategy } from './tows-strategy.entity';

/**
 * User-confirmed or manually created procurement strategy proposal subject to
 * evaluation (Suitability, Impact, Feasibility — 1..5 independently, no hardcoded weights)
 * and controlled approval workflow with optimistic concurrency (`version`).
 */
@Entity('strategy_proposals')
@Check(
  'CHK_strategy_proposals_scope_item',
  "(scope = 'COMPANY_WIDE' AND item_id IS NULL) OR (scope = 'PRODUCT' AND item_id IS NOT NULL)",
)
@Check(
  'CHK_strategy_proposals_tows_strategy_matrix',
  'tows_strategy_id IS NULL OR tows_matrix_id IS NOT NULL',
)
@Check(
  'CHK_strategy_proposals_tows_quadrant',
  "tows_quadrant IS NULL OR tows_quadrant IN ('SO', 'WO', 'ST', 'WT')",
)
@Check('CHK_strategy_proposals_priority', "priority IN ('HIGH', 'MEDIUM', 'LOW')")
@Check(
  'CHK_strategy_proposals_status',
  "status IN ('PROPOSED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')",
)
@Check(
  'CHK_strategy_proposals_suitability',
  'suitability_score IS NULL OR (suitability_score >= 1 AND suitability_score <= 5)',
)
@Check(
  'CHK_strategy_proposals_impact',
  'impact_score IS NULL OR (impact_score >= 1 AND impact_score <= 5)',
)
@Check(
  'CHK_strategy_proposals_feasibility',
  'feasibility_score IS NULL OR (feasibility_score >= 1 AND feasibility_score <= 5)',
)
@Check('CHK_strategy_proposals_version', 'version >= 1')
@Index('UQ_strategy_proposals_id_swot', ['id', 'swotAnalysisId'], {
  unique: true,
})
@Index('IDX_strategy_proposals_scope_item_period_status', [
  'scope',
  'itemId',
  'period',
  'status',
])
@Index('IDX_strategy_proposals_swot', ['swotAnalysisId'])
export class StrategyProposal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'recommendation_run_id', type: 'uuid', nullable: true })
  recommendationRunId?: string | null;

  @ManyToOne(() => StrategyRecommendationRun, {
    onDelete: 'RESTRICT',
    nullable: true,
  })
  @JoinColumn([
    { name: 'recommendation_run_id', referencedColumnName: 'id' },
    { name: 'swot_analysis_id', referencedColumnName: 'swotAnalysisId' },
  ])
  recommendationRun?: StrategyRecommendationRun | null;

  @Column({ name: 'swot_analysis_id', type: 'uuid' })
  swotAnalysisId: string;

  @ManyToOne(() => SwotAnalysis, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'swot_analysis_id' })
  swotAnalysis: SwotAnalysis;

  @Column({ name: 'tows_matrix_id', type: 'uuid', nullable: true })
  towsMatrixId?: string | null;

  @ManyToOne(() => TowsMatrix, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn([
    { name: 'tows_matrix_id', referencedColumnName: 'id' },
    { name: 'swot_analysis_id', referencedColumnName: 'swotAnalysisId' },
  ])
  towsMatrix?: TowsMatrix | null;

  @Column({ name: 'tows_strategy_id', type: 'uuid', nullable: true })
  towsStrategyId?: string | null;

  @ManyToOne(() => TowsStrategy, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn([
    { name: 'tows_strategy_id', referencedColumnName: 'id' },
    { name: 'tows_matrix_id', referencedColumnName: 'matrixId' },
    { name: 'swot_analysis_id', referencedColumnName: 'swotAnalysisId' },
  ])
  towsStrategy?: TowsStrategy | null;

  @Column({ type: 'varchar', length: 20 })
  scope: SwotScope;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId?: string | null;

  @ManyToOne(() => ProcurementItem, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'item_id' })
  item?: ProcurementItem | null;

  @Column({ type: 'varchar', length: 30 })
  period: string;

  @Column({ type: 'varchar', length: 250 })
  title: string;

  @Column({ name: 'tows_quadrant', type: 'varchar', length: 10, nullable: true })
  towsQuadrant?: TowsQuadrant | null;

  @Column({ type: 'text' })
  summary: string;

  @Column({ type: 'text' })
  rationale: string;

  @Column({ name: 'factual_basis', type: 'json' })
  factualBasis: Record<string, unknown>[];

  @Column({ name: 'ai_inferences', type: 'json' })
  aiInferences: string[];

  @Column({ name: 'action_plan', type: 'text', nullable: true })
  actionPlan?: string | null;

  @Column({
    type: 'varchar',
    length: 10,
    default: TowsStrategyPriority.MEDIUM,
  })
  priority: TowsStrategyPriority;

  @Column({ name: 'suitability_score', type: 'smallint', nullable: true })
  suitabilityScore?: number | null;

  @Column({ name: 'impact_score', type: 'smallint', nullable: true })
  impactScore?: number | null;

  @Column({ name: 'feasibility_score', type: 'smallint', nullable: true })
  feasibilityScore?: number | null;

  @Column({ name: 'evaluation_notes', type: 'text', nullable: true })
  evaluationNotes?: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: StrategyProposalStatus.PROPOSED,
  })
  status: StrategyProposalStatus;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ name: 'decided_by', type: 'varchar', length: 36, nullable: true })
  decidedBy?: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'decided_by' })
  decider?: User | null;

  @Column({
    name: 'decided_at',
    type: getDateTimeColumnType(),
    precision: 6,
    nullable: true,
  })
  decidedAt?: Date | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36 })
  createdBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @OneToMany(() => StrategyProposalFactor, (link) => link.proposal)
  factorLinks: StrategyProposalFactor[];

  @OneToMany(() => StrategyProposalDecision, (decision) => decision.proposal)
  decisions: StrategyProposalDecision[];

  @CreateDateColumn({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  updatedAt: Date;
}
