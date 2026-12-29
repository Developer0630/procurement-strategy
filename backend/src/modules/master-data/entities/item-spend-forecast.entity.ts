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
import { Supplier } from './supplier.entity';

@Entity('item_spend_forecasts')
export class ItemSpendForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @ManyToOne(() => ProcurementItem, (item) => item.spendForecasts, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'item_id' })
  item: ProcurementItem;

  @Column({ name: 'supplier_id', type: 'uuid', nullable: true })
  supplierId?: string | null;

  @ManyToOne(() => Supplier, (supplier) => supplier.spendForecasts, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'supplier_id' })
  supplier?: Supplier | null;

  // Ví dụ: "2026-Q4", "2027-01", "2026"
  @Column({ type: 'varchar', length: 20 })
  period: string;

  @Column({ name: 'unit_price', type: 'decimal', precision: 18, scale: 2, default: 0 })
  unitPrice: number;

  @Column({ name: 'annual_quantity', type: 'decimal', precision: 18, scale: 2, default: 0 })
  annualQuantity: number;

  @Column({ name: 'total_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalSpend: number;

  @Column({ name: 'logistics_cost', type: 'decimal', precision: 18, scale: 2, default: 0 })
  logisticsCost: number;

  @Column({ name: 'forecast_quantity', type: 'decimal', precision: 18, scale: 2, default: 0 })
  forecastQuantity: number;

  @Column({ type: 'varchar', length: 10, default: 'VND' })
  currency: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}