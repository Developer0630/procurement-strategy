import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsString,
  IsUUID,
  IsNotEmpty,
  MaxLength,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class DeptScoresDto {
  @Type(() => Number) @IsNumber() @Min(1) @Max(5) leverage: number;
  @Type(() => Number) @IsNumber() @Min(1) @Max(5) supplyRisk: number;
  @Type(() => Number) @IsNumber() @Min(1) @Max(5) marketOpp: number;
  @Type(() => Number) @IsNumber() @Min(1) @Max(5) priceVol: number;
}

export class CalculateAlignmentGapDto {
  @ValidateNested() @Type(() => DeptScoresDto) finance: DeptScoresDto;
  @ValidateNested() @Type(() => DeptScoresDto) ops: DeptScoresDto;
  @ValidateNested() @Type(() => DeptScoresDto) procurement: DeptScoresDto;
}

export class TcoSimulateDto {
  @Type(() => Number) @IsNumber() @Min(0) unitPrice: number;
  @Type(() => Number) @IsNumber() @Min(0) annualQty: number;
  @Type(() => Number) @IsNumber() @Min(0) leadTimeGlobalDays: number;
  @IsUUID() itemId: string;
  @IsString() @IsNotEmpty() @MaxLength(20) period: string;

  @Type(() => Number) @IsNumber() @Min(0) @Max(100) localSharePct: number;
  @Type(() => Number) @IsNumber() localDeltaPct: number;
  @Type(() => Number) @IsNumber() @Min(0) leadTimeLocalDays: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(100) holdRatePct: number;
  @Type(() => Number) @IsNumber() @Min(0) safetyStockADays: number;
  @Type(() => Number) @IsNumber() @Min(0) safetyStockBDays: number;
  @Type(() => Number) @IsNumber() @Min(0) adminPerSupplier: number;
  @Type(() => Number) @IsNumber() @Min(0) downtimePerDay: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) probA: number;
  @Type(() => Number) @IsNumber() @Min(0) daysA: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) probB: number;
  @Type(() => Number) @IsNumber() @Min(0) daysB: number;
  @Type(() => Number) @IsNumber() @Min(0) swQa: number;
  @Type(() => Number) @IsNumber() @Min(0) swTrial: number;
  @Type(() => Number) @IsNumber() @Min(0) swAudit: number;
}

export class InventoryCheckDto {
  @Type(() => Number) @IsNumber() @Min(0) annualQty: number;
  @Type(() => Number) @IsNumber() @Min(0) leadTimeGlobalDays: number;
  @Type(() => Number) @IsNumber() @Min(0) currentStock: number;
}

export class DecisionGateDto {
  @IsBoolean() hasNoAlignmentConflict: boolean;
  @IsBoolean() hasAcceptedSourcedOT: boolean;
  @Type(() => Number) @IsNumber() @Min(0) unitPrice: number;
  @Type(() => Number) @IsNumber() @Min(0) annualQty: number;
  @Type(() => Number) @IsNumber() @Min(0) currentStock: number;
  @Type(() => Number) @IsNumber() @Min(0) leadTimeGlobalDays: number;
  @IsString() demandVolatility: string;
}

export class KraljicItemInputDto {
  @IsString() code: string;
  @IsString() name: string;
  @Type(() => Number) @IsNumber() @Min(0) unitPrice: number;
  @Type(() => Number) @IsNumber() @Min(0) annualQty: number;
  @Type(() => Number) @IsNumber() @Min(1) supplierCount: number;
  @Type(() => Number) @IsNumber() @Min(0) leadTimeDays: number;
  @IsEnum(['High', 'Medium', 'Low']) criticality: 'High' | 'Medium' | 'Low';
  @IsEnum(['High', 'Medium', 'Low']) supplyRisk: 'High' | 'Medium' | 'Low';
}

export class KraljicRelativeDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => KraljicItemInputDto)
  items: KraljicItemInputDto[];
}