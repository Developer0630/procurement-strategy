import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SwotAnalysis } from './entities/swot-analysis.entity';
import { SwotFactor } from './entities/swot-factor.entity';
import { Source } from './entities/source.entity';
import { SwotEvidence } from './entities/swot-evidence.entity';
import { KraljicClassification } from './entities/kraljic-classification.entity';
import { StrategyOption } from './entities/strategy-option.entity';
import { StrategyRecommendation } from './entities/strategy-recommendation.entity';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { Supplier } from '../master-data/entities/supplier.entity';
import { ItemSpendForecast } from '../master-data/entities/item-spend-forecast.entity';
import { SupplyRiskAssessment } from '../master-data/entities/supply-risk-assessment.entity';
import { StrategyController } from './strategy.controller';
import { StrategyService } from './strategy.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SwotAnalysis,
      SwotFactor,
      Source,
      SwotEvidence,
      KraljicClassification,
      StrategyOption,
      StrategyRecommendation,
      ProcurementItem,
      Supplier,
      ItemSpendForecast,
      SupplyRiskAssessment,
    ]),
  ],
  controllers: [StrategyController],
  providers: [StrategyService],
  exports: [StrategyService],
})
export class StrategyModule {}