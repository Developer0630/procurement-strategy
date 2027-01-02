import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
  ConfirmRecommendationPreviewDto,
  GenerateRecommendationPreviewDto,
  QueryRecommendationRunsDto,
} from './dto/recommendation-proposal.dto';
import { StrategyRecommendationService } from './strategy-recommendation.service';

const RECOMMENDATION_WRITE_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
  RoleCode.PROCUREMENT_ANALYST,
];

@ApiTags('AI Strategy Recommendations')
@ApiBearerAuth()
@Controller('strategy/recommendations')
export class StrategyRecommendationController {
  constructor(
    private readonly recommendationService: StrategyRecommendationService,
  ) {}

  @Post('preview')
  @Roles(...RECOMMENDATION_WRITE_ROLES)
  @ApiOperation({
    summary:
      'Generate grounded AI strategy recommendation preview (does NOT persist to database)',
  })
  generatePreview(@Body() dto: GenerateRecommendationPreviewDto) {
    return this.recommendationService.generatePreview(dto);
  }

  @Post('confirm')
  @Roles(...RECOMMENDATION_WRITE_ROLES)
  @ApiOperation({
    summary:
      'Confirm a signed AI recommendation preview and persist run, proposals, factor links, and initial decision history atomically',
  })
  confirmPreview(
    @Body() dto: ConfirmRecommendationPreviewDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.recommendationService.confirmPreview(dto, actor.userId);
  }

  @Get('runs')
  @ApiOperation({ summary: 'List confirmed AI recommendation runs' })
  listRuns(@Query() query: QueryRecommendationRunsDto) {
    return this.recommendationService.listRuns(query);
  }

  @Get('runs/:runId')
  @ApiOperation({ summary: 'Get AI recommendation run detail' })
  getRunDetail(@Param('runId', ParseUUIDPipe) runId: string) {
    return this.recommendationService.getRunDetail(runId);
  }
}
