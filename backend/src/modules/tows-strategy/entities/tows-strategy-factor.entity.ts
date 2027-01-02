import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { SwotFactor } from '../../strategy/entities/swot-factor.entity';
import { TowsStrategy } from './tows-strategy.entity';

/**
 * Join table linking a TOWS strategy to its grounded input SWOT factors.
 * Composite FK `(tows_strategy_id, swot_analysis_id) -> tows_strategies(id, swot_analysis_id)`
 * locks the link to the strategy's SWOT Analysis; Task 2 service additionally verifies
 * that `swotFactor.swotAnalysisId === swotAnalysisId` and quadrant compatibility (SO/WO/ST/WT).
 */
@Entity('tows_strategy_factors')
@Index('IDX_tows_strategy_factors_swot_factor', ['swotFactorId'])
export class TowsStrategyFactor {
  @PrimaryColumn({ name: 'tows_strategy_id', type: 'uuid' })
  towsStrategyId: string;

  @PrimaryColumn({ name: 'swot_factor_id', type: 'uuid' })
  swotFactorId: string;

  @Column({ name: 'swot_analysis_id', type: 'uuid' })
  swotAnalysisId: string;

  @ManyToOne(() => TowsStrategy, (strategy) => strategy.factorLinks, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn([
    { name: 'tows_strategy_id', referencedColumnName: 'id' },
    { name: 'swot_analysis_id', referencedColumnName: 'swotAnalysisId' },
  ])
  towsStrategy: TowsStrategy;

  @ManyToOne(() => SwotFactor, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'swot_factor_id' })
  swotFactor: SwotFactor;

  @CreateDateColumn({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;
}
