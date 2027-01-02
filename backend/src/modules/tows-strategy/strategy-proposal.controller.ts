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
  DecideStrategyProposalDto,
  EvaluateStrategyProposalDto,
  QueryStrategyProposalsDto,
  ReviseStrategyProposalDto,
  SubmitProposalReviewDto,
  UpdateStrategyProposalDto,
} from './dto/recommendation-proposal.dto';
import { StrategyProposalService } from './strategy-proposal.service';

const PROPOSAL_EDIT_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
  RoleCode.PROCUREMENT_ANALYST,
];

const PROPOSAL_DECISION_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
];

@ApiTags('Strategy Proposals & Decisions')
@ApiBearerAuth()
@Controller('strategy/proposals')
export class StrategyProposalController {
  constructor(private readonly proposalService: StrategyProposalService) {}

  @Get()
  @ApiOperation({ summary: 'List strategy proposals' })
  listProposals(@Query() query: QueryStrategyProposalsDto) {
    return this.proposalService.listProposals(query);
  }

  @Get(':proposalId')
  @ApiOperation({ summary: 'Get strategy proposal detail with linked SWOT factors and decision history' })
  getProposalDetail(@Param('proposalId', ParseUUIDPipe) proposalId: string) {
    return this.proposalService.getProposalDetail(proposalId);
  }

  @Patch(':proposalId')
  @Roles(...PROPOSAL_EDIT_ROLES)
  @ApiOperation({
    summary: 'Update editable strategy proposal (PROPOSED or REVISED only; optimistic concurrency checked)',
  })
  updateProposal(
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Body() dto: UpdateStrategyProposalDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.proposalService.updateProposal(proposalId, dto, actor.userId);
  }

  @Patch(':proposalId/evaluate')
  @Roles(...PROPOSAL_EDIT_ROLES)
  @ApiOperation({
    summary:
      'Evaluate proposal independently on Suitability, Impact, and Feasibility (1–5 each; no composite score)',
  })
  evaluateProposal(
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Body() dto: EvaluateStrategyProposalDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.proposalService.evaluateProposal(proposalId, dto, actor.userId);
  }

  @Post(':proposalId/submit-review')
  @Roles(...PROPOSAL_EDIT_ROLES)
  @ApiOperation({ summary: 'Submit proposal for management review (PROPOSED/REVISED -> UNDER_REVIEW)' })
  submitForReview(
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Body() dto: SubmitProposalReviewDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.proposalService.submitForReview(proposalId, dto, actor.userId);
  }

  @Post(':proposalId/decide')
  @Roles(...PROPOSAL_DECISION_ROLES)
  @ApiOperation({
    summary: 'Final ACCEPT or REJECT decision (SYSTEM_ADMIN and PROCUREMENT_MANAGER only)',
  })
  decideProposal(
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Body() dto: DecideStrategyProposalDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.proposalService.decideProposal(proposalId, dto, actor);
  }

  @Post(':proposalId/revise')
  @Roles(...PROPOSAL_EDIT_ROLES)
  @ApiOperation({
    summary: 'Revise a proposal from UNDER_REVIEW or REVISED/REJECTED while preserving append-only decision history',
  })
  reviseProposal(
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Body() dto: ReviseStrategyProposalDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.proposalService.reviseProposal(proposalId, dto, actor.userId);
  }

  @Get(':proposalId/decisions')
  @ApiOperation({ summary: 'Get append-only decision history for a strategy proposal' })
  getDecisionHistory(@Param('proposalId', ParseUUIDPipe) proposalId: string) {
    return this.proposalService.getDecisionHistory(proposalId);
  }
}
