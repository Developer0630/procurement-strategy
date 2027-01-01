import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../../common/constants/roles.enum';
import {
  CreateCompanyProfileDto,
  UpdateCompanyProfileDto,
} from './dto/company-profile.dto';
import { CompanyProfileService } from './company-profile.service';

const PROFILE_WRITE_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
];

@ApiTags('Company Profile')
@ApiBearerAuth()
@Controller('company-profile')
export class CompanyProfileController {
  constructor(private readonly companyProfileService: CompanyProfileService) {}

  @Get()
  getProfile() {
    return this.companyProfileService.findActive();
  }

  @Get('history')
  @Roles(...PROFILE_WRITE_ROLES)
  getHistory() {
    return this.companyProfileService.findHistory();
  }

  @Post()
  @Roles(...PROFILE_WRITE_ROLES)
  create(
    @Body() dto: CreateCompanyProfileDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.companyProfileService.create(dto, actor);
  }

  @Patch()
  @Roles(...PROFILE_WRITE_ROLES)
  update(
    @Body() dto: UpdateCompanyProfileDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.companyProfileService.update(dto, actor);
  }

  @Delete()
  @Roles(...PROFILE_WRITE_ROLES)
  remove(@CurrentUser() actor: AuthUser) {
    return this.companyProfileService.softDelete(actor);
  }
}
