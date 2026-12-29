import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('swot_analyses')
export class SwotAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 30, default: '2026-Q4' })
  period: string;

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

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}