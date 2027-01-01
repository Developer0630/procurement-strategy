export enum ResearchRunStatus {
  CREATED = 'CREATED',
  SEARCHING = 'SEARCHING',
  SEARCHED = 'SEARCHED',
  SYNTHESIZING = 'SYNTHESIZING',
  SYNTHESIZED = 'SYNTHESIZED',
  SEARCH_FAILED = 'SEARCH_FAILED',
  SYNTHESIS_FAILED = 'SYNTHESIS_FAILED',
}

export enum ResearchResultOrigin {
  TAVILY = 'TAVILY',
  MANUAL = 'MANUAL',
  UPLOAD = 'UPLOAD',
}

export enum ResearchClaimType {
  FACT = 'FACT',
  INFERENCE = 'INFERENCE',
  UNVERIFIED = 'UNVERIFIED',
}

export enum ResearchReviewStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
}

export const RESEARCH_COUNTRIES: Record<string, string> = {
  AU: 'australia',
  BR: 'brazil',
  CA: 'canada',
  CN: 'china',
  DE: 'germany',
  FR: 'france',
  GB: 'united kingdom',
  ID: 'indonesia',
  IN: 'india',
  JP: 'japan',
  KR: 'south korea',
  MY: 'malaysia',
  SG: 'singapore',
  TH: 'thailand',
  US: 'united states',
  VN: 'vietnam',
};
