import { Reflector } from '@nestjs/core';
import { RoleCode } from '../../common/constants/roles.enum';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { CompanyProfileController } from './company-profile.controller';

describe('CompanyProfileController RBAC', () => {
  const reflector = new Reflector();
  const requiredRoles = [RoleCode.SYSTEM_ADMIN, RoleCode.PROCUREMENT_MANAGER];

  it('allows authenticated users to read the current profile', () => {
    expect(
      reflector.get(ROLES_KEY, CompanyProfileController.prototype.getProfile),
    ).toBeUndefined();
  });

  it.each(['create', 'update', 'remove', 'getHistory'] as const)(
    'restricts %s to administrators and procurement managers',
    (method) => {
      expect(
        reflector.get(ROLES_KEY, CompanyProfileController.prototype[method]),
      ).toEqual(requiredRoles);
    },
  );
});
