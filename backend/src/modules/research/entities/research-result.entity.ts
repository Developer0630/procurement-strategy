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
import { Source } from '../../../modules/strategy/entities/source.entity';
import { getDateTimeColumnType } from '../../../database/database.constants';
import { ResearchResultOrigin } from '../research.enums';
import { ResearchRun } from './research-run.entity';
import { ResearchSuggestionEvidence } from './research-suggestion-evidence.entity';

@Entity('research_results')
@Check(
  'CHK_research_result_origin',
  "origin IN ('TAVILY', 'MANUAL', 'UPLOAD')",
)
@Index('UQ_research_results_run_fingerprint', ['runId', 'resultFingerprint'], {
  unique: true,
})
@Index('IDX_research_results_source', ['sourceId'])
export class ResearchResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId: string;

  @ManyToOne(() => ResearchRun, (run) => run.results, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'run_id' })
  run: ResearchRun;

  @Column({ type: 'varchar', length: 20 })
  origin: ResearchResultOrigin;

  @Column({ name: 'provider_result_id', type: 'varchar', length: 200, nullable: true })
  providerResultId?: string | null;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  url?: string | null;

  @Column({ type: 'text' })
  snippet: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  publisher?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  domain?: string | null;

  @Column({ name: 'publication_date', type: 'date', nullable: true })
  publicationDate?: string | null;

  @Column({ name: 'country_code', type: 'varchar', length: 2, nullable: true })
  countryCode?: string | null;

  @Column({ name: 'retrieved_at', type: getDateTimeColumnType(), precision: 6 })
  retrievedAt: Date;

  @Column({ name: 'result_fingerprint', type: 'char', length: 64 })
  resultFingerprint: string;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId?: string | null;

  @ManyToOne(() => Source, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'source_id' })
  source?: Source | null;

  @OneToMany(() => ResearchSuggestionEvidence, (evidence) => evidence.result)
  suggestionEvidence: ResearchSuggestionEvidence[];

  @CreateDateColumn({
    name: 'created_at',
    type: getDateTimeColumnType(),
    precision: 6,
  })
  createdAt: Date;
}
