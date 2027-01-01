import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProcurementItem } from '../../master-data/entities/procurement-item.entity';
import { SwotAnalysis } from './swot-analysis.entity';
import { StrategyOption } from './strategy-option.entity';

@Entity('strategy_recommendations')
export class StrategyRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'item_id', type: 'varchar', length: 36, nullable: true })
  itemId?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  period?: string | null;

  @ManyToOne(() => ProcurementItem, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'item_id' })
  item?: ProcurementItem | null;

  @Column({ name: 'swot_analysis_id', type: 'varchar', length: 36, nullable: true })
  swotAnalysisId?: string | null;

  @ManyToOne(() => SwotAnalysis, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'swot_analysis_id' })
  swotAnalysis?: SwotAnalysis | null;

  @Column({ name: 'selected_option_id', type: 'varchar', length: 36, nullable: true })
  selectedOptionId?: string | null;

  @ManyToOne(() => StrategyOption, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'selected_option_id' })
  selectedOption?: StrategyOption | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  quadrant?: string | null;

  @Column({ name: 'strategy_title', type: 'varchar', length: 200 })
  strategyTitle: string;

  // Ví dụ: DIVERSIFY_SUPPLIERS, LONG_TERM_PARTNERSHIP, PRICE_NEGOTIATION, COST_OPTIMIZATION, BACKUP_SOURCING
  @Column({ name: 'strategy_type', type: 'varchar', length: 50 })
  strategyType: string;

  @Column({ type: 'text' })
  rationale: string;

  @Column({ name: 'expected_benefits', type: 'text' })
  expectedBenefits: string;

  @Column({ name: 'key_risks', type: 'text' })
  keyRisks: string;

  @Column({ name: 'action_plan', type: 'text', nullable: true })
  actionPlan?: string | null;

  @Column({ type: 'varchar', length: 30, default: 'PROPOSED' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}