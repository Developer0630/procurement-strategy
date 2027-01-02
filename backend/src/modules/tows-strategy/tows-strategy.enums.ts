export enum TowsQuadrant {
  SO = 'SO',
  WO = 'WO',
  ST = 'ST',
  WT = 'WT',
}

export enum TowsStrategyPriority {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export enum TowsStrategyOrigin {
  RULE_SUGGESTED = 'RULE_SUGGESTED',
  USER_ENTERED = 'USER_ENTERED',
  AI_SUGGESTED = 'AI_SUGGESTED',
}

export enum RecommendationRunStatus {
  PREVIEW_READY = 'PREVIEW_READY',
  FAILED = 'FAILED',
  CONFIRMED = 'CONFIRMED',
}

export enum StrategyProposalStatus {
  PROPOSED = 'PROPOSED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  REVISED = 'REVISED',
}

export enum StrategyDecisionActionType {
  CREATED = 'CREATED',
  EVALUATED = 'EVALUATED',
  EDITED = 'EDITED',
  SUBMITTED_FOR_REVIEW = 'SUBMITTED_FOR_REVIEW',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  REVISED = 'REVISED',
}
