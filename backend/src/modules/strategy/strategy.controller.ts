import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../common/constants/roles.enum';
import { StrategyService } from './strategy.service';
import {
  CalculateAlignmentGapDto,
  DecisionGateDto,
  InventoryCheckDto,
  KraljicRelativeDto,
  TcoSimulateDto,
} from './dto/procurefit.dto';
import {
  ClassifyKraljicDto,
  CreateStrategyOptionDto,
  GenerateRecommendationsDto,
  GenerateSwotDto,
  QueryStrategyRecommendationsDto,
} from './dto/strategy.dto';
import { ProcureFitCalculator } from './procurefit-calculator';

const WRITE_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
  RoleCode.PROCUREMENT_ANALYST,
];

@ApiTags('Procurement Strategy')
@ApiBearerAuth()
@Controller('strategy')
export class StrategyController {
  constructor(private readonly strategyService: StrategyService) {}

  // SWOT
  @Get('swot')
  findAllSwot(@Query('scope') scope?: string) {
    return this.strategyService.findAllSwot(scope === 'company-wide');
  }

  @Post('swot/generate')
  @Roles(...WRITE_ROLES)
  generateSwot(@Body() dto: GenerateSwotDto, @Req() req: { user?: { sub?: string } }) {
    return this.strategyService.generateSwot(dto, req.user?.sub);
  }

  // Kraljic Matrix
  @Get('kraljic')
  findAllKraljic(@Query('period') period?: string) {
    return this.strategyService.findAllKraljic(period);
  }

  @Post('kraljic/classify')
  @Roles(...WRITE_ROLES)
  classifyKraljic(@Body() dto: ClassifyKraljicDto, @Req() req: { user?: { sub?: string } }) {
    return this.strategyService.classifyKraljic(dto.period ?? '2026-Q4', req.user?.sub);
  }

  // Strategy Options Evaluation
  @Get('options')
  findAllOptions(@Query('itemId') itemId?: string) {
    return this.strategyService.findAllOptions(itemId);
  }

  @Post('options')
  @Roles(...WRITE_ROLES)
  createOption(@Body() dto: CreateStrategyOptionDto, @Req() req: { user?: { sub?: string } }) {
    return this.strategyService.createOption(dto, req.user?.sub);
  }

  // Recommendations
  @Get('recommendations')
  findAllRecommendations(@Query() query: QueryStrategyRecommendationsDto) {
    return this.strategyService.findAllRecommendations(query.itemId, query.period);
  }

  @Post('recommendations/generate')
  @Roles(...WRITE_ROLES)
  generateRecommendations(
    @Body() dto: GenerateRecommendationsDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.strategyService.generateRecommendations(dto, req.user?.sub);
  }
  @Post('kraljic/relative')
computeRelativeKraljic(@Body() dto: KraljicRelativeDto) {
  return ProcureFitCalculator.computeRelativeKraljic(dto);
}

@Post('alignment-gap')
computeAlignmentGap(@Body() dto: CalculateAlignmentGapDto) {
  return ProcureFitCalculator.computeAlignmentGap(dto);
}

@Post('tco/simulate')
simulateTco(@Body() dto: TcoSimulateDto) {
  return this.strategyService.simulateTco(dto);
}

@Post('inventory-check')
inventoryCheck(@Body() dto: InventoryCheckDto) {
  return ProcureFitCalculator.computeInventoryCheck(dto);
}

@Post('decision-gate')
decisionGate(@Body() dto: DecisionGateDto) {
  return ProcureFitCalculator.computeDecisionGate(dto);
}
}