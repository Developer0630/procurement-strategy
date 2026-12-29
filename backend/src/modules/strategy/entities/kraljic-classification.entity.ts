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

export type KraljicQuadrant =
  | 'STRATEGIC'
  | 'LEVERAGE'
  | 'BOTTLENECK'
  | 'NON_CRITICAL';

@Entity('kraljic_classifications')
export class KraljicClassification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'item_id', type: 'varchar', length: 36 })
  itemId: string;

  @ManyToOne(() => ProcurementItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: ProcurementItem;

  @Column({ type: 'varchar', length: 30, default: '2026-Q4' })
  period: string;

  @Column({ name: 'total_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalSpend: number;

  // Điểm trục tác động lợi nhuận / giá trị (1 - 5)
  @Column({ name: 'impact_score', type: 'decimal', precision: 4, scale: 2, default: 3 })
  impactScore: number;

  // Điểm trục rủi ro cung ứng (1 - 5)
  @Column({ name: 'risk_score', type: 'decimal', precision: 4, scale: 2, default: 3 })
  riskScore: number;

  @Column({ type: 'varchar', length: 30 })
  quadrant: KraljicQuadrant;

  @Column({ type: 'text', nullable: true })
  rationale?: string | null;

  @Column({ name: 'classified_at', type: 'timestamp', nullable: true })
  classifiedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}