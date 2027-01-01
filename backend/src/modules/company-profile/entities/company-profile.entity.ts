import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { CompanySizeBand, ProcurementModel } from '../company-profile.enums';

@Entity({ name: 'company_profiles' })
@Index('UQ_company_profiles_singleton_key', ['singletonKey'], { unique: true })
@Index('IDX_company_profiles_deleted_at', ['deletedAt'])
@Index('IDX_company_profiles_created_by', ['createdBy'])
@Index('IDX_company_profiles_updated_by', ['updatedBy'])
@Check(
  'CHK_company_profiles_size_band',
  "company_size_band IN ('MICRO', 'SMALL', 'MEDIUM', 'LARGE', 'ENTERPRISE', 'UNSPECIFIED')",
)
@Check(
  'CHK_company_profiles_procurement_model',
  "procurement_model IN ('CENTRALIZED', 'DECENTRALIZED', 'HYBRID', 'UNSPECIFIED')",
)
export class CompanyProfile extends BaseEntity {
  @Column({ name: 'singleton_key', type: 'varchar', length: 20, default: 'PRIMARY' })
  singletonKey: string;

  @Column({ name: 'legal_name', type: 'varchar', length: 200 })
  legalName: string;

  @Column({ name: 'display_name', type: 'varchar', length: 150 })
  displayName: string;

  @Column({ name: 'registration_code', type: 'varchar', length: 100, nullable: true })
  registrationCode?: string | null;

  @Column({ type: 'varchar', length: 150 })
  industry: string;

  @Column({ name: 'sub_industry', type: 'varchar', length: 150, nullable: true })
  subIndustry?: string | null;

  @Column({ name: 'business_description', type: 'text', nullable: true })
  businessDescription?: string | null;

  @Column({ name: 'headquarters_country', type: 'char', length: 2 })
  headquartersCountry: string;

  @Column({ name: 'operating_countries', type: 'json' })
  operatingCountries: string[];

  @Column({ name: 'company_size_band', type: 'varchar', length: 20 })
  companySizeBand: CompanySizeBand;

  @Column({ name: 'procurement_model', type: 'varchar', length: 20 })
  procurementModel: ProcurementModel;

  @Column({ name: 'strategic_priorities', type: 'json' })
  strategicPriorities: string[];

  @Column({ name: 'business_constraints', type: 'json' })
  businessConstraints: string[];

  @Column({ name: 'revision_number', type: 'int', default: 1 })
  revisionNumber: number;

  @Column({ name: 'created_by', type: 'varchar', length: 36, nullable: true })
  createdBy?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator?: User | null;

  @Column({ name: 'updated_by', type: 'varchar', length: 36, nullable: true })
  updatedBy?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'updated_by' })
  updater?: User | null;
}
