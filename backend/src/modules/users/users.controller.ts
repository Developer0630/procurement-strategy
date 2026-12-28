import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../common/constants/roles.enum';
import {
  CurrentUser,
  AuthUser,
} from '../../common/decorators/current-user.decorator';
import { AuditContext } from '../auth/auth.service';

@ApiTags('Users')
@ApiBearerAuth()
@Roles(RoleCode.SYSTEM_ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private getAuditContext(req: Request): AuditContext {
    return {
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    };
  }

  @Get()
  findAll(@Query() query: QueryUsersDto) {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Post()
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() currentUser: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.create(
      dto,
      currentUser.userId,
      this.getAuditContext(req),
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() currentUser: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.update(
      id,
      dto,
      currentUser.userId,
      this.getAuditContext(req),
    );
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() currentUser: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.updateStatus(
      id,
      dto.isActive,
      currentUser.userId,
      this.getAuditContext(req),
    );
  }

  @Patch(':id/reset-password')
  resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() currentUser: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.resetPassword(
      id,
      dto.newPassword,
      currentUser.userId,
      this.getAuditContext(req),
    );
  }
}