import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcurementItem } from '../master-data/entities/procurement-item.entity';
import { StrategyModule } from '../strategy/strategy.module';
import { ResearchResult } from './entities/research-result.entity';
import { ResearchRun } from './entities/research-run.entity';
import { ResearchSuggestion } from './entities/research-suggestion.entity';
import { ResearchSuggestionEvidence } from './entities/research-suggestion-evidence.entity';
import { GeminiLlmProvider } from './providers/gemini-llm.provider';
import { LLM_PROVIDER } from './providers/llm-provider.interface';
import { SEARCH_PROVIDER } from './providers/search-provider.interface';
import { TavilySearchProvider } from './providers/tavily-search.provider';
import { ResearchController } from './research.controller';
import { ResearchService } from './research.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ResearchRun,
      ResearchResult,
      ResearchSuggestion,
      ResearchSuggestionEvidence,
      ProcurementItem,
    ]),
    StrategyModule,
  ],
  controllers: [ResearchController],
  providers: [
    ResearchService,
    TavilySearchProvider,
    GeminiLlmProvider,
    { provide: SEARCH_PROVIDER, useExisting: TavilySearchProvider },
    { provide: LLM_PROVIDER, useExisting: GeminiLlmProvider },
  ],
})
export class ResearchModule {}
