import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { ProcurementItem } from '../../master-data/entities/procurement-item.entity';
import { SwotAnalysis } from '../../strategy/entities/swot-analysis.entity';
import { SwotScope } from '../../strategy/entities/swot.enums';
import { User } from '../../users/entities/user.entity';
import { RecommendationRunStatus } from '../tows-strategy.enums';
import { TowsMatrix } from './tows-matrix.entity';

/**
 * Stores AI recommendation preview runs strictly separated from user-confirmed proposals.
 * Preserves the exact input context snapshot (Company Profile revision, SWOT, TOWS, TCO,
 * Master Data, and confirmed Research source IDs) for auditability and stale-data detection.
 */
@Entity('strategy_recommendation_runs')
@Check(
  'CHK_strategy_rec_runs_scope_item',
  "(scope = 'COMPANY_WIDE' AND item_id IS NULL) OR (scope = 'PRODUCT' AND item_id IS NOT NULL)",
)
@Check(
  'CHK_strategy_rec_runs_status',
  "status IN ('PREVIEW_READY', 'FAILED', 'CONFIRMED')",
)
@Index('UQ_strategy_rec_runs_id_swot', ['id', 'swotAnalysisId'], {
  unique: true,
})
@Index('IDX_strategy_rec_runs_scope_item_period', ['scope', 'itemId', 'period'])
@Index('IDX_strategy_rec_runs_creator_created', ['createdBy', 'createdAt'])
export class StrategyRecommendationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  scope: SwotScope;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId?: string | null;

  @ManyToOne(() => ProcurementItem, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'item_id' })
  item?: ProcurementItem | null;

  @Column({ type: 'varchar', length: 30 })
  period: string;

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

  @Column({ name: 'company_profile_revision', type: 'int', nullable: true })
  companyProfileRevision?: number | null;

  @Column({ name: 'context_snapshot', type: 'json' })
  contextSnapshot: Record<string, unknown>;

  @Column({ name: 'llm_provider', type: 'varchar', length: 40 })
  llmProvider: string;

  @Column({ name: 'llm_model', type: 'varchar', length: 100 })
  llmModel: string;

  @Column({ name: 'llm_error_code', type: 'varchar', length: 40, nullable: true })
  llmErrorCode?: string | null;

  @Column({ name: 'preview_payload', type: 'json', nullable: true })
  previewPayload?: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 20 })
  status: RecommendationRunStatus;

  @Column({ name: 'created_by', type: 'varchar', length: 36 })
  createdBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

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
