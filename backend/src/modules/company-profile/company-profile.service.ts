import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { CompanyProfileRevisionAction } from './company-profile.enums';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanyProfileRevision } from './entities/company-profile-revision.entity';
import {
  CreateCompanyProfileDto,
  UpdateCompanyProfileDto,
} from './dto/company-profile.dto';

const SINGLETON_KEY = 'PRIMARY';

function isUniqueConstraintViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError;
  if (typeof driverError !== 'object' || driverError === null) return false;
  const code = 'code' in driverError ? driverError.code : undefined;
  const errno = 'errno' in driverError ? driverError.errno : undefined;
  return code === '23505' || code === 'ER_DUP_ENTRY' || errno === 1062;
}

@Injectable()
export class CompanyProfileService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(CompanyProfile)
    private readonly profileRepository: Repository<CompanyProfile>,
    @InjectRepository(CompanyProfileRevision)
    private readonly revisionRepository: Repository<CompanyProfileRevision>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findActive(): Promise<CompanyProfile | null> {
    return this.profileRepository.findOne({
      where: { singletonKey: SINGLETON_KEY },
    });
  }

  async findHistory(): Promise<CompanyProfileRevision[]> {
    return this.revisionRepository.find({
      order: { revisionNumber: 'DESC' },
    });
  }

  async create(dto: CreateCompanyProfileDto, actor: AuthUser): Promise<CompanyProfile> {
    let saved: CompanyProfile;
    let action: CompanyProfileRevisionAction;

    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const profiles = manager.getRepository(CompanyProfile);
        const revisions = manager.getRepository(CompanyProfileRevision);
        const existing = await profiles.findOne({
          where: { singletonKey: SINGLETON_KEY },
          withDeleted: true,
          lock: { mode: 'pessimistic_write' },
        });

        if (existing && !existing.deletedAt) {
          throw new ConflictException('Hồ sơ doanh nghiệp đã tồn tại.');
        }

        const isRestore = Boolean(existing);
        const profile = existing
          ? profiles.merge(existing, this.normalizeCreate(dto), {
              deletedAt: null,
              revisionNumber: existing.revisionNumber + 1,
              updatedBy: actor.userId,
            })
          : profiles.create({
              ...this.normalizeCreate(dto),
              singletonKey: SINGLETON_KEY,
              revisionNumber: 1,
              createdBy: actor.userId,
              updatedBy: actor.userId,
            });

        this.assertRequiredFields(profile);
        saved = await profiles.save(profile);
        action = isRestore
          ? CompanyProfileRevisionAction.RESTORED
          : CompanyProfileRevisionAction.CREATED;
        await this.appendRevision(
          revisions,
          saved,
          action,
          actor.userId,
        );
        return { profile: saved, action };
      });
      saved = result.profile;
      action = result.action;
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException('Hồ sơ doanh nghiệp đã tồn tại.');
      }
      throw error;
    }

    await this.audit(action, saved, actor.userId);
    return saved;
  }

  async update(
    dto: UpdateCompanyProfileDto,
    actor: AuthUser,
  ): Promise<CompanyProfile> {
    const { expectedRevisionNumber, ...patch } = dto;
    if (Object.values(patch).every((value) => value === undefined)) {
      throw new BadRequestException('Cần cung cấp ít nhất một trường để cập nhật hồ sơ.');
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const profiles = manager.getRepository(CompanyProfile);
      const revisions = manager.getRepository(CompanyProfileRevision);
      const profile = await profiles.findOne({
        where: { singletonKey: SINGLETON_KEY },
        lock: { mode: 'pessimistic_write' },
      });
      if (!profile) throw new NotFoundException('Chưa thiết lập hồ sơ doanh nghiệp.');
      if (profile.revisionNumber !== expectedRevisionNumber) {
        throw new ConflictException(
          'Hồ sơ đã được người khác cập nhật. Hãy tải dữ liệu mới trước khi chỉnh sửa tiếp.',
        );
      }

      this.applyPatch(profile, patch);
      this.assertRequiredFields(profile);
      profile.revisionNumber += 1;
      profile.updatedBy = actor.userId;
      const saved = await profiles.save(profile);
      await this.appendRevision(
        revisions,
        saved,
        CompanyProfileRevisionAction.UPDATED,
        actor.userId,
      );
      return saved;
    });

    await this.audit(CompanyProfileRevisionAction.UPDATED, result, actor.userId);
    return result;
  }

  async softDelete(actor: AuthUser): Promise<{ deleted: true }> {
    const result = await this.dataSource.transaction(async (manager) => {
      const profiles = manager.getRepository(CompanyProfile);
      const revisions = manager.getRepository(CompanyProfileRevision);
      const profile = await profiles.findOne({
        where: { singletonKey: SINGLETON_KEY },
        lock: { mode: 'pessimistic_write' },
      });
      if (!profile) throw new NotFoundException('Chưa thiết lập hồ sơ doanh nghiệp.');

      profile.revisionNumber += 1;
      profile.updatedBy = actor.userId;
      profile.deletedAt = new Date();
      const saved = await profiles.save(profile);
      await this.appendRevision(
        revisions,
        saved,
        CompanyProfileRevisionAction.DELETED,
        actor.userId,
      );
      return saved;
    });

    await this.audit(CompanyProfileRevisionAction.DELETED, result, actor.userId);
    return { deleted: true };
  }

  private normalizeCreate(dto: CreateCompanyProfileDto): Partial<CompanyProfile> {
    return {
      legalName: dto.legalName.trim(),
      displayName: dto.displayName.trim(),
      registrationCode: dto.registrationCode?.trim() || null,
      industry: dto.industry.trim(),
      subIndustry: dto.subIndustry?.trim() || null,
      businessDescription: dto.businessDescription?.trim() || null,
      headquartersCountry: dto.headquartersCountry,
      operatingCountries: this.normalizeCountries(dto.operatingCountries ?? []),
      companySizeBand: dto.companySizeBand,
      procurementModel: dto.procurementModel,
      strategicPriorities: this.normalizeTextList(dto.strategicPriorities ?? []),
      businessConstraints: this.normalizeTextList(dto.businessConstraints ?? []),
    };
  }

  private applyPatch(
    profile: CompanyProfile,
    dto: Omit<UpdateCompanyProfileDto, 'expectedRevisionNumber'>,
  ): void {
    if (dto.legalName !== undefined) {
      if (typeof dto.legalName !== 'string') {
        throw new BadRequestException('legalName must be a non-empty string.');
      }
      profile.legalName = dto.legalName.trim();
    }
    if (dto.displayName !== undefined) {
      if (typeof dto.displayName !== 'string') {
        throw new BadRequestException('displayName must be a non-empty string.');
      }
      profile.displayName = dto.displayName.trim();
    }
    if (dto.registrationCode !== undefined) {
      profile.registrationCode = dto.registrationCode?.trim() || null;
    }
    if (dto.industry !== undefined) {
      if (typeof dto.industry !== 'string') {
        throw new BadRequestException('industry must be a non-empty string.');
      }
      profile.industry = dto.industry.trim();
    }
    if (dto.subIndustry !== undefined) {
      profile.subIndustry = dto.subIndustry?.trim() || null;
    }
    if (dto.businessDescription !== undefined) {
      profile.businessDescription = dto.businessDescription?.trim() || null;
    }
    if (dto.headquartersCountry !== undefined) {
      profile.headquartersCountry = dto.headquartersCountry;
    }
    if (dto.operatingCountries !== undefined) {
      if (dto.operatingCountries === null) {
        throw new BadRequestException('operatingCountries must be an array; use [] to clear it.');
      }
      profile.operatingCountries = this.normalizeCountries(dto.operatingCountries);
    }
    if (dto.companySizeBand !== undefined) {
      if (!dto.companySizeBand) {
        throw new BadRequestException('companySizeBand is required.');
      }
      profile.companySizeBand = dto.companySizeBand;
    }
    if (dto.procurementModel !== undefined) {
      if (!dto.procurementModel) {
        throw new BadRequestException('procurementModel is required.');
      }
      profile.procurementModel = dto.procurementModel;
    }
    if (dto.strategicPriorities !== undefined) {
      if (dto.strategicPriorities === null) {
        throw new BadRequestException('strategicPriorities must be an array; use [] to clear it.');
      }
      profile.strategicPriorities = this.normalizeTextList(dto.strategicPriorities);
    }
    if (dto.businessConstraints !== undefined) {
      if (dto.businessConstraints === null) {
        throw new BadRequestException('businessConstraints must be an array; use [] to clear it.');
      }
      profile.businessConstraints = this.normalizeTextList(dto.businessConstraints);
    }
  }

  private assertRequiredFields(profile: CompanyProfile): void {
    if (
      !profile.legalName?.trim() ||
      !profile.displayName?.trim() ||
      !profile.industry?.trim() ||
      !/^[A-Z]{2}$/.test(profile.headquartersCountry ?? '')
    ) {
      throw new BadRequestException(
        'legalName, displayName, industry and a valid headquartersCountry are required.',
      );
    }
  }

  private normalizeCountries(countries: string[]): string[] {
    return [...new Set(countries.map((country) => country.trim().toUpperCase()))];
  }

  private normalizeTextList(values: string[]): string[] {
    return values.map((value) => value.trim()).filter(Boolean);
  }

  private async appendRevision(
    repository: Repository<CompanyProfileRevision>,
    profile: CompanyProfile,
    action: CompanyProfileRevisionAction,
    actorId: string,
  ): Promise<void> {
    const revision = repository.create({
      profileId: profile.id,
      revisionNumber: profile.revisionNumber,
      action,
      snapshot: this.snapshot(profile),
      changedBy: actorId,
    });
    await repository.save(revision);
  }

  private snapshot(profile: CompanyProfile): Record<string, unknown> {
    return {
      legalName: profile.legalName,
      displayName: profile.displayName,
      registrationCode: profile.registrationCode ?? null,
      industry: profile.industry,
      subIndustry: profile.subIndustry ?? null,
      businessDescription: profile.businessDescription ?? null,
      headquartersCountry: profile.headquartersCountry,
      operatingCountries: [...(profile.operatingCountries ?? [])],
      companySizeBand: profile.companySizeBand,
      procurementModel: profile.procurementModel,
      strategicPriorities: [...(profile.strategicPriorities ?? [])],
      businessConstraints: [...(profile.businessConstraints ?? [])],
      deletedAt: profile.deletedAt?.toISOString() ?? null,
    };
  }

  private async audit(
    action: CompanyProfileRevisionAction,
    profile: CompanyProfile,
    actorId: string,
  ): Promise<void> {
    await this.auditLogsService.log({
      userId: actorId,
      action: `COMPANY_PROFILE_${action}`,
      entityType: 'COMPANY_PROFILE',
      entityId: profile.id,
      details: { revisionNumber: profile.revisionNumber },
    });
  }
}
