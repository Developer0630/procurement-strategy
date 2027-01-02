import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { RoleCode } from '../../common/constants/roles.enum';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SwotScope } from '../strategy/entities/swot.enums';
import { StrategyProposalDecision } from './entities/strategy-proposal-decision.entity';
import { StrategyProposal } from './entities/strategy-proposal.entity';
import { StrategyProposalService } from './strategy-proposal.service';
import {
  StrategyDecisionActionType,
  StrategyProposalStatus,
  TowsStrategyPriority,
} from './tows-strategy.enums';

const PROPOSAL_ID = '11111111-1111-4111-8111-111111111111';
const MANAGER: AuthUser = {
  userId: 'manager-1',
  email: 'manager@example.com',
  roles: [RoleCode.PROCUREMENT_MANAGER],
};
const ANALYST: AuthUser = {
  userId: 'analyst-1',
  email: 'analyst@example.com',
  roles: [RoleCode.PROCUREMENT_ANALYST],
};

function createProposalHarness(options?: { failDecisionSave?: boolean }) {
  let seq = 1;
  const committed = {
    proposal: {
      id: PROPOSAL_ID,
      swotAnalysisId: 'swot-1',
      scope: SwotScope.COMPANY_WIDE,
      itemId: null,
      period: '2026-Q4',
      title: 'Consolidate Tier-1 Carriers',
      summary: 'Consolidate 70% spend with top 3 carriers.',
      rationale: 'Lower unit rate and improve OTD.',
      factualBasis: [],
      aiInferences: [],
      actionPlan: 'Run Q4 RFP.',
      priority: TowsStrategyPriority.HIGH,
      suitabilityScore: null,
      impactScore: null,
      feasibilityScore: null,
      evaluationNotes: null,
      status: StrategyProposalStatus.PROPOSED,
      version: 1,
      decidedBy: null,
      decidedAt: null,
      createdBy: ANALYST.userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as StrategyProposal,
    decisions: [] as StrategyProposalDecision[],
  };

  let lockChain: Promise<void> = Promise.resolve();

  const dataSource = {
    transaction: jest.fn(async <T>(cb: (m: EntityManager) => Promise<T>) => {
      let release!: () => void;
      const prev = lockChain;
      lockChain = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;

      const workingProposal = { ...committed.proposal };
      const workingDecisions = [...committed.decisions];

      const manager = {
        getRepository: jest.fn((target: unknown) => {
          if (target === StrategyProposal) {
            return {
              findOne: jest.fn(async (opts: { where: { id: string } }) =>
                opts.where.id === workingProposal.id ? workingProposal : null,
              ),
              save: jest.fn(async (entity: StrategyProposal) => {
                Object.assign(workingProposal, entity);
                return { ...workingProposal };
              }),
            };
          }
          if (target === StrategyProposalDecision) {
            return {
              create: jest.fn((data: Partial<StrategyProposalDecision>) => ({
                id: `dec-${seq++}`,
                createdAt: new Date(),
                ...data,
              })),
              save: jest.fn(async (entity: StrategyProposalDecision) => {
                if (options?.failDecisionSave) {
                  throw new Error('Decision history write failed');
                }
                workingDecisions.push(entity);
                return entity;
              }),
            };
          }
          throw new Error(`Unexpected repo: ${String(target)}`);
        }),
      } as unknown as EntityManager;

      try {
        const res = await cb(manager);
        committed.proposal = workingProposal;
        committed.decisions = workingDecisions;
        return res;
      } finally {
        release();
      }
    }),
  } as unknown as DataSource;

  const proposalRepository = {
    findOne: jest.fn(async () => ({ ...committed.proposal })),
  } as unknown as Repository<StrategyProposal>;

  const decisionRepository = {
    find: jest.fn(async () => [...committed.decisions].reverse()),
  } as unknown as Repository<StrategyProposalDecision>;

  const auditLogsService = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditLogsService;

  const service = new StrategyProposalService(
    dataSource,
    proposalRepository,
    decisionRepository,
    auditLogsService,
  );

  return { service, committed, auditLogsService };
}

describe('StrategyProposalService', () => {
  it('evaluates independently with 1-5 scores, rejects out-of-range scores, and computes no compositeScore', async () => {
    const { service, committed } = createProposalHarness();

    await expect(
      service.evaluateProposal(
        PROPOSAL_ID,
        {
          expectedVersion: 1,
          suitabilityScore: 6,
          impactScore: 4,
          feasibilityScore: 3,
        },
        ANALYST.userId,
      ),
    ).rejects.toThrow(BadRequestException);

    const evaluated = await service.evaluateProposal(
      PROPOSAL_ID,
      {
        expectedVersion: 1,
        suitabilityScore: 5,
        impactScore: 4,
        feasibilityScore: 3,
        evaluationNotes: 'Strong alignment with Q4 logistics capacity.',
      },
      ANALYST.userId,
    );

    expect(evaluated.suitabilityScore).toBe(5);
    expect(evaluated.impactScore).toBe(4);
    expect(evaluated.feasibilityScore).toBe(3);
    expect(
      'compositeScore' in (evaluated as unknown as Record<string, unknown>),
    ).toBe(false);
    expect(committed.decisions).toHaveLength(1);
    expect(committed.decisions[0].actionType).toBe(
      StrategyDecisionActionType.EVALUATED,
    );
    expect(committed.decisions[0].actorId).toBe(ANALYST.userId);
  });

  it('enforces state machine, RBAC on ACCEPT/REJECT, append-only history, and REVISED workflow', async () => {
    const { service, committed } = createProposalHarness();

    // Direct ACCEPT from PROPOSED is invalid
    await expect(
      service.decideProposal(
        PROPOSAL_ID,
        { expectedVersion: 1, decision: StrategyProposalStatus.ACCEPTED },
        MANAGER,
      ),
    ).rejects.toThrow(ConflictException);

    // Analyst submits for review (v1 -> v2)
    const underReview = await service.submitForReview(
      PROPOSAL_ID,
      { expectedVersion: 1, comment: 'Ready for management review' },
      ANALYST.userId,
    );
    expect(underReview.status).toBe(StrategyProposalStatus.UNDER_REVIEW);
    expect(underReview.version).toBe(2);

    // Analyst CANNOT accept or reject even if calling service directly
    await expect(
      service.decideProposal(
        PROPOSAL_ID,
        { expectedVersion: 2, decision: StrategyProposalStatus.ACCEPTED },
        ANALYST,
      ),
    ).rejects.toThrow(ForbiddenException);

    // Manager rejects (v2 -> v3)
    const rejected = await service.decideProposal(
      PROPOSAL_ID,
      {
        expectedVersion: 2,
        decision: StrategyProposalStatus.REJECTED,
        comment: 'Need revised lead time buffer',
      },
      MANAGER,
    );
    expect(rejected.status).toBe(StrategyProposalStatus.REJECTED);
    expect(rejected.decidedBy).toBe(MANAGER.userId);
    expect(rejected.decidedAt).toBeInstanceOf(Date);

    // Direct edit on REJECTED is blocked
    await expect(
      service.updateProposal(
        PROPOSAL_ID,
        { expectedVersion: 3, title: 'Illegal direct edit' },
        ANALYST.userId,
      ),
    ).rejects.toThrow(ConflictException);

    // Explicit revise (REJECTED -> REVISED, v3 -> v4) preserves full history
    const revised = await service.reviseProposal(
      PROPOSAL_ID,
      {
        expectedVersion: 3,
        title: 'Consolidate Tier-1 Carriers (Revised Buffer)',
        comment: 'Added 10-day port buffer',
      },
      ANALYST.userId,
    );
    expect(revised.status).toBe(StrategyProposalStatus.REVISED);

    // Resubmit (v4 -> v5) and Manager ACCEPTS (v5 -> v6)
    await service.submitForReview(PROPOSAL_ID, { expectedVersion: 4 }, ANALYST.userId);
    const accepted = await service.decideProposal(
      PROPOSAL_ID,
      {
        expectedVersion: 5,
        decision: StrategyProposalStatus.ACCEPTED,
        comment: 'Approved for Q4 execution',
      },
      MANAGER,
    );
    expect(accepted.status).toBe(StrategyProposalStatus.ACCEPTED);

    // ACCEPTED is terminal: cannot edit or reject
    await expect(
      service.updateProposal(
        PROPOSAL_ID,
        { expectedVersion: 6, title: 'Edit after accept' },
        ANALYST.userId,
      ),
    ).rejects.toThrow(ConflictException);

    // Append-only history contains all 5 transitions intact
    expect(committed.decisions.map((d) => d.actionType)).toEqual([
      StrategyDecisionActionType.SUBMITTED_FOR_REVIEW,
      StrategyDecisionActionType.REJECTED,
      StrategyDecisionActionType.REVISED,
      StrategyDecisionActionType.SUBMITTED_FOR_REVIEW,
      StrategyDecisionActionType.ACCEPTED,
    ]);
  });

  it('prevents concurrent conflicting decisions via optimistic version lock and rolls back on failure', async () => {
    const { service } = createProposalHarness();
    await service.submitForReview(PROPOSAL_ID, { expectedVersion: 1 }, ANALYST.userId);

    const [r1, r2] = await Promise.allSettled([
      service.decideProposal(
        PROPOSAL_ID,
        { expectedVersion: 2, decision: StrategyProposalStatus.ACCEPTED },
        MANAGER,
      ),
      service.decideProposal(
        PROPOSAL_ID,
        { expectedVersion: 2, decision: StrategyProposalStatus.REJECTED },
        MANAGER,
      ),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );

    // Rollback test: if decision history write fails, proposal stays PROPOSED v1
    const rollbackHarness = createProposalHarness({ failDecisionSave: true });
    await expect(
      rollbackHarness.service.submitForReview(
        PROPOSAL_ID,
        { expectedVersion: 1 },
        ANALYST.userId,
      ),
    ).rejects.toThrow('Decision history write failed');
    expect(rollbackHarness.committed.proposal.status).toBe(
      StrategyProposalStatus.PROPOSED,
    );
    expect(rollbackHarness.committed.proposal.version).toBe(1);
    expect(rollbackHarness.committed.decisions).toHaveLength(0);
  });
});
