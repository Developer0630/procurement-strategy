export interface JwtPayload {
  sub: string;       // user.id (UUID hoặc number tuỳ migration của bro)
  email: string;
  roles: string[];   // ['SYSTEM_ADMIN', 'PROCUREMENT_ANALYST', ...]
}