import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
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
  CreateSourceDto,
  CreateSwotEvidenceDto,
  GenerateRecommendationsDto,
  GenerateSwotDto,
  QuerySourcesDto,
  QuerySwotReportsDto,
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

  @Get('swot/reports')
  findSwotReports(@Query() query: QuerySwotReportsDto) {
    return this.strategyService.findSwotReports(query);
  }

  @Post('swot/generate')
  @Roles(...WRITE_ROLES)
  generateSwot(@Body() dto: GenerateSwotDto, @Req() req: { user?: { sub?: string } }) {
    return this.strategyService.generateSwot(dto, req.user?.sub);
  }

  @Get('sources')
  findSources(@Query() query: QuerySourcesDto) {
    return this.strategyService.findSources(query);
  }

  @Post('sources')
  @Roles(...WRITE_ROLES)
  createSource(@Body() dto: CreateSourceDto, @Req() req: { user?: { sub?: string } }) {
    return this.strategyService.createSource(dto, req.user?.sub);
  }

  @Patch('sources/:sourceId/archive')
  @Roles(...WRITE_ROLES)
  archiveSource(
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.strategyService.archiveSource(sourceId, req.user?.sub);
  }

  @Get('swot/factors/:factorId/evidence')
  findFactorEvidence(@Param('factorId', ParseUUIDPipe) factorId: string) {
    return this.strategyService.findFactorEvidence(factorId);
  }

  @Post('swot/factors/:factorId/evidence')
  @Roles(...WRITE_ROLES)
  addSwotEvidence(
    @Param('factorId', ParseUUIDPipe) factorId: string,
    @Body() dto: CreateSwotEvidenceDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.strategyService.addSwotEvidence(factorId, dto, req.user?.sub);
  }

  @Get('sources/:sourceId/evidence')
  findSourceEvidence(@Param('sourceId', ParseUUIDPipe) sourceId: string) {
    return this.strategyService.findSourceEvidence(sourceId);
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