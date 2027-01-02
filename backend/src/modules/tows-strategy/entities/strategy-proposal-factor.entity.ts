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
import { StrategyProposal } from './strategy-proposal.entity';

/**
 * Join table linking a StrategyProposal to its grounded input SWOT factors.
 * Composite FK `(proposal_id, swot_analysis_id) -> strategy_proposals(id, swot_analysis_id)`
 * locks the link to the proposal's SWOT Analysis.
 */
@Entity('strategy_proposal_factors')
@Index('IDX_strategy_proposal_factors_swot_factor', ['swotFactorId'])
export class StrategyProposalFactor {
  @PrimaryColumn({ name: 'proposal_id', type: 'uuid' })
  proposalId: string;

  @PrimaryColumn({ name: 'swot_factor_id', type: 'uuid' })
  swotFactorId: string;

  @Column({ name: 'swot_analysis_id', type: 'uuid' })
  swotAnalysisId: string;

  @ManyToOne(() => StrategyProposal, (proposal) => proposal.factorLinks, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn([
    { name: 'proposal_id', referencedColumnName: 'id' },
    { name: 'swot_analysis_id', referencedColumnName: 'swotAnalysisId' },
  ])
  proposal: StrategyProposal;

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
