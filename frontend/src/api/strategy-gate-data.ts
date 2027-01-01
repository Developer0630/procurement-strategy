import type {
  OptionCriteriaScores,
  StrategyOption,
  StrategyRecommendation,
} from './strategy';

export interface ItemScopedStrategyRecord {
  itemId?: string | null;
}

export const OPTION_CRITERIA_KEYS: Array<keyof OptionCriteriaScores> = [
  'price',
  'quality',
  'capacity',
  'leadTime',
  'logisticsCost',
  'risk',
];

export const STRATEGY_SOURCING_TYPES: StrategyOption['sourcingType'][] = [
  'SINGLE_SOURCE',
  'MULTI_SOURCE',
  'DOMESTIC',
  'INTERNATIONAL',
  'HYBRID',
];

export function isStrategySourcingType(
  value: string,
): value is StrategyOption['sourcingType'] {
  return STRATEGY_SOURCING_TYPES.some((type) => type === value);
}

export function filterStrategyRecordsForItem<T extends ItemScopedStrategyRecord>(
  records: T[],
  itemId: string,
): T[] {
  return records.filter((record) => record.itemId === itemId);
}

export interface ScopedStrategyRecommendations {
  itemId: string;
  period: string;
  records: StrategyRecommendation[];
}

export function getStrategyRecommendationsForScope(
  data: ScopedStrategyRecommendations | null,
  itemId: string,
  period: string,
): StrategyRecommendation[] {
  if (!data || data.itemId !== itemId || data.period !== period) return [];
  return data.records.filter(
    (record) => record.itemId === itemId && record.period === period,
  );
}

export function isCompleteOptionCriteriaScores(
  scores: Partial<OptionCriteriaScores>,
): scores is OptionCriteriaScores {
  return OPTION_CRITERIA_KEYS.every((key) => {
    const value = scores[key];
    return typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 0 &&
      value <= 10;
  });
}

export class LatestRequestSequence {
  private sequence = 0;

  begin(): number {
    this.sequence += 1;
    return this.sequence;
  }

  isCurrent(request: number): boolean {
    return request === this.sequence;
  }

  invalidate(): void {
    this.sequence += 1;
  }
}
