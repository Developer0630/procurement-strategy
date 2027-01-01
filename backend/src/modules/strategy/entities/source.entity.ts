import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Supplier } from '../../master-data/entities/supplier.entity';
import { User } from '../../users/entities/user.entity';
import { SourceType } from './swot.enums';
import { SwotEvidence } from './swot-evidence.entity';

@Entity('sources')
@Index('IDX_sources_type_publication', ['sourceType', 'publicationDate'])
@Index('IDX_sources_supplier', ['supplierId'])
@Index('IDX_sources_archived_at', ['archivedAt'])
@Index('UQ_sources_canonical_url_hash', ['canonicalUrlHash'], { unique: true })
@Check(
  'CHK_sources_type',
  "source_type IN ('INTERNAL_DOCUMENT', 'MARKET_REPORT', 'WEBSITE', 'SUPPLIER_REPORT', 'EXTERNAL_RESEARCH', 'OTHER')",
)
export class Source {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'source_type', type: 'varchar', length: 40 })
  sourceType: SourceType;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  publisher?: string | null;

  @Column({ name: 'publication_date', type: 'date', nullable: true })
  publicationDate?: string | null;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  url?: string | null;

  @Column({ name: 'canonical_url_hash', type: 'char', length: 64, nullable: true })
  canonicalUrlHash?: string | null;

  @Column({ name: 'reference_code', type: 'varchar', length: 120, nullable: true })
  referenceCode?: string | null;

  @Column({ name: 'supplier_id', type: 'uuid', nullable: true })
  supplierId?: string | null;

  @ManyToOne(() => Supplier, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier?: Supplier | null;

  @Column({ name: 'captured_at', type: 'timestamp', precision: 6, nullable: true })
  capturedAt?: Date | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36, nullable: true })
  createdBy?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator?: User | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @DeleteDateColumn({ name: 'archived_at', nullable: true })
  archivedAt?: Date | null;

  @OneToMany(() => SwotEvidence, (evidence) => evidence.source)
  evidence: SwotEvidence[];
}
