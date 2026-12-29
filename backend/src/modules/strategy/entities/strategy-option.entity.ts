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

export type SourcingType =
  | 'SINGLE_SOURCE'
  | 'MULTI_SOURCE'
  | 'DOMESTIC'
  | 'INTERNATIONAL'
  | 'HYBRID';

export interface OptionCriteriaScores {
  price: number;        // 1 - 10
  quality: number;      // 1 - 10
  capacity: number;     // 1 - 10
  leadTime: number;     // 1 - 10
  logisticsCost: number; // 1 - 10
  risk: number;         // 1 - 10 (điểm cao = rủi ro thấp/an toàn hơn)
}

@Entity('strategy_options')
export class StrategyOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'sourcing_type', type: 'varchar', length: 30 })
  sourcingType: SourcingType;

  @Column({ name: 'item_id', type: 'varchar', length: 36, nullable: true })
  itemId?: string | null;

  @ManyToOne(() => ProcurementItem, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'item_id' })
  item?: ProcurementItem | null;

  @Column({ name: 'criteria_scores', type: 'json' })
  criteriaScores: OptionCriteriaScores;

  @Column({ type: 'json' })
  weights: OptionCriteriaScores;

  @Column({ name: 'weighted_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  weightedScore: number;

  @Column({ type: 'text', nullable: true })
  pros?: string | null;

  @Column({ type: 'text', nullable: true })
  cons?: string | null;

  @Column({ name: 'risk_notes', type: 'text', nullable: true })
  riskNotes?: string | null;

  @Column({ name: 'is_recommended', type: 'boolean', default: false })
  isRecommended: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}