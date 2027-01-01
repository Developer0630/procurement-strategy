import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SwotQuadrant, SwotScope } from '../../strategy/entities/swot.enums';
import {
  RESEARCH_COUNTRIES,
  ResearchReviewStatus,
} from '../research.enums';

export class ResearchFiltersDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(new Date().getFullYear())
  year?: number;

  @IsOptional()
  @IsIn(Object.keys(RESEARCH_COUNTRIES))
  countryCode?: string;
}

export class CreateResearchRunDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  query: string;

  @IsEnum(SwotScope)
  scope: SwotScope;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  period: string;

  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ResearchFiltersDto)
  filters?: ResearchFiltersDto;
}

export class CreateManualResearchSourceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  url: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  excerpt: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  publisher?: string;

  @IsOptional()
  @IsDateString()
  publicationDate?: string;

  @IsOptional()
  @IsIn(Object.keys(RESEARCH_COUNTRIES))
  countryCode?: string;
}

export class SynthesizeResearchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsUUID(undefined, { each: true })
  resultIds: string[];

  @IsBoolean()
  confirmSourceDataSharing: boolean;

  @IsBoolean()
  confirmUploadDataSharing: boolean;
}

export class ResearchDecisionDto {
  @IsUUID()
  suggestionId: string;

  @IsEnum(ResearchReviewStatus)
  status: ResearchReviewStatus;

  @IsOptional()
  @IsEnum(SwotQuadrant)
  quadrant?: SwotQuadrant;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reviewedFactor?: string;

  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID(undefined, { each: true })
  evidenceResultIds: string[];
}

export class ReviewResearchSuggestionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ResearchDecisionDto)
  decisions: ResearchDecisionDto[];
}

export class SaveResearchSourcesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsUUID(undefined, { each: true })
  resultIds: string[];
}

export class ResearchHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class SuggestResearchQueriesDto {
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
