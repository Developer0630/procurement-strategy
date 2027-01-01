import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class GenerateSwotDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  period?: string;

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