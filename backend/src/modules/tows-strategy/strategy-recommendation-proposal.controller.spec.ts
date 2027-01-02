import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleCode } from '../../common/constants/roles.enum';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { StrategyProposalController } from './strategy-proposal.controller';
import { StrategyRecommendationController } from './strategy-recommendation.controller';

function buildContext(
  controllerClass: unknown,
  handler: (...args: unknown[]) => unknown,
  roles: RoleCode[],
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => controllerClass,
    switchToHttp: () => ({
      getRequest: () => ({
        user: { userId: 'u-1', username: 'tester', roles },
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('StrategyRecommendationController & StrategyProposalController RBAC', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const editRoles = [
    RoleCode.SYSTEM_ADMIN,
    RoleCode.PROCUREMENT_MANAGER,
    RoleCode.PROCUREMENT_ANALYST,
  ];
  const decisionRoles = [RoleCode.SYSTEM_ADMIN, RoleCode.PROCUREMENT_MANAGER];

  it.each(['listRuns', 'getRunDetail'] as const)(
    'allows all 4 authenticated roles to read recommendation %s',
    (method) => {
      const handler = StrategyRecommendationController.prototype[method] as (
        ...args: unknown[]
      ) => unknown;
      expect(reflector.get(ROLES_KEY, handler)).toBeUndefined();
      for (const role of Object.values(RoleCode)) {
        expect(
          guard.canActivate(
            buildContext(StrategyRecommendationController, handler, [role]),
          ),
        ).toBe(true);
      }
    },
  );

  it.each(['generatePreview', 'confirmPreview'] as const)(
    'allows Admin/Manager/Analyst and forbids VIEWER on recommendation %s',
    (method) => {
      const handler = StrategyRecommendationController.prototype[method] as (
        ...args: unknown[]
      ) => unknown;
      expect(reflector.get(ROLES_KEY, handler)).toEqual(editRoles);
      for (const role of editRoles) {
        expect(
          guard.canActivate(
            buildContext(StrategyRecommendationController, handler, [role]),
          ),
        ).toBe(true);
      }
      expect(() =>
        guard.canActivate(
          buildContext(StrategyRecommendationController, handler, [
            RoleCode.VIEWER,
          ]),
        ),
      ).toThrow(ForbiddenException);
    },
  );

  it.each(['listProposals', 'getProposalDetail', 'getDecisionHistory'] as const)(
    'allows all 4 authenticated roles to read proposal %s',
    (method) => {
      const handler = StrategyProposalController.prototype[method] as (
        ...args: unknown[]
      ) => unknown;
      expect(reflector.get(ROLES_KEY, handler)).toBeUndefined();
      for (const role of Object.values(RoleCode)) {
        expect(
          guard.canActivate(
            buildContext(StrategyProposalController, handler, [role]),
          ),
        ).toBe(true);
      }
    },
  );

  it.each([
    'updateProposal',
    'evaluateProposal',
    'submitForReview',
    'reviseProposal',
  ] as const)(
    'allows Admin/Manager/Analyst and forbids VIEWER on proposal %s',
    (method) => {
      const handler = StrategyProposalController.prototype[method] as (
        ...args: unknown[]
      ) => unknown;
      expect(reflector.get(ROLES_KEY, handler)).toEqual(editRoles);
      for (const role of editRoles) {
        expect(
          guard.canActivate(
            buildContext(StrategyProposalController, handler, [role]),
          ),
        ).toBe(true);
      }
      expect(() =>
        guard.canActivate(
          buildContext(StrategyProposalController, handler, [RoleCode.VIEWER]),
        ),
      ).toThrow(ForbiddenException);
    },
  );

  it('restricts final ACCEPT/REJECT (decideProposal) strictly to SYSTEM_ADMIN and PROCUREMENT_MANAGER', () => {
    const handler = StrategyProposalController.prototype.decideProposal as (
      ...args: unknown[]
    ) => unknown;
    expect(reflector.get(ROLES_KEY, handler)).toEqual(decisionRoles);

    for (const role of decisionRoles) {
      expect(
        guard.canActivate(
          buildContext(StrategyProposalController, handler, [role]),
        ),
      ).toBe(true);
    }

    for (const forbiddenRole of [
      RoleCode.PROCUREMENT_ANALYST,
      RoleCode.VIEWER,
    ]) {
      expect(() =>
        guard.canActivate(
          buildContext(StrategyProposalController, handler, [forbiddenRole]),
        ),
      ).toThrow(ForbiddenException);
    }
  });
});
