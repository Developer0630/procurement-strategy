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
import { User } from '../../users/entities/user.entity';
import {
  TowsQuadrant,
  TowsStrategyOrigin,
  TowsStrategyPriority,
} from '../tows-strategy.enums';
import { TowsMatrix } from './tows-matrix.entity';
import { TowsStrategyFactor } from './tows-strategy-factor.entity';

/**
 * Individual TOWS strategy belonging to one of SO, WO, ST, or WT quadrants.
 * Carries `swotAnalysisId` for composite FK enforcement against `tows_matrices`
 * and `tows_strategy_factors` so cross-SWOT linking is blocked at the DB layer.
 */
@Entity('tows_strategies')
@Check('CHK_tows_strategies_quadrant', "quadrant IN ('SO', 'WO', 'ST', 'WT')")
@Check('CHK_tows_strategies_priority', "priority IN ('HIGH', 'MEDIUM', 'LOW')")
@Check(
  'CHK_tows_strategies_origin',
  "origin IN ('RULE_SUGGESTED', 'USER_ENTERED', 'AI_SUGGESTED')",
)
@Check('CHK_tows_strategies_sort_order', 'sort_order >= 0')
@Index('UQ_tows_strategies_id_matrix_swot', ['id', 'matrixId', 'swotAnalysisId'], {
  unique: true,
})
@Index('UQ_tows_strategies_id_swot', ['id', 'swotAnalysisId'], { unique: true })
@Index('IDX_tows_strategies_matrix_quadrant_order', [
  'matrixId',
  'quadrant',
  'sortOrder',
])
export class TowsStrategy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'matrix_id', type: 'uuid' })
  matrixId: string;

  @Column({ name: 'swot_analysis_id', type: 'uuid' })
  swotAnalysisId: string;

  @ManyToOne(() => TowsMatrix, (matrix) => matrix.strategies, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn([
    { name: 'matrix_id', referencedColumnName: 'id' },
    { name: 'swot_analysis_id', referencedColumnName: 'swotAnalysisId' },
  ])
  matrix: TowsMatrix;

  @Column({ type: 'varchar', length: 10 })
  quadrant: TowsQuadrant;

  @Column({ type: 'varchar', length: 250 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  rationale: string;

  @Column({ name: 'evidence_summary', type: 'text', nullable: true })
  evidenceSummary?: string | null;

  @Column({
    type: 'varchar',
    length: 10,
    default: TowsStrategyPriority.MEDIUM,
  })
  priority: TowsStrategyPriority;

  @Column({
    type: 'varchar',
    length: 20,
    default: TowsStrategyOrigin.USER_ENTERED,
  })
  origin: TowsStrategyOrigin;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'created_by', type: 'varchar', length: 36 })
  createdBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @OneToMany(() => TowsStrategyFactor, (link) => link.towsStrategy)
  factorLinks: TowsStrategyFactor[];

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
