import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ItemCategory } from './item-category.entity';
import { Supplier } from './supplier.entity';
import { ItemSpendForecast } from './item-spend-forecast.entity';
import { SupplyRiskAssessment } from './supply-risk-assessment.entity';

@Entity('procurement_items')
export class ProcurementItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => ItemCategory, (category) => category.items, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category: ItemCategory;

  @Column({ type: 'varchar', length: 50, default: 'unit' })
  unit: string;

  @Column({ name: 'is_critical_to_production', type: 'boolean', default: false })
  isCriticalToProduction: boolean;

  // Thang điểm 1 - 5 phục vụ trục Profit Impact của ma trận Kraljic
  @Column({ name: 'production_impact_score', type: 'int', default: 3 })
  productionImpactScore: number;

  @Column({ name: 'primary_supplier_id', type: 'uuid', nullable: true })
  primarySupplierId?: string | null;

  @ManyToOne(() => Supplier, (supplier) => supplier.primaryItems, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'primary_supplier_id' })
  primarySupplier?: Supplier | null;

  @Column({ type: 'varchar', length: 30, default: 'ACTIVE' })
  status: string;

  @OneToMany(() => ItemSpendForecast, (forecast) => forecast.item)
  spendForecasts: ItemSpendForecast[];

  @OneToMany(() => SupplyRiskAssessment, (risk) => risk.item)
  riskAssessments: SupplyRiskAssessment[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}