import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProcurementItem } from './procurement-item.entity';

@Entity('supply_risk_assessments')
export class SupplyRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @ManyToOne(() => ProcurementItem, (item) => item.riskAssessments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'item_id' })
  item: ProcurementItem;

  @Column({ name: 'supplier_count', type: 'int', default: 1 })
  supplierCount: number;

  // Tỷ lệ phụ thuộc vào nhà cung cấp chính (0 - 100%)
  @Column({ name: 'dependency_rate', type: 'decimal', precision: 5, scale: 2, default: 100 })
  dependencyRate: number;

  // Thang điểm 1 - 5
  @Column({ name: 'market_volatility_score', type: 'int', default: 3 })
  marketVolatilityScore: number;

  @Column({ name: 'lead_time_risk_score', type: 'int', default: 3 })
  leadTimeRiskScore: number;

  @Column({ name: 'overall_risk_score', type: 'decimal', precision: 4, scale: 2, default: 3 })
  overallRiskScore: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'assessed_at', type: 'timestamp', nullable: true })
  assessedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}