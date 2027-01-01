import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CompanySizeBand,
  ProcurementModel,
} from './company-profile.enums';
import {
  CreateCompanyProfileDto,
  UpdateCompanyProfileDto,
} from './dto/company-profile.dto';

describe('Company Profile DTO validation', () => {
  it('accepts valid required fields and optional lists', async () => {
    const dto = plainToInstance(CreateCompanyProfileDto, {
      legalName: 'Example Ltd',
      displayName: 'Example',
      industry: 'Manufacturing',
      headquartersCountry: 'VN',
      companySizeBand: CompanySizeBand.SMALL,
      procurementModel: ProcurementModel.CENTRALIZED,
      operatingCountries: ['VN', 'SG'],
      strategicPriorities: ['Resilience'],
      businessConstraints: [],
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects invalid country codes, unsupported enums and duplicate countries', async () => {
    const dto = plainToInstance(CreateCompanyProfileDto, {
      legalName: 'Example Ltd',
      displayName: 'Example',
      industry: 'Manufacturing',
      headquartersCountry: 'Vietnam',
      companySizeBand: 'GLOBAL',
      procurementModel: 'UNKNOWN_MODEL',
      operatingCountries: ['VN', 'VN'],
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'headquartersCountry',
        'companySizeBand',
        'procurementModel',
        'operatingCountries',
      ]),
    );
  });

  it('rejects attempts to clear required fields with blank values in PATCH', async () => {
    const dto = plainToInstance(UpdateCompanyProfileDto, {
      expectedRevisionNumber: 1,
      displayName: ' ',
      industry: '',
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['displayName', 'industry']),
    );
  });

  it('requires a positive integer expected revision for PATCH', async () => {
    const missingRevision = plainToInstance(UpdateCompanyProfileDto, {
      displayName: 'Updated',
    });
    const fractionalRevision = plainToInstance(UpdateCompanyProfileDto, {
      expectedRevisionNumber: 1.5,
      displayName: 'Updated',
    });

    expect((await validate(missingRevision)).map((error) => error.property)).toContain(
      'expectedRevisionNumber',
    );
    expect((await validate(fractionalRevision)).map((error) => error.property)).toContain(
      'expectedRevisionNumber',
    );
  });
});
