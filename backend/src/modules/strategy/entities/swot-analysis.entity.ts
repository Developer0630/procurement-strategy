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
import { ProcurementItem } from '../../master-data/entities/procurement-item.entity';
import { SwotFactor } from './swot-factor.entity';
import { SwotScope } from './swot.enums';

@Entity('swot_analyses')
@Check(
  'CHK_swot_scope_item',
  "(scope = 'COMPANY_WIDE' AND item_id IS NULL) OR (scope = 'PRODUCT' AND item_id IS NOT NULL)",
)
@Index('IDX_swot_scope_period_created', ['scope', 'period', 'createdAt'])
@Index('IDX_swot_item_period_created', ['itemId', 'period', 'createdAt'])
export class SwotAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 30, default: '2026-Q4' })
  period: string;

  @Column({ type: 'varchar', length: 20, default: SwotScope.COMPANY_WIDE })
  scope: SwotScope;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId?: string | null;

  @ManyToOne(() => ProcurementItem, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'item_id' })
  item?: ProcurementItem | null;

  @Column({ type: 'json' })
  strengths: string[];

  @Column({ type: 'json' })
  weaknesses: string[];

  @Column({ type: 'json' })
  opportunities: string[];

  @Column({ type: 'json' })
  threats: string[];

  // Snapshot số liệu tổng hợp từ Phase 2 (avgQuality, avgOtd, avgLeadTime, totalSpend, highRiskCount...)
  @Column({ name: 'metrics_snapshot', type: 'json', nullable: true })
  metricsSnapshot?: Record<string, unknown> | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36, nullable: true })
  createdBy?: string | null;

  @OneToMany(() => SwotFactor, (factor) => factor.swotAnalysis)
  factors: SwotFactor[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}