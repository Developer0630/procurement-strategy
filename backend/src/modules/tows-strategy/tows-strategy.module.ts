import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompanyProfile } from '../company-profile/entities/company-profile.entity';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { ResearchResult } from '../research/entities/research-result.entity';
import { Source } from '../strategy/entities/source.entity';
import { SwotAnalysis } from '../strategy/entities/swot-analysis.entity';
import { SwotEvidence } from '../strategy/entities/swot-evidence.entity';
import { SwotFactor } from '../strategy/entities/swot-factor.entity';
import { StrategyProposalDecision } from './entities/strategy-proposal-decision.entity';
import { StrategyProposalFactor } from './entities/strategy-proposal-factor.entity';
import { StrategyProposal } from './entities/strategy-proposal.entity';
import { StrategyRecommendationRun } from './entities/strategy-recommendation-run.entity';
import { TowsMatrix } from './entities/tows-matrix.entity';
import { TowsStrategyFactor } from './entities/tows-strategy-factor.entity';
import { TowsStrategy } from './entities/tows-strategy.entity';
import {
  GeminiStrategyLlmProvider,
  STRATEGY_LLM_PROVIDER,
} from './providers/strategy-llm.provider';
import { StrategyProposalController } from './strategy-proposal.controller';
import { StrategyProposalService } from './strategy-proposal.service';
import { StrategyRecommendationController } from './strategy-recommendation.controller';
import { StrategyRecommendationService } from './strategy-recommendation.service';
import { TowsController } from './tows.controller';
import { TowsService } from './tows.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TowsMatrix,
      TowsStrategy,
      TowsStrategyFactor,
      StrategyRecommendationRun,
      StrategyProposal,
      StrategyProposalFactor,
      StrategyProposalDecision,
      SwotAnalysis,
      SwotFactor,
      SwotEvidence,
      Source,
      ResearchResult,
      CompanyProfile,
      ProcurementItem,
    ]),
  ],
  controllers: [
    TowsController,
    StrategyRecommendationController,
    StrategyProposalController,
  ],
  providers: [
    TowsService,
    GeminiStrategyLlmProvider,
    { provide: STRATEGY_LLM_PROVIDER, useExisting: GeminiStrategyLlmProvider },
    StrategyRecommendationService,
    StrategyProposalService,
  ],
  exports: [
    TowsService,
    StrategyRecommendationService,
    StrategyProposalService,
  ],
})
export class TowsStrategyModule {}
