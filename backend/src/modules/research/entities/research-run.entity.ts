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
import { User } from '../../../modules/users/entities/user.entity';
import { ProcurementItem } from '../../../modules/master-data/entities/procurement-item.entity';
import { SwotAnalysis } from '../../../modules/strategy/entities/swot-analysis.entity';
import { SwotScope } from '../../../modules/strategy/entities/swot.enums';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { ResearchRunStatus } from '../research.enums';
import { ResearchResult } from './research-result.entity';
import { ResearchSuggestion } from './research-suggestion.entity';

@Entity('research_runs')
@Check(
  'CHK_research_run_scope_item',
  "(scope = 'COMPANY_WIDE' AND item_id IS NULL) OR (scope = 'PRODUCT' AND item_id IS NOT NULL)",
)
@Check(
  'CHK_research_run_status',
  "status IN ('CREATED', 'SEARCHING', 'SEARCHED', 'SYNTHESIZING', 'SYNTHESIZED', 'SEARCH_FAILED', 'SYNTHESIS_FAILED')",
)
@Index('IDX_research_runs_owner_created', ['createdBy', 'createdAt'])
@Index('IDX_research_runs_scope_item_period', ['scope', 'itemId', 'period'])
export class ResearchRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  query: string;

  @Column({ type: 'varchar', length: 20 })
  scope: SwotScope;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId?: string | null;

  @ManyToOne(() => ProcurementItem, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'item_id' })
  item?: ProcurementItem | null;

  @Column({ type: 'varchar', length: 20 })
  period: string;

  @Column({ name: 'requested_filters', type: 'json', nullable: true })
  requestedFilters?: Record<string, unknown> | null;

  @Column({ name: 'applied_filters', type: 'json', nullable: true })
  appliedFilters?: Record<string, unknown> | null;

  @Column({ name: 'synthesis_result_ids', type: 'json', nullable: true })
  synthesisResultIds?: string[] | null;

  @Column({ type: 'varchar', length: 20, default: ResearchRunStatus.CREATED })
  status: ResearchRunStatus;

  @Column({ name: 'search_provider', type: 'varchar', length: 40, default: 'TAVILY' })
  searchProvider: string;

  @Column({ name: 'provider_request_id', type: 'varchar', length: 200, nullable: true })
  providerRequestId?: string | null;

  @Column({ name: 'provider_error_code', type: 'varchar', length: 40, nullable: true })
  providerErrorCode?: string | null;

  @Column({ name: 'llm_provider', type: 'varchar', length: 40, nullable: true })
  llmProvider?: string | null;

  @Column({ name: 'llm_model', type: 'varchar', length: 100, nullable: true })
  llmModel?: string | null;

  @Column({ name: 'llm_error_code', type: 'varchar', length: 40, nullable: true })
  llmErrorCode?: string | null;

  @Column({
    name: 'retrieved_at',
    type: getDateTimeColumnType(),
    precision: 6,
    nullable: true,
  })
  retrievedAt?: Date | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36 })
  createdBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ name: 'output_swot_id', type: 'uuid', nullable: true })
  outputSwotId?: string | null;

  @ManyToOne(() => SwotAnalysis, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'output_swot_id' })
  outputSwot?: SwotAnalysis | null;

  @OneToMany(() => ResearchResult, (result) => result.run)
  results: ResearchResult[];

  @OneToMany(() => ResearchSuggestion, (suggestion) => suggestion.run)
  suggestions: ResearchSuggestion[];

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
