import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '../../common/constants/roles.enum';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  CreateTowsMatrixDto,
  CreateTowsStrategyDto,
  QueryTowsMatricesDto,
  UpdateTowsStrategyDto,
} from './dto/tows.dto';
import { TowsService } from './tows.service';

const TOWS_WRITE_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
  RoleCode.PROCUREMENT_ANALYST,
];

@ApiTags('TOWS Matrix')
@ApiBearerAuth()
@Controller('strategy/tows')
export class TowsController {
  constructor(private readonly towsService: TowsService) {}

  @Post('matrices')
  @Roles(...TOWS_WRITE_ROLES)
  @ApiOperation({
    summary:
      'Create a new append-only TOWS Matrix version from an existing SWOT Analysis',
  })
  createMatrix(
    @Body() dto: CreateTowsMatrixDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.towsService.createMatrix(dto, actor.userId);
  }

  @Get('matrices')
  @ApiOperation({ summary: 'List TOWS Matrices filtered by SWOT, scope, item, or period' })
  listMatrices(@Query() query: QueryTowsMatricesDto) {
    return this.towsService.listMatrices(query);
  }

  @Get('swot/:swotAnalysisId/history')
  @ApiOperation({
    summary: 'Get append-only TOWS Matrix version history for a SWOT Analysis',
  })
  getVersionHistory(
    @Param('swotAnalysisId', ParseUUIDPipe) swotAnalysisId: string,
  ) {
    return this.towsService.getVersionHistory(swotAnalysisId);
  }

  @Get('matrices/:matrixId')
  @ApiOperation({
    summary: 'Get TOWS Matrix detail including SO/WO/ST/WT strategies and linked SWOT factors',
  })
  getMatrixDetail(@Param('matrixId', ParseUUIDPipe) matrixId: string) {
    return this.towsService.getMatrixDetail(matrixId);
  }

  @Post('matrices/:matrixId/strategies')
  @Roles(...TOWS_WRITE_ROLES)
  @ApiOperation({
    summary:
      'Add a TOWS strategy (SO/WO/ST/WT) using strict append-only versioning (creates a new TOWS Matrix version cloning prior strategies and factor links)',
  })
  addStrategy(
    @Param('matrixId', ParseUUIDPipe) matrixId: string,
    @Body() dto: CreateTowsStrategyDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.towsService.addStrategy(matrixId, dto, actor.userId);
  }

  @Patch('matrices/:matrixId/strategies/:strategyId')
  @Roles(...TOWS_WRITE_ROLES)
  @ApiOperation({
    summary:
      'Update a TOWS strategy using append-only versioning (creates a new TOWS Matrix version without overwriting history)',
  })
  updateStrategyVersioned(
    @Param('matrixId', ParseUUIDPipe) matrixId: string,
    @Param('strategyId', ParseUUIDPipe) strategyId: string,
    @Body() dto: UpdateTowsStrategyDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.towsService.updateStrategyVersioned(
      matrixId,
      strategyId,
      dto,
      actor.userId,
    );
  }
}
