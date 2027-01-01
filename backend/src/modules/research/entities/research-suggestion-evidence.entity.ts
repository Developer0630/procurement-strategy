import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ResearchResult } from './research-result.entity';
import { ResearchSuggestion } from './research-suggestion.entity';
import { getDateTimeColumnType } from '../../../database/database.constants';

@Entity('research_suggestion_evidence')
@Index(
  'UQ_research_suggestion_evidence_pair',
  ['suggestionId', 'resultId'],
  { unique: true },
)
@Index('IDX_research_suggestion_evidence_result', ['resultId'])
export class ResearchSuggestionEvidence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'suggestion_id', type: 'uuid' })
  suggestionId: string;

  @ManyToOne(() => ResearchSuggestion, (suggestion) => suggestion.evidence, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'suggestion_id' })
  suggestion: ResearchSuggestion;

  @Column({ name: 'result_id', type: 'uuid' })
  resultId: string;

  @ManyToOne(() => ResearchResult, (result) => result.suggestionEvidence, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'result_id' })
  result: ResearchResult;

  @Column({ type: 'text' })
  excerpt: string;

  @CreateDateColumn({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;
}
