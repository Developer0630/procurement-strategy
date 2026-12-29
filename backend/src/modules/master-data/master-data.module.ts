import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ItemCategory } from './entities/item-category.entity';
import { Supplier } from './entities/supplier.entity';
import { ProcurementItem } from './entities/procurement-item.entity';
import { ItemSpendForecast } from './entities/item-spend-forecast.entity';
import { SupplyRiskAssessment } from './entities/supply-risk-assessment.entity';
import { MasterDataController } from './master-data.controller';
import { MasterDataService } from './master-data.service';
import { MasterDataImportService } from './master-data-import.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ItemCategory,
      Supplier,
      ProcurementItem,
      ItemSpendForecast,
      SupplyRiskAssessment,
    ]),
  ],
  controllers: [MasterDataController],
  providers: [MasterDataService, MasterDataImportService],
  exports: [MasterDataService, MasterDataImportService],
})
export class MasterDataModule {}