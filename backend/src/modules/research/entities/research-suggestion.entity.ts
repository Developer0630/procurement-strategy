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
} from 'typeorm';
import { User } from '../../../modules/users/entities/user.entity';
import { SwotQuadrant } from '../../../modules/strategy/entities/swot.enums';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { ResearchClaimType, ResearchReviewStatus } from '../research.enums';
import { ResearchRun } from './research-run.entity';
import { ResearchSuggestionEvidence } from './research-suggestion-evidence.entity';

@Entity('research_suggestions')
@Check(
  'CHK_research_suggestion_quadrant',
  "quadrant IN ('STRENGTHS', 'WEAKNESSES', 'OPPORTUNITIES', 'THREATS')",
)
@Check(
  'CHK_research_suggestion_claim_type',
  "claim_type IN ('FACT', 'INFERENCE', 'UNVERIFIED')",
)
@Check(
  'CHK_research_suggestion_review_status',
  "review_status IN ('PENDING', 'ACCEPTED', 'REJECTED')",
)
@Index('IDX_research_suggestions_run_order', ['runId', 'sortOrder'])
export class ResearchSuggestion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId: string;

  @ManyToOne(() => ResearchRun, (run) => run.suggestions, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'run_id' })
  run: ResearchRun;

  @Column({ type: 'varchar', length: 20 })
  quadrant: SwotQuadrant;

  @Column({ name: 'claim_type', type: 'varchar', length: 20 })
  claimType: ResearchClaimType;

  @Column({ name: 'suggested_factor', type: 'text' })
  suggestedFactor: string;

  @Column({ type: 'text' })
  explanation: string;

  @Column({ name: 'review_status', type: 'varchar', length: 20, default: ResearchReviewStatus.PENDING })
  reviewStatus: ResearchReviewStatus;

  @Column({ name: 'reviewed_factor', type: 'text', nullable: true })
  reviewedFactor?: string | null;

  @Column({ name: 'reviewed_quadrant', type: 'varchar', length: 20, nullable: true })
  reviewedQuadrant?: SwotQuadrant | null;

  @Column({ name: 'reviewed_evidence_result_ids', type: 'json', nullable: true })
  reviewedEvidenceResultIds?: string[] | null;

  @Column({ name: 'reviewed_by', type: 'varchar', length: 36, nullable: true })
  reviewedBy?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer?: User | null;

  @Column({
    name: 'reviewed_at',
    type: getDateTimeColumnType(),
    precision: 6,
    nullable: true,
  })
  reviewedAt?: Date | null;

  @Column({ name: 'sort_order', type: 'int' })
  sortOrder: number;

  @OneToMany(() => ResearchSuggestionEvidence, (evidence) => evidence.suggestion)
  evidence: ResearchSuggestionEvidence[];

  @CreateDateColumn({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;
}
