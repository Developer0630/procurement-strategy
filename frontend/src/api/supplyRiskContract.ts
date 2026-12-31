export const SUPPLY_RISK_COLLECTION_PATH = '/master-data/supply-risks';

export function supplyRiskAssessmentPath(id: string): string {
  return `${SUPPLY_RISK_COLLECTION_PATH}/${encodeURIComponent(id)}`;
}
