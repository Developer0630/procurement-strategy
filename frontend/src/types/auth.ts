export enum RoleCode {
  SYSTEM_ADMIN = 'SYSTEM_ADMIN',
  PROCUREMENT_MANAGER = 'PROCUREMENT_MANAGER',
  PROCUREMENT_ANALYST = 'PROCUREMENT_ANALYST',
  VIEWER = 'VIEWER',
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roles: RoleCode[];
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}