import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsUrl,
  IsString,
  IsUUID,
  MaxLength,
  Max,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SourceType, SwotScope } from '../entities/swot.enums';

export class GenerateSwotDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  period?: string;

  @IsOptional()
  @IsEnum(SwotScope)
  scope?: SwotScope;

  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  extraStrengths?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  extraWeaknesses?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  extraOpportunities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  extraThreats?: string[];

  @IsOptional()
  @IsString()
  notes?: string;
}

export class QuerySwotReportsDto {
  @IsEnum(SwotScope)
  scope: SwotScope;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  period: string;

  @IsOptional()
  @IsUUID()
  itemId?: string;
}

export class CreateSourceDto {
  @IsEnum(SourceType)
  sourceType: SourceType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  publisher?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  referenceCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  url?: string;

  @IsOptional()
  @IsString()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'publicationDate must use YYYY-MM-DD format',
  })
  publicationDate?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;
}

export class QuerySourcesDto {
  @IsOptional()
  @IsEnum(SourceType)
  sourceType?: SourceType;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

export class CreateSwotEvidenceDto {
  @IsUUID()
  sourceId: string;

  @IsString()
  @IsNotEmpty()
  excerpt: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  locator?: string;
}

export class ClassifyKraljicDto {
  @IsOptional()
  @IsString()
  period?: string;
}

export class CriteriaScoresDto {
  @Type(() => Number) @IsNumber() @Min(0) @Max(10)
  price: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(10)
  quality: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(10)
  capacity: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(10)
  leadTime: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(10)
  logisticsCost: number;

  @Type(() => Number) @IsNumber() @Min(0) @Max(10)
  risk: number;
}

export class CreateStrategyOptionDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(['SINGLE_SOURCE', 'MULTI_SOURCE', 'DOMESTIC', 'INTERNATIONAL', 'HYBRID'])
  sourcingType: 'SINGLE_SOURCE' | 'MULTI_SOURCE' | 'DOMESTIC' | 'INTERNATIONAL' | 'HYBRID';

  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsObject()
  @ValidateNested()
  @Type(() => CriteriaScoresDto)
  criteriaScores: CriteriaScoresDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CriteriaScoresDto)
  weights?: CriteriaScoresDto;

  @IsOptional()
  @IsString()
  pros?: string;

  @IsOptional()
  @IsString()
  cons?: string;

  @IsOptional()
  @IsString()
  riskNotes?: string;
}

export class GenerateRecommendationsDto {
  @IsOptional()
  @IsString()
  @MaxLength(30)
  period?: string;

  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @IsUUID()
  swotAnalysisId?: string;
}

export class QueryStrategyRecommendationsDto {
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  period?: string;
}