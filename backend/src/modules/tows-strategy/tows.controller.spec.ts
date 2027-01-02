import {
  ExecutionContext,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleCode } from '../../common/constants/roles.enum';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CreateTowsMatrixDto } from './dto/tows.dto';
import { TowsController } from './tows.controller';

function createContextForHandler(
  handler: (...args: unknown[]) => unknown,
  roles: RoleCode[],
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => TowsController,
    switchToHttp: () => ({
      getRequest: () => ({
        user: {
          userId: 'user-1',
          username: 'tester',
          roles,
        },
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('TowsController RBAC & DTO Validation', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const expectedWriteRoles = [
    RoleCode.SYSTEM_ADMIN,
    RoleCode.PROCUREMENT_MANAGER,
    RoleCode.PROCUREMENT_ANALYST,
  ];

  const readMethods = [
    'listMatrices',
    'getVersionHistory',
    'getMatrixDetail',
  ] as const;
  const writeMethods = [
    'createMatrix',
    'addStrategy',
    'updateStrategyVersioned',
  ] as const;

  it.each(readMethods)(
    'allows all authenticated roles including VIEWER to access %s',
    (method) => {
      const handler = TowsController.prototype[method] as (
        ...args: unknown[]
      ) => unknown;
      expect(reflector.get(ROLES_KEY, handler)).toBeUndefined();

      for (const role of Object.values(RoleCode)) {
        expect(guard.canActivate(createContextForHandler(handler, [role]))).toBe(
          true,
        );
      }
    },
  );

  it.each(writeMethods)(
    'allows SYSTEM_ADMIN, PROCUREMENT_MANAGER, PROCUREMENT_ANALYST and forbids VIEWER on %s',
    (method) => {
      const handler = TowsController.prototype[method] as (
        ...args: unknown[]
      ) => unknown;
      expect(reflector.get(ROLES_KEY, handler)).toEqual(expectedWriteRoles);

      for (const role of expectedWriteRoles) {
        expect(guard.canActivate(createContextForHandler(handler, [role]))).toBe(
          true,
        );
      }

      expect(() =>
        guard.canActivate(createContextForHandler(handler, [RoleCode.VIEWER])),
      ).toThrow(ForbiddenException);
    },
  );

  it('rejects client-supplied scope, itemId, or period on CreateTowsMatrixDto via global ValidationPipe', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    await expect(
      pipe.transform(
        {
          swotAnalysisId: '11111111-1111-4111-8111-111111111111',
          scope: 'COMPANY_WIDE',
          itemId: '22222222-2222-4222-8222-222222222222',
          period: '2099-Q1',
        },
        { type: 'body', metatype: CreateTowsMatrixDto },
      ),
    ).rejects.toThrow();

    const valid = await pipe.transform(
      {
        swotAnalysisId: '11111111-1111-4111-8111-111111111111',
        title: 'TOWS Q4',
      },
      { type: 'body', metatype: CreateTowsMatrixDto },
    );
    expect(valid).toEqual(
      expect.objectContaining({
        swotAnalysisId: '11111111-1111-4111-8111-111111111111',
        title: 'TOWS Q4',
      }),
    );
  });
});
