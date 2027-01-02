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
import { getDateTimeColumnType } from '../../../database/database.constants';
import { ProcurementItem } from '../../master-data/entities/procurement-item.entity';
import { SwotAnalysis } from '../../strategy/entities/swot-analysis.entity';
import { SwotScope } from '../../strategy/entities/swot.enums';
import { User } from '../../users/entities/user.entity';
import { TowsStrategy } from './tows-strategy.entity';

/**
 * Versioned TOWS Matrix linked to a specific SWOT Analysis, scope, item, and period.
 * Creating a new TOWS version never overwrites prior versions.
 */
@Entity('tows_matrices')
@Check(
  'CHK_tows_matrices_scope_item',
  "(scope = 'COMPANY_WIDE' AND item_id IS NULL) OR (scope = 'PRODUCT' AND item_id IS NOT NULL)",
)
@Check('CHK_tows_matrices_version', 'version_number >= 1')
@Index('UQ_tows_matrices_swot_version', ['swotAnalysisId', 'versionNumber'], {
  unique: true,
})
@Index('UQ_tows_matrices_id_swot', ['id', 'swotAnalysisId'], { unique: true })
@Index('IDX_tows_matrices_scope_item_period', ['scope', 'itemId', 'period'])
export class TowsMatrix {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'swot_analysis_id', type: 'uuid' })
  swotAnalysisId: string;

  @ManyToOne(() => SwotAnalysis, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'swot_analysis_id' })
  swotAnalysis: SwotAnalysis;

  @Column({ type: 'varchar', length: 20 })
  scope: SwotScope;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId?: string | null;

  @ManyToOne(() => ProcurementItem, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'item_id' })
  item?: ProcurementItem | null;

  @Column({ type: 'varchar', length: 30 })
  period: string;

  @Column({ name: 'version_number', type: 'int', default: 1 })
  versionNumber: number;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36 })
  createdBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @OneToMany(() => TowsStrategy, (strategy) => strategy.matrix)
  strategies: TowsStrategy[];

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
