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
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../common/constants/roles.enum';
import { MasterDataService } from './master-data.service';
import {
  CreateItemCategoryDto,
  CreateProcurementItemDto,
  CreateSpendForecastDto,
  CreateSupplierDto,
  CreateSupplyRiskDto,
  UpdateItemCategoryDto,
  UpdateProcurementItemDto,
  UpdateSupplierDto,
} from './dto/master-data.dto';

const WRITE_ROLES = [
  RoleCode.SYSTEM_ADMIN,
  RoleCode.PROCUREMENT_MANAGER,
  RoleCode.PROCUREMENT_ANALYST,
];

@ApiTags('Master Data')
@ApiBearerAuth()
@Controller('master-data')
export class MasterDataController {
  constructor(private readonly masterDataService: MasterDataService) {}

  // Categories
  @Get('categories')
  findAllCategories() {
    return this.masterDataService.findAllCategories();
  }

  @Post('categories')
  @Roles(...WRITE_ROLES)
  createCategory(@Body() dto: CreateItemCategoryDto, @Req() req: { user?: { sub?: string } }) {
    return this.masterDataService.createCategory(dto, req.user?.sub);
  }

  @Patch('categories/:id')
  @Roles(...WRITE_ROLES)
  updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateItemCategoryDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataService.updateCategory(id, dto, req.user?.sub);
  }

  // Suppliers
  @Get('suppliers')
  findAllSuppliers() {
    return this.masterDataService.findAllSuppliers();
  }

  @Post('suppliers')
  @Roles(...WRITE_ROLES)
  createSupplier(@Body() dto: CreateSupplierDto, @Req() req: { user?: { sub?: string } }) {
    return this.masterDataService.createSupplier(dto, req.user?.sub);
  }

  @Patch('suppliers/:id')
  @Roles(...WRITE_ROLES)
  updateSupplier(
    @Param('id') id: string,
    @Body() dto: UpdateSupplierDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataService.updateSupplier(id, dto, req.user?.sub);
  }

  // Procurement Items
  @Get('items')
  findAllItems() {
    return this.masterDataService.findAllItems();
  }

  @Post('items')
  @Roles(...WRITE_ROLES)
  createItem(@Body() dto: CreateProcurementItemDto, @Req() req: { user?: { sub?: string } }) {
    return this.masterDataService.createItem(dto, req.user?.sub);
  }

  @Patch('items/:id')
  @Roles(...WRITE_ROLES)
  updateItem(
    @Param('id') id: string,
    @Body() dto: UpdateProcurementItemDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataService.updateItem(id, dto, req.user?.sub);
  }

  // Spend Forecasts
  @Get('spend-forecasts')
  findAllSpendForecasts(@Query('itemId') itemId?: string) {
    return this.masterDataService.findAllSpendForecasts(itemId);
  }

  @Post('spend-forecasts')
  @Roles(...WRITE_ROLES)
  createSpendForecast(
    @Body() dto: CreateSpendForecastDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataService.createSpendForecast(dto, req.user?.sub);
  }

  // Supply Risk Assessments
  @Get('supply-risks')
  findAllSupplyRisks(@Query('itemId') itemId?: string) {
    return this.masterDataService.findAllSupplyRisks(itemId);
  }

  @Post('supply-risks')
  @Roles(...WRITE_ROLES)
  createSupplyRisk(
    @Body() dto: CreateSupplyRiskDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataService.createSupplyRisk(dto, req.user?.sub);
  }
}