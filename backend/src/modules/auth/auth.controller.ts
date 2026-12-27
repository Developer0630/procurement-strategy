import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';

/**
 * AuthController skeleton (Phase 0).
 * Endpoints (login, refresh, logout, profile) are reserved for Phase 1.
 */
@ApiTags('Auth (Phase 1)')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}
}
