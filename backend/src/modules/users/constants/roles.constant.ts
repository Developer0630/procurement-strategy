export enum SystemRoleCode {
  SYSTEM_ADMIN = 'SYSTEM_ADMIN',
  PROCUREMENT_MANAGER = 'PROCUREMENT_MANAGER',
  PROCUREMENT_ANALYST = 'PROCUREMENT_ANALYST',
  MANAGEMENT_VIEWER = 'MANAGEMENT_VIEWER',
}

export interface RoleDefinition {
  code: SystemRoleCode;
  name: string;
  description: string;
}

export const CANONICAL_ROLES: readonly RoleDefinition[] = [
  {
    code: SystemRoleCode.SYSTEM_ADMIN,
    name: 'System Admin',
    description:
      'Manages user accounts, role assignments, audit log visibility, and system configuration.',
  },
  {
    code: SystemRoleCode.PROCUREMENT_MANAGER,
    name: 'Procurement Manager',
    description:
      'Monitors procurement data, reviews analyses, evaluates proposals, and approves or rejects strategies.',
  },
  {
    code: SystemRoleCode.PROCUREMENT_ANALYST,
    name: 'Procurement Analyst',
    description:
      'Manages procurement data and performs SWOT, Kraljic, strategy evaluation, and recommendation analysis.',
  },
  {
    code: SystemRoleCode.MANAGEMENT_VIEWER,
    name: 'Management / Viewer',
    description:
      'Read-only access to dashboards, reports, analyses, and approved procurement strategies.',
  },
] as const;

export const ALL_SYSTEM_ROLE_CODES: readonly SystemRoleCode[] =
  CANONICAL_ROLES.map((role) => role.code);
