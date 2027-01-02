import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
import { SwotScope } from '../../strategy/entities/swot.enums';
import {
  StrategyProposalStatus,
  TowsQuadrant,
  TowsStrategyPriority,
} from '../tows-strategy.enums';

const FACTUAL_SOURCE_TYPES = [
  'SWOT_FACTOR',
  'TOWS_STRATEGY',
  'COMPANY_PROFILE',
  'TCO',
  'MASTER_DATA',
  'RESEARCH_SOURCE',
] as const;

export class FactualBasisItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  statement: string;

  @ApiProperty({ enum: FACTUAL_SOURCE_TYPES })
  @IsIn(FACTUAL_SOURCE_TYPES)
  sourceType: (typeof FACTUAL_SOURCE_TYPES)[number];

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  referenceId: string;
}

export class GenerateRecommendationPreviewDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  swotAnalysisId: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  towsMatrixId?: string;

  @ApiPropertyOptional({
    description:
      'Optional subset of confirmed Research Source IDs to include in LLM context (must satisfy consent flags).',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  researchSourceIds?: string[];

  @ApiProperty({
    default: false,
    description:
      'Explicit user consent to share confirmed Research source excerpts with the external LLM provider.',
  })
  @IsBoolean()
  confirmSourceDataSharing: boolean;

  @ApiProperty({
    default: false,
    description:
      'Explicit user consent to share uploaded Research text excerpts with the external LLM provider.',
  })
  @IsBoolean()
  confirmUploadDataSharing: boolean;
}

export class ConfirmProposalItemDto {
  @ApiProperty({ maxLength: 250 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title: string;

  @ApiPropertyOptional({ enum: TowsQuadrant })
  @IsOptional()
  @IsEnum(TowsQuadrant)
  towsQuadrant?: TowsQuadrant | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  towsStrategyId?: string | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  summary: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  rationale: string;

  @ApiProperty({ type: [FactualBasisItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => FactualBasisItemDto)
  factualBasis: FactualBasisItemDto[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  aiInferences: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  actionPlan?: string | null;

  @ApiPropertyOptional({
    enum: TowsStrategyPriority,
    default: TowsStrategyPriority.MEDIUM,
  })
  @IsOptional()
  @IsEnum(TowsStrategyPriority)
  priority?: TowsStrategyPriority;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  swotFactorIds: string[];
}

export class ConfirmRecommendationPreviewDto {
  @ApiProperty({
    description: 'Signed preview token returned by POST /strategy/recommendations/preview.',
  })
  @IsString()
  @IsNotEmpty()
  previewToken: string;

  @ApiPropertyOptional({
    type: [Number],
    description:
      'Optional 0-based indexes selecting which signed preview recommendations to persist.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  @Min(0, { each: true })
  selectedIndexes?: number[];

  @ApiPropertyOptional({ type: [ConfirmProposalItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ConfirmProposalItemDto)
  proposals?: ConfirmProposalItemDto[];
}

export class QueryRecommendationRunsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  swotAnalysisId?: string;

  @ApiPropertyOptional({ enum: SwotScope })
  @IsOptional()
  @IsEnum(SwotScope)
  scope?: SwotScope;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  itemId?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  period?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class QueryStrategyProposalsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  swotAnalysisId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  recommendationRunId?: string;

  @ApiPropertyOptional({ enum: SwotScope })
  @IsOptional()
  @IsEnum(SwotScope)
  scope?: SwotScope;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  itemId?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  period?: string;

  @ApiPropertyOptional({ enum: StrategyProposalStatus })
  @IsOptional()
  @IsEnum(StrategyProposalStatus)
  status?: StrategyProposalStatus;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class UpdateStrategyProposalDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion: number;

  @ApiPropertyOptional({ maxLength: 250 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  rationale?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  actionPlan?: string | null;

  @ApiPropertyOptional({ enum: TowsStrategyPriority })
  @IsOptional()
  @IsEnum(TowsStrategyPriority)
  priority?: TowsStrategyPriority;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}

export class EvaluateStrategyProposalDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  suitabilityScore: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  impactScore: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  feasibilityScore: number;

  @ApiPropertyOptional({ maxLength: 5000 })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  evaluationNotes?: string | null;
}

export class SubmitProposalReviewDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion: number;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}

export class DecideStrategyProposalDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion: number;

  @ApiProperty({ enum: [StrategyProposalStatus.ACCEPTED, StrategyProposalStatus.REJECTED] })
  @IsIn([StrategyProposalStatus.ACCEPTED, StrategyProposalStatus.REJECTED])
  decision: StrategyProposalStatus.ACCEPTED | StrategyProposalStatus.REJECTED;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}

export class ReviseStrategyProposalDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion: number;

  @ApiPropertyOptional({ maxLength: 250 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  rationale?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  actionPlan?: string | null;

  @ApiPropertyOptional({ enum: TowsStrategyPriority })
  @IsOptional()
  @IsEnum(TowsStrategyPriority)
  priority?: TowsStrategyPriority;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}
