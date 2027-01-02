import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { User } from '../../users/entities/user.entity';
import {
  StrategyDecisionActionType,
  StrategyProposalStatus,
} from '../tows-strategy.enums';
import { StrategyProposal } from './strategy-proposal.entity';

/**
 * Append-only, immutable decision & revision history for StrategyProposal.
 * Intentionally has NO `updatedAt` and NO `deletedAt` columns; backend never
 * exposes update or delete operations on this table.
 */
@Entity('strategy_proposal_decisions')
@Check(
  'CHK_strategy_decisions_prev_status',
  "previous_status IS NULL OR previous_status IN ('PROPOSED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')",
)
@Check(
  'CHK_strategy_decisions_new_status',
  "new_status IN ('PROPOSED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')",
)
@Check(
  'CHK_strategy_decisions_action',
  "action_type IN ('CREATED', 'EVALUATED', 'EDITED', 'SUBMITTED_FOR_REVIEW', 'ACCEPTED', 'REJECTED', 'REVISED')",
)
@Index('IDX_strategy_decisions_proposal_created', ['proposalId', 'createdAt'])
@Index('IDX_strategy_decisions_actor', ['actorId'])
export class StrategyProposalDecision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'proposal_id', type: 'uuid' })
  proposalId: string;

  @ManyToOne(() => StrategyProposal, (proposal) => proposal.decisions, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'proposal_id' })
  proposal: StrategyProposal;

  @Column({ name: 'previous_status', type: 'varchar', length: 20, nullable: true })
  previousStatus?: StrategyProposalStatus | null;

  @Column({ name: 'new_status', type: 'varchar', length: 20 })
  newStatus: StrategyProposalStatus;

  @Column({ name: 'action_type', type: 'varchar', length: 30 })
  actionType: StrategyDecisionActionType;

  @Column({ type: 'text', nullable: true })
  comment?: string | null;

  @Column({ name: 'snapshot_before', type: 'json', nullable: true })
  snapshotBefore?: Record<string, unknown> | null;

  @Column({ name: 'snapshot_after', type: 'json' })
  snapshotAfter: Record<string, unknown>;

  @Column({ name: 'actor_id', type: 'varchar', length: 36 })
  actorId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  @CreateDateColumn({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;
}
