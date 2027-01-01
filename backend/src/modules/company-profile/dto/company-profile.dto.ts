import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Min,
  MaxLength,
} from 'class-validator';
import {
  CompanySizeBand,
  ProcurementModel,
} from '../company-profile.enums';

const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;

export class CreateCompanyProfileDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(200)
  legalName: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(150)
  displayName: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationCode?: string | null;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(150)
  industry: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  subIndustry?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  businessDescription?: string | null;

  @IsString()
  @Matches(COUNTRY_CODE_PATTERN, {
    message: 'headquartersCountry must be an uppercase ISO 3166-1 alpha-2 code.',
  })
  headquartersCountry: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(COUNTRY_CODE_PATTERN, {
    each: true,
    message: 'operatingCountries entries must be uppercase ISO 3166-1 alpha-2 codes.',
  })
  operatingCountries?: string[];

  @IsEnum(CompanySizeBand)
  companySizeBand: CompanySizeBand;

  @IsEnum(ProcurementModel)
  procurementModel: ProcurementModel;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  strategicPriorities?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  businessConstraints?: string[];
}

export class UpdateCompanyProfileDto {
  @IsInt()
  @Min(1)
  expectedRevisionNumber: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(200)
  legalName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(150)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationCode?: string | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(150)
  industry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  subIndustry?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  businessDescription?: string | null;

  @IsOptional()
  @IsString()
  @Matches(COUNTRY_CODE_PATTERN, {
    message: 'headquartersCountry must be an uppercase ISO 3166-1 alpha-2 code.',
  })
  headquartersCountry?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(COUNTRY_CODE_PATTERN, {
    each: true,
    message: 'operatingCountries entries must be uppercase ISO 3166-1 alpha-2 codes.',
  })
  operatingCountries?: string[];

  @IsOptional()
  @IsEnum(CompanySizeBand)
  companySizeBand?: CompanySizeBand;

  @IsOptional()
  @IsEnum(ProcurementModel)
  procurementModel?: ProcurementModel;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  strategicPriorities?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  businessConstraints?: string[];
}
