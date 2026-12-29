import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProcurementItem } from './procurement-item.entity';
import { ItemSpendForecast } from './item-spend-forecast.entity';

@Entity('suppliers')
export class Supplier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 100, default: 'Vietnam' })
  country: string;

  @Column({ name: 'is_domestic', type: 'boolean', default: true })
  isDomestic: boolean;

  @Column({ name: 'contact_email', type: 'varchar', length: 255, nullable: true })
  contactEmail?: string | null;

  @Column({ name: 'contact_phone', type: 'varchar', length: 50, nullable: true })
  contactPhone?: string | null;

  @Column({ name: 'quality_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  qualityScore: number;

  @Column({ name: 'on_time_delivery_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  onTimeDeliveryRate: number;

  @Column({ name: 'avg_lead_time_days', type: 'int', default: 0 })
  avgLeadTimeDays: number;

  @Column({ name: 'capacity_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  capacityScore: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => ProcurementItem, (item) => item.primarySupplier)
  primaryItems: ProcurementItem[];

  @OneToMany(() => ItemSpendForecast, (forecast) => forecast.supplier)
  spendForecasts: ItemSpendForecast[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}