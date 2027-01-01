import { ConflictException } from '@nestjs/common';
import { CompanyProfileService } from './company-profile.service';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanyProfileRevision } from './entities/company-profile-revision.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import {
  CompanySizeBand,
  ProcurementModel,
} from './company-profile.enums';
import { CreateCompanyProfileDto } from './dto/company-profile.dto';

const actor: AuthUser = {
  userId: 'user-1',
  email: 'manager@example.test',
  roles: ['PROCUREMENT_MANAGER'],
};

const profileInput: CreateCompanyProfileDto = {
  legalName: 'Example Manufacturing Ltd',
  displayName: 'Example Manufacturing',
  industry: 'Manufacturing',
  headquartersCountry: 'VN',
  companySizeBand: CompanySizeBand.MEDIUM,
  procurementModel: ProcurementModel.HYBRID,
  operatingCountries: ['VN', 'SG'],
  strategicPriorities: ['Resilient supply'],
  businessConstraints: ['Regulatory compliance'],
};

describe('CompanyProfileService', () => {
  let service: CompanyProfileService;
  let storedProfile: CompanyProfile | null;
  let revisions: Partial<CompanyProfileRevision>[];
  let profileRepository: {
    findOne: jest.Mock;
    create: jest.Mock;
    merge: jest.Mock;
    save: jest.Mock;
  };
  let revisionRepository: {
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let auditLogsService: { log: jest.Mock };

  beforeEach(() => {
    storedProfile = null;
    revisions = [];
    profileRepository = {
      findOne: jest.fn(async (options: { withDeleted?: boolean }) => {
        if (!storedProfile) return null;
        if (!options.withDeleted && storedProfile.deletedAt) return null;
        return storedProfile;
      }),
      create: jest.fn((input) => ({
        id: 'profile-1',
        deletedAt: null,
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
        updatedAt: new Date('2027-01-01T00:00:00.000Z'),
        ...input,
      })),
      merge: jest.fn((target, ...sources) => Object.assign(target, ...sources)),
      save: jest.fn(async (profile: CompanyProfile) => {
        profile.updatedAt = new Date('2027-01-02T00:00:00.000Z');
        storedProfile = profile;
        return profile;
      }),
    };
    revisionRepository = {
      find: jest.fn(async () => revisions),
      create: jest.fn((input) => input),
      save: jest.fn(async (revision) => {
        revisions.push(revision);
        return revision;
      }),
    };
    auditLogsService = { log: jest.fn().mockResolvedValue(undefined) };

    const manager = {
      getRepository: (entity: unknown) =>
        entity === CompanyProfile ? profileRepository : revisionRepository,
    };
    const dataSource = {
      transaction: jest.fn(async (callback: (value: typeof manager) => unknown) =>
        callback(manager),
      ),
    };

    service = new CompanyProfileService(
      dataSource as never,
      profileRepository as never,
      revisionRepository as never,
      auditLogsService as never,
    );
  });

  it('creates and reads a single profile with server-derived audit identity', async () => {
    const created = await service.create(profileInput, actor);

    expect(created.legalName).toBe(profileInput.legalName);
    expect(created.operatingCountries).toEqual(['VN', 'SG']);
    expect(created.createdBy).toBe(actor.userId);
    expect(created.updatedBy).toBe(actor.userId);
    expect(await service.findActive()).toBe(created);
    expect(revisions).toHaveLength(1);
    expect(revisions[0]).toMatchObject({
      action: 'CREATED',
      changedBy: actor.userId,
      revisionNumber: 1,
    });
    expect(auditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({
      userId: actor.userId,
      action: 'COMPANY_PROFILE_CREATED',
    }));
  });

  it('rejects a duplicate active singleton', async () => {
    storedProfile = profileRepository.create({
      singletonKey: 'PRIMARY',
      legalName: profileInput.legalName,
      displayName: profileInput.displayName,
      industry: profileInput.industry,
      headquartersCountry: 'VN',
      companySizeBand: CompanySizeBand.MEDIUM,
      procurementModel: ProcurementModel.HYBRID,
      operatingCountries: [],
      strategicPriorities: [],
      businessConstraints: [],
      revisionNumber: 1,
      deletedAt: null,
    });

    await expect(service.create(profileInput, actor)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(revisionRepository.save).not.toHaveBeenCalled();
  });

  it('updates without losing the previous snapshot', async () => {
    await service.create(profileInput, actor);
    const before = revisions[0]?.snapshot;

    const updated = await service.update(
      { expectedRevisionNumber: 1, strategicPriorities: ['Lower supply risk'] },
      actor,
    );

    expect(updated.strategicPriorities).toEqual(['Lower supply risk']);
    expect(updated.revisionNumber).toBe(2);
    expect(revisions).toHaveLength(2);
    expect(revisions[0]?.snapshot).toEqual(before);
    expect(revisions[1]).toMatchObject({
      action: 'UPDATED',
      revisionNumber: 2,
      changedBy: actor.userId,
    });
  });

  it('soft-deletes, hides and can restore the singleton without removing revisions', async () => {
    await service.create(profileInput, actor);

    await expect(service.softDelete(actor)).resolves.toEqual({ deleted: true });
    expect(await service.findActive()).toBeNull();
    expect(storedProfile?.deletedAt).toBeInstanceOf(Date);

    const restored = await service.create(profileInput, actor);
    expect(restored.deletedAt).toBeNull();
    expect(restored.revisionNumber).toBe(3);
    expect(revisions.map((revision) => revision?.action)).toEqual([
      'CREATED',
      'DELETED',
      'RESTORED',
    ]);
  });

  it('rejects updates when no active profile exists', async () => {
    await expect(
      service.update({ expectedRevisionNumber: 1, displayName: 'Updated' }, actor),
    ).rejects.toThrow('Chưa thiết lập hồ sơ doanh nghiệp.');
  });

  it('rejects a stale revision without saving the profile, revision or audit event', async () => {
    await service.create(profileInput, actor);
    await service.update(
      { expectedRevisionNumber: 1, displayName: 'Current Company Name' },
      actor,
    );
    const original = storedProfile;
    const existingRevisionCount = revisions.length;
    profileRepository.save.mockClear();
    revisionRepository.save.mockClear();
    auditLogsService.log.mockClear();

    const error = await service
      .update(
        { expectedRevisionNumber: 1, displayName: 'Stale update' },
        actor,
      )
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ConflictException);
    expect(error).toMatchObject({ status: 409 });
    expect(storedProfile).toBe(original);
    expect(storedProfile?.displayName).toBe('Current Company Name');
    expect(storedProfile?.revisionNumber).toBe(2);
    expect(revisions).toHaveLength(existingRevisionCount);
    expect(profileRepository.save).not.toHaveBeenCalled();
    expect(revisionRepository.save).not.toHaveBeenCalled();
    expect(auditLogsService.log).not.toHaveBeenCalled();
  });
});
