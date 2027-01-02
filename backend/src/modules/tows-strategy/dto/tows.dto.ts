import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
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
  TowsQuadrant,
  TowsStrategyOrigin,
  TowsStrategyPriority,
} from '../tows-strategy.enums';

export class CreateTowsStrategyDto {
  @ApiProperty({ enum: TowsQuadrant, example: TowsQuadrant.SO })
  @IsEnum(TowsQuadrant)
  quadrant: TowsQuadrant;

  @ApiProperty({ maxLength: 250 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  rationale: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  evidenceSummary?: string | null;

  @ApiPropertyOptional({
    enum: TowsStrategyPriority,
    default: TowsStrategyPriority.MEDIUM,
  })
  @IsOptional()
  @IsEnum(TowsStrategyPriority)
  priority?: TowsStrategyPriority;

  @ApiPropertyOptional({
    enum: TowsStrategyOrigin,
    default: TowsStrategyOrigin.USER_ENTERED,
  })
  @IsOptional()
  @IsEnum(TowsStrategyOrigin)
  origin?: TowsStrategyOrigin;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiProperty({
    type: [String],
    description:
      'UUIDs of SWOT factors belonging to the same SWOT Analysis and matching the target quadrant (SO/WO/ST/WT).',
  })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  swotFactorIds: string[];
}

export class CreateTowsMatrixDto {
  @ApiProperty({
    format: 'uuid',
    description:
      'Target SWOT Analysis ID. Scope, itemId, and period are strictly inherited from this SWOT Analysis.',
  })
  @IsUUID('4')
  swotAnalysisId: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;

  @ApiPropertyOptional({ type: [CreateTowsStrategyDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CreateTowsStrategyDto)
  strategies?: CreateTowsStrategyDto[];
}

export class UpdateTowsStrategyDto {
  @ApiPropertyOptional({ enum: TowsQuadrant })
  @IsOptional()
  @IsEnum(TowsQuadrant)
  quadrant?: TowsQuadrant;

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
  description?: string;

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
  evidenceSummary?: string | null;

  @ApiPropertyOptional({ enum: TowsStrategyPriority })
  @IsOptional()
  @IsEnum(TowsStrategyPriority)
  priority?: TowsStrategyPriority;

  @ApiPropertyOptional({ enum: TowsStrategyOrigin })
  @IsOptional()
  @IsEnum(TowsStrategyOrigin)
  origin?: TowsStrategyOrigin;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Updated SWOT factor IDs (replaces factor links in the new append-only matrix version).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  swotFactorIds?: string[];

  @ApiPropertyOptional({
    maxLength: 5000,
    description: 'Optional version note recorded on the newly created TOWS matrix version.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  versionNotes?: string | null;
}

export class QueryTowsMatricesDto {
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
