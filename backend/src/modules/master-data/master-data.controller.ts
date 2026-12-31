import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../common/constants/roles.enum';
import { MasterDataService } from './master-data.service';
import { MasterDataImportService } from './master-data-import.service';
import 'multer';
import {
  CreateItemCategoryDto,
  CreateProcurementItemDto,
  CreateSpendForecastDto,
  CreateSupplierDto,
  CreateSupplyRiskDto,
  UpdateItemCategoryDto,
  UpdateProcurementItemDto,
  UpdateSpendForecastDto,
  UpdateSupplyRiskDto,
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
  constructor(private readonly masterDataService: MasterDataService,
private readonly masterDataImportService: MasterDataImportService,
  ) {}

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

  @Patch('spend-forecasts/:id')
  @Roles(...WRITE_ROLES)
  updateSpendForecast(
    @Param('id') id: string,
    @Body() dto: UpdateSpendForecastDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataService.updateSpendForecast(id, dto, req.user?.sub);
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

  @Patch('supply-risks/:id')
  @Roles(...WRITE_ROLES)
  updateSupplyRisk(
    @Param('id') id: string,
    @Body() dto: UpdateSupplyRiskDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataService.updateSupplyRisk(id, dto, req.user?.sub);
  }

  // Imports (CSV / Excel)
  @Post('categories/import')
  @Roles(...WRITE_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!/\.(csv|xlsx|xls)$/i.test(file.originalname)) {
          return cb(new BadRequestException('Chỉ chấp nhận file .csv, .xlsx hoặc .xls'), false);
        }
        cb(null, true);
      },
    }),
  )
  importCategories(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataImportService.importCategories(file, req.user?.sub);
  }

  @Post('suppliers/import')
  @Roles(...WRITE_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!/\.(csv|xlsx|xls)$/i.test(file.originalname)) {
          return cb(new BadRequestException('Chỉ chấp nhận file .csv, .xlsx hoặc .xls'), false);
        }
        cb(null, true);
      },
    }),
  )
  importSuppliers(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataImportService.importSuppliers(file, req.user?.sub);
  }

  @Post('items/import')
  @Roles(...WRITE_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!/\.(csv|xlsx|xls)$/i.test(file.originalname)) {
          return cb(new BadRequestException('Chỉ chấp nhận file .csv, .xlsx hoặc .xls'), false);
        }
        cb(null, true);
      },
    }),
  )
  importItems(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.masterDataImportService.importItems(file, req.user?.sub);
  }
}