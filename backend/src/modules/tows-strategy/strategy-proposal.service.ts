import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { RoleCode } from '../../common/constants/roles.enum';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  DecideStrategyProposalDto,
  EvaluateStrategyProposalDto,
  QueryStrategyProposalsDto,
  ReviseStrategyProposalDto,
  SubmitProposalReviewDto,
  UpdateStrategyProposalDto,
} from './dto/recommendation-proposal.dto';
import { StrategyProposalDecision } from './entities/strategy-proposal-decision.entity';
import { StrategyProposal } from './entities/strategy-proposal.entity';
import {
  StrategyDecisionActionType,
  StrategyProposalStatus,
} from './tows-strategy.enums';

const DECISION_ROLES: readonly RoleCode[] = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
];

function snapshotProposal(p: StrategyProposal): Record<string, unknown> {
  return {
    title: p.title,
    summary: p.summary,
    rationale: p.rationale,
    actionPlan: p.actionPlan ?? null,
    priority: p.priority,
    suitabilityScore: p.suitabilityScore ?? null,
    impactScore: p.impactScore ?? null,
    feasibilityScore: p.feasibilityScore ?? null,
    evaluationNotes: p.evaluationNotes ?? null,
    status: p.status,
    version: p.version,
    decidedBy: p.decidedBy ?? null,
    decidedAt: p.decidedAt ? p.decidedAt.toISOString() : null,
  };
}

@Injectable()
export class StrategyProposalService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(StrategyProposal)
    private readonly proposalRepository: Repository<StrategyProposal>,
    @InjectRepository(StrategyProposalDecision)
    private readonly decisionRepository: Repository<StrategyProposalDecision>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async listProposals(
    query: QueryStrategyProposalsDto,
  ): Promise<StrategyProposal[]> {
    const qb = this.proposalRepository
      .createQueryBuilder('proposal')
      .leftJoinAndSelect('proposal.factorLinks', 'factorLink')
      .leftJoinAndSelect('factorLink.swotFactor', 'swotFactor')
      .orderBy('proposal.updatedAt', 'DESC')
      .take(query.limit ?? 50);

    if (query.swotAnalysisId) {
      qb.andWhere('proposal.swotAnalysisId = :swotAnalysisId', {
        swotAnalysisId: query.swotAnalysisId,
      });
    }
    if (query.recommendationRunId) {
      qb.andWhere('proposal.recommendationRunId = :recommendationRunId', {
        recommendationRunId: query.recommendationRunId,
      });
    }
    if (query.scope) {
      qb.andWhere('proposal.scope = :scope', { scope: query.scope });
    }
    if (query.itemId) {
      qb.andWhere('proposal.itemId = :itemId', { itemId: query.itemId });
    }
    if (query.period) {
      qb.andWhere('proposal.period = :period', { period: query.period });
    }
    if (query.status) {
      qb.andWhere('proposal.status = :status', { status: query.status });
    }

    return qb.getMany();
  }

  async getProposalDetail(proposalId: string): Promise<StrategyProposal> {
    const proposal = await this.proposalRepository.findOne({
      where: { id: proposalId },
      relations: {
        factorLinks: { swotFactor: true },
        decisions: true,
      },
      order: {
        decisions: { createdAt: 'DESC' },
      },
    });
    if (!proposal) {
      throw new NotFoundException(
        `Không tìm thấy Strategy Proposal "${proposalId}".`,
      );
    }
    return proposal;
  }

  async getDecisionHistory(
    proposalId: string,
  ): Promise<StrategyProposalDecision[]> {
    const exists = await this.proposalRepository.findOne({
      where: { id: proposalId },
      select: ['id'],
    });
    if (!exists) {
      throw new NotFoundException(
        `Không tìm thấy Strategy Proposal "${proposalId}".`,
      );
    }
    return this.decisionRepository.find({
      where: { proposalId },
      order: { createdAt: 'DESC' },
    });
  }

  async updateProposal(
    proposalId: string,
    dto: UpdateStrategyProposalDto,
    actorId: string,
  ): Promise<StrategyProposal> {
    const hasFields =
      dto.title !== undefined ||
      dto.summary !== undefined ||
      dto.rationale !== undefined ||
      dto.actionPlan !== undefined ||
      dto.priority !== undefined;
    if (!hasFields) {
      throw new BadRequestException(
        'Cần cung cấp ít nhất một trường để cập nhật proposal.',
      );
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const proposalsRepo = manager.getRepository(StrategyProposal);
      const decisionsRepo = manager.getRepository(StrategyProposalDecision);

      const proposal = await proposalsRepo.findOne({
        where: { id: proposalId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!proposal) {
        throw new NotFoundException(
          `Không tìm thấy Strategy Proposal "${proposalId}".`,
        );
      }

      if (
        proposal.status !== StrategyProposalStatus.PROPOSED &&
        proposal.status !== StrategyProposalStatus.REVISED
      ) {
        throw new ConflictException(
          `Không thể chỉnh sửa trực tiếp proposal ở trạng thái "${proposal.status}".`,
        );
      }

      this.assertExpectedVersion(proposal, dto.expectedVersion);

      const before = snapshotProposal(proposal);
      if (dto.title !== undefined) proposal.title = dto.title.trim();
      if (dto.summary !== undefined) proposal.summary = dto.summary.trim();
      if (dto.rationale !== undefined) proposal.rationale = dto.rationale.trim();
      if (dto.actionPlan !== undefined) {
        proposal.actionPlan = dto.actionPlan?.trim() || null;
      }
      if (dto.priority !== undefined) proposal.priority = dto.priority;
      proposal.version += 1;

      const saved = await proposalsRepo.save(proposal);
      await decisionsRepo.save(
        decisionsRepo.create({
          proposalId: saved.id,
          previousStatus: saved.status,
          newStatus: saved.status,
          actionType: StrategyDecisionActionType.EDITED,
          comment: dto.comment?.trim() || null,
          snapshotBefore: before,
          snapshotAfter: snapshotProposal(saved),
          actorId,
        }),
      );
      return saved;
    });

    await this.auditLogsService.log({
      userId: actorId,
      action: 'STRATEGY_PROPOSAL_UPDATED',
      entityType: 'STRATEGY_PROPOSAL',
      entityId: updated.id,
      details: { version: updated.version, status: updated.status },
    });

    return updated;
  }

  /**
   * Stores independent 1..5 Suitability, Impact, and Feasibility scores without
   * computing any hardcoded composite/weighted score or GO/HOLD threshold.
   */
  async evaluateProposal(
    proposalId: string,
    dto: EvaluateStrategyProposalDto,
    actorId: string,
  ): Promise<StrategyProposal> {
    for (const [label, score] of [
      ['suitabilityScore', dto.suitabilityScore],
      ['impactScore', dto.impactScore],
      ['feasibilityScore', dto.feasibilityScore],
    ] as const) {
      if (!Number.isInteger(score) || score < 1 || score > 5) {
        throw new BadRequestException(
          `Điểm đánh giá ${label} phải là số nguyên từ 1 đến 5.`,
        );
      }
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const proposalsRepo = manager.getRepository(StrategyProposal);
      const decisionsRepo = manager.getRepository(StrategyProposalDecision);

      const proposal = await proposalsRepo.findOne({
        where: { id: proposalId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!proposal) {
        throw new NotFoundException(
          `Không tìm thấy Strategy Proposal "${proposalId}".`,
        );
      }

      if (
        proposal.status === StrategyProposalStatus.ACCEPTED ||
        proposal.status === StrategyProposalStatus.REJECTED
      ) {
        throw new ConflictException(
          `Không thể đánh giá proposal đã ở trạng thái "${proposal.status}".`,
        );
      }

      this.assertExpectedVersion(proposal, dto.expectedVersion);

      const before = snapshotProposal(proposal);
      proposal.suitabilityScore = dto.suitabilityScore;
      proposal.impactScore = dto.impactScore;
      proposal.feasibilityScore = dto.feasibilityScore;
      proposal.evaluationNotes = dto.evaluationNotes?.trim() || null;
      proposal.version += 1;

      const saved = await proposalsRepo.save(proposal);
      await decisionsRepo.save(
        decisionsRepo.create({
          proposalId: saved.id,
          previousStatus: saved.status,
          newStatus: saved.status,
          actionType: StrategyDecisionActionType.EVALUATED,
          comment: dto.evaluationNotes?.trim() || null,
          snapshotBefore: before,
          snapshotAfter: snapshotProposal(saved),
          actorId,
        }),
      );
      return saved;
    });

    await this.auditLogsService.log({
      userId: actorId,
      action: 'STRATEGY_PROPOSAL_EVALUATED',
      entityType: 'STRATEGY_PROPOSAL',
      entityId: updated.id,
      details: {
        version: updated.version,
        suitabilityScore: updated.suitabilityScore,
        impactScore: updated.impactScore,
        feasibilityScore: updated.feasibilityScore,
      },
    });

    return updated;
  }

  async submitForReview(
    proposalId: string,
    dto: SubmitProposalReviewDto,
    actorId: string,
  ): Promise<StrategyProposal> {
    const updated = await this.dataSource.transaction(async (manager) => {
      const proposalsRepo = manager.getRepository(StrategyProposal);
      const decisionsRepo = manager.getRepository(StrategyProposalDecision);

      const proposal = await proposalsRepo.findOne({
        where: { id: proposalId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!proposal) {
        throw new NotFoundException(
          `Không tìm thấy Strategy Proposal "${proposalId}".`,
        );
      }

      if (
        proposal.status !== StrategyProposalStatus.PROPOSED &&
        proposal.status !== StrategyProposalStatus.REVISED
      ) {
        throw new ConflictException(
          `Chỉ có thể chuyển sang UNDER_REVIEW từ trạng thái PROPOSED hoặc REVISED (hiện tại: "${proposal.status}").`,
        );
      }

      this.assertExpectedVersion(proposal, dto.expectedVersion);

      const before = snapshotProposal(proposal);
      const prevStatus = proposal.status;
      proposal.status = StrategyProposalStatus.UNDER_REVIEW;
      proposal.version += 1;

      const saved = await proposalsRepo.save(proposal);
      await decisionsRepo.save(
        decisionsRepo.create({
          proposalId: saved.id,
          previousStatus: prevStatus,
          newStatus: StrategyProposalStatus.UNDER_REVIEW,
          actionType: StrategyDecisionActionType.SUBMITTED_FOR_REVIEW,
          comment: dto.comment?.trim() || null,
          snapshotBefore: before,
          snapshotAfter: snapshotProposal(saved),
          actorId,
        }),
      );
      return saved;
    });

    await this.auditLogsService.log({
      userId: actorId,
      action: 'STRATEGY_PROPOSAL_SUBMITTED_FOR_REVIEW',
      entityType: 'STRATEGY_PROPOSAL',
      entityId: updated.id,
      details: { version: updated.version },
    });

    return updated;
  }

  async decideProposal(
    proposalId: string,
    dto: DecideStrategyProposalDto,
    actor: AuthUser,
  ): Promise<StrategyProposal> {
    // Defense-in-depth RBAC check at service layer in addition to @Roles guard
    const canDecide = (actor.roles ?? []).some((role) =>
      DECISION_ROLES.includes(role as RoleCode),
    );
    if (!canDecide) {
      throw new ForbiddenException(
        'Chỉ SYSTEM_ADMIN hoặc PROCUREMENT_MANAGER mới có quyền ACCEPT/REJECT chiến lược.',
      );
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const proposalsRepo = manager.getRepository(StrategyProposal);
      const decisionsRepo = manager.getRepository(StrategyProposalDecision);

      const proposal = await proposalsRepo.findOne({
        where: { id: proposalId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!proposal) {
        throw new NotFoundException(
          `Không tìm thấy Strategy Proposal "${proposalId}".`,
        );
      }

      if (proposal.status !== StrategyProposalStatus.UNDER_REVIEW) {
        throw new ConflictException(
          `Chỉ có thể ACCEPT/REJECT proposal đang ở trạng thái UNDER_REVIEW (hiện tại: "${proposal.status}").`,
        );
      }

      this.assertExpectedVersion(proposal, dto.expectedVersion);

      const before = snapshotProposal(proposal);
      const prevStatus = proposal.status;
      proposal.status = dto.decision;
      proposal.decidedBy = actor.userId;
      proposal.decidedAt = new Date();
      proposal.version += 1;

      const saved = await proposalsRepo.save(proposal);
      await decisionsRepo.save(
        decisionsRepo.create({
          proposalId: saved.id,
          previousStatus: prevStatus,
          newStatus: dto.decision,
          actionType:
            dto.decision === StrategyProposalStatus.ACCEPTED
              ? StrategyDecisionActionType.ACCEPTED
              : StrategyDecisionActionType.REJECTED,
          comment: dto.comment?.trim() || null,
          snapshotBefore: before,
          snapshotAfter: snapshotProposal(saved),
          actorId: actor.userId,
        }),
      );
      return saved;
    });

    await this.auditLogsService.log({
      userId: actor.userId,
      action:
        dto.decision === StrategyProposalStatus.ACCEPTED
          ? 'STRATEGY_PROPOSAL_ACCEPTED'
          : 'STRATEGY_PROPOSAL_REJECTED',
      entityType: 'STRATEGY_PROPOSAL',
      entityId: updated.id,
      details: { version: updated.version, decision: dto.decision },
    });

    return updated;
  }

  async reviseProposal(
    proposalId: string,
    dto: ReviseStrategyProposalDto,
    actorId: string,
  ): Promise<StrategyProposal> {
    const updated = await this.dataSource.transaction(async (manager) => {
      const proposalsRepo = manager.getRepository(StrategyProposal);
      const decisionsRepo = manager.getRepository(StrategyProposalDecision);

      const proposal = await proposalsRepo.findOne({
        where: { id: proposalId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!proposal) {
        throw new NotFoundException(
          `Không tìm thấy Strategy Proposal "${proposalId}".`,
        );
      }

      if (
        proposal.status !== StrategyProposalStatus.UNDER_REVIEW &&
        proposal.status !== StrategyProposalStatus.REJECTED
      ) {
        throw new ConflictException(
          `Chỉ có thể chuyển sang REVISED từ trạng thái UNDER_REVIEW hoặc REJECTED (hiện tại: "${proposal.status}").`,
        );
      }

      this.assertExpectedVersion(proposal, dto.expectedVersion);

      const before = snapshotProposal(proposal);
      const prevStatus = proposal.status;
      if (dto.title !== undefined) proposal.title = dto.title.trim();
      if (dto.summary !== undefined) proposal.summary = dto.summary.trim();
      if (dto.rationale !== undefined) proposal.rationale = dto.rationale.trim();
      if (dto.actionPlan !== undefined) {
        proposal.actionPlan = dto.actionPlan?.trim() || null;
      }
      if (dto.priority !== undefined) proposal.priority = dto.priority;
      proposal.status = StrategyProposalStatus.REVISED;
      proposal.version += 1;

      const saved = await proposalsRepo.save(proposal);
      await decisionsRepo.save(
        decisionsRepo.create({
          proposalId: saved.id,
          previousStatus: prevStatus,
          newStatus: StrategyProposalStatus.REVISED,
          actionType: StrategyDecisionActionType.REVISED,
          comment: dto.comment?.trim() || null,
          snapshotBefore: before,
          snapshotAfter: snapshotProposal(saved),
          actorId,
        }),
      );
      return saved;
    });

    await this.auditLogsService.log({
      userId: actorId,
      action: 'STRATEGY_PROPOSAL_REVISED',
      entityType: 'STRATEGY_PROPOSAL',
      entityId: updated.id,
      details: { version: updated.version },
    });

    return updated;
  }

  private assertExpectedVersion(
    proposal: StrategyProposal,
    expectedVersion: number,
  ): void {
    if (proposal.version !== expectedVersion) {
      throw new ConflictException(
        `Xung đột phiên bản (optimistic lock): proposal hiện tại là v${proposal.version}, nhưng yêu cầu gửi expectedVersion=${expectedVersion}.`,
      );
    }
  }
}
