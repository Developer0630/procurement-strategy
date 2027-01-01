import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../common/constants/roles.enum';
import {
  CreateManualResearchSourceDto,
  CreateResearchRunDto,
  ResearchHistoryQueryDto,
  ReviewResearchSuggestionsDto,
  SaveResearchSourcesDto,
  SuggestResearchQueriesDto,
  SynthesizeResearchDto,
} from './dto/research.dto';
import { ResearchService } from './research.service';

const RESEARCH_WRITE_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
  RoleCode.PROCUREMENT_ANALYST,
];

@ApiTags('AI Research')
@ApiBearerAuth()
@Controller('strategy/research')
export class ResearchController {
  constructor(private readonly researchService: ResearchService) {}

  @Post('query-suggestions')
  @Roles(...RESEARCH_WRITE_ROLES)
  suggestQueries(
    @Body() dto: SuggestResearchQueriesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.suggestQueries(dto, user.userId);
  }

  @Get('runs')
  findRuns(
    @Query() query: ResearchHistoryQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.findRuns(query, user.userId);
  }

  @Post('runs')
  @Roles(...RESEARCH_WRITE_ROLES)
  createRun(
    @Body() dto: CreateResearchRunDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.createRun(dto, user.userId);
  }

  @Get('runs/:runId')
  findRun(
    @Param('runId', ParseUUIDPipe) runId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.findRun(runId, user.userId);
  }

  @Post('runs/:runId/search')
  @Roles(...RESEARCH_WRITE_ROLES)
  searchRun(
    @Param('runId', ParseUUIDPipe) runId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.searchRun(runId, user.userId);
  }

  @Post('runs/:runId/manual-sources')
  @Roles(...RESEARCH_WRITE_ROLES)
  addManualSource(
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() dto: CreateManualResearchSourceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.addManualSource(runId, dto, user.userId);
  }

  @Post('runs/:runId/uploads')
  @Roles(...RESEARCH_WRITE_ROLES)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 128 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!/\.txt$/i.test(file.originalname) || file.mimetype !== 'text/plain') {
          return callback(
            new BadRequestException('Chỉ hỗ trợ file .txt có MIME text/plain.'),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  uploadText(
    @Param('runId', ParseUUIDPipe) runId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.addTextUpload(runId, file, user.userId);
  }

  @Post('runs/:runId/synthesis')
  @Roles(...RESEARCH_WRITE_ROLES)
  synthesize(
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() dto: SynthesizeResearchDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.synthesize(runId, dto, user.userId);
  }

  @Post('runs/:runId/sources')
  @Roles(...RESEARCH_WRITE_ROLES)
  saveSources(
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() dto: SaveResearchSourcesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.saveSelectedSources(runId, dto, user.userId);
  }

  @Post('runs/:runId/review')
  @Roles(...RESEARCH_WRITE_ROLES)
  reviewSuggestions(
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() dto: ReviewResearchSuggestionsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.reviewSuggestions(runId, dto, user.userId);
  }

  @Post('runs/:runId/swot')
  @Roles(...RESEARCH_WRITE_ROLES)
  importReviewedSwot(
    @Param('runId', ParseUUIDPipe) runId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.researchService.importReviewedSwot(runId, user.userId);
  }
}
