import { TOKEN_KEY } from "./client";
import { masterDataApi } from './masterData';
import { strategyGateApi } from './strategy-gate.api';
import {
  loadProcureFitMasterData,
  formatProcureFitApiError,
  type KraljicRelativeItem,
  type ProcureFitMasterData,
} from './procurefit-data';

export type { KraljicRelativeItem, ProcureFitItem } from './procurefit-data';

export interface KraljicRelativeResult extends Omit<KraljicRelativeItem, 'supplyRisk' | 'criticality'> {
  spend: number;
  profitImpact: number;
  supplyRisk: number;
  category: 'Strategic' | 'Leverage' | 'Bottleneck' | 'Non-critical';
}

export interface SwotAnalysis {
  id: string;
  title: string;
  period: string;
  scope?: SwotScope;
  itemId?: string | null;
  item?: { id: string; code: string; name: string; category?: { name: string } } | null;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
  factors?: SwotFactor[];
  metricsSnapshot?: Record<string, unknown> | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SwotScope = 'COMPANY_WIDE' | 'PRODUCT';
export type SwotQuadrant = 'STRENGTHS' | 'WEAKNESSES' | 'OPPORTUNITIES' | 'THREATS';
export type SwotFactorOrigin = 'RULE_GENERATED' | 'USER_ENTERED' | 'LEGACY_UNATTRIBUTED';
export type SwotSourceType =
  | 'INTERNAL_DOCUMENT'
  | 'MARKET_REPORT'
  | 'WEBSITE'
  | 'SUPPLIER_REPORT'
  | 'EXTERNAL_RESEARCH'
  | 'OTHER';

export interface SwotFactor {
  id: string;
  quadrant: SwotQuadrant;
  content: string;
  sortOrder: number;
  origin: SwotFactorOrigin;
  provenance?: Record<string, unknown> | null;
  evidence?: SwotEvidence[];
  swotAnalysis?: Pick<SwotAnalysis, 'id' | 'title' | 'period' | 'scope'>;
}

export interface SwotSource {
  id: string;
  sourceType: SwotSourceType;
  title: string;
  publisher?: string | null;
  referenceCode?: string | null;
  url?: string | null;
  publicationDate?: string | null;
  supplierId?: string | null;
  createdAt: string;
  archivedAt?: string | null;
}

export interface SwotEvidence {
  id: string;
  factorId: string;
  sourceId: string;
  excerpt: string;
  locator?: string | null;
  createdAt: string;
  source?: SwotSource;
  factor?: SwotFactor;
}

export interface CreateSwotSourceInput {
  sourceType: SwotSourceType;
  title: string;
  publisher?: string;
  referenceCode?: string;
  url?: string;
  publicationDate?: string;
  supplierId?: string;
}

export interface GenerateSwotReportInput {
  title: string;
  scope: SwotScope;
  period: string;
  itemId?: string;
  notes?: string;
  extraStrengths?: string[];
  extraWeaknesses?: string[];
  extraOpportunities?: string[];
  extraThreats?: string[];
}

export interface TcoSimulationRequest {
  itemId: string;
  period: string;
  unitPrice: number;
  annualQty: number;
  leadTimeGlobalDays: number;
  localSharePct: number;
  localDeltaPct: number;
  leadTimeLocalDays: number;
  holdRatePct: number;
  safetyStockADays: number;
  safetyStockBDays: number;
  adminPerSupplier: number;
  downtimePerDay: number;
  probA: number;
  daysA: number;
  probB: number;
  daysB: number;
  swQa: number;
  swTrial: number;
  swAudit: number;
}

export interface TcoScenarioResult {
  purchaseA: number;
  holdingA: number;
  adminA: number;
  riskA: number;
  tcoA: number;
}

export interface TcoSimulationAvailableResponse {
  status: 'available';
  itemId: string;
  period: string;
  unitPrice: number;
  annualQty: number;
  currency: string;
  scenarioA: TcoScenarioResult;
  scenarioB: {
    purchaseB: number;
    holdingB: number;
    adminB: number;
    riskB: number;
    tcoB: number;
  };
  switchingCost: number;
  netDelta: number;
  premiumPct: number | null;
  paybackMonths: number | null;
  beLocalPremiumPct: number | null;
  beDowntimeDay: number | null;
}

export interface TcoSimulationUnavailableResponse {
  status: 'unavailable';
  reason: string;
  itemId?: string;
  period?: string;
}

export type TcoSimulationResponse =
  | TcoSimulationAvailableResponse
  | TcoSimulationUnavailableResponse;

const API_BASE = '/api/v1/strategy';

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function readErrorPayload(response: Response): Promise<unknown> {
  const responseText = await response.text();
  if (!responseText) return undefined;
  try {
    return JSON.parse(responseText) as unknown;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

async function postJson<T>(
  path: string,
  body: unknown,
  options: { includeErrorDetails?: boolean } = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const payload = options.includeErrorDetails ? await readErrorPayload(res) : undefined;
    throw new Error(formatProcureFitApiError(path, res.status, payload));
  }
  return res.json();
}

async function patchJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(formatProcureFitApiError(path, res.status, await readErrorPayload(res)));
  }
  return res.json();
}
async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(formatProcureFitApiError(path, res.status, await readErrorPayload(res)));
  }
  return res.json();
}
export const procureFitApi = {
  loadMasterData: (): Promise<ProcureFitMasterData> =>
    loadProcureFitMasterData({
      getItems: masterDataApi.getItems,
      getSpendForecasts: masterDataApi.getSpendForecasts,
      getSupplyRiskAssessments: masterDataApi.getSupplyRiskAssessments,
    }),

  kraljicRelative: (items: KraljicRelativeItem[]) =>
    postJson<KraljicRelativeResult[]>('/kraljic/relative', { items }, { includeErrorDetails: true }),
  alignmentGap: (payload: { finance: any; ops: any; procurement: any }) =>
    postJson<any>('/alignment-gap', payload),
  simulateTco: (payload: TcoSimulationRequest) =>
    postJson<TcoSimulationResponse>('/tco/simulate', payload, { includeErrorDetails: true }),
  inventoryCheck: (payload: {
    annualQty: number;
    leadTimeGlobalDays: number;
    currentStock: number;
  }) => postJson<any>('/inventory-check', payload),
  decisionGate: (payload: any) =>
    postJson<any>('/decision-gate', payload),
  // SWOT
  getSwot: () => getJson<SwotAnalysis[]>('/swot?scope=company-wide'),
  getSwotReports: (scope: SwotScope, period: string, itemId?: string) => {
    const params = new URLSearchParams({ scope, period });
    if (itemId) params.set('itemId', itemId);
    return getJson<SwotAnalysis[]>(`/swot/reports?${params.toString()}`);
  },
  generateSwot: (payload: GenerateSwotReportInput) =>
    postJson<SwotAnalysis>('/swot/generate', payload, { includeErrorDetails: true }),
  getSources: (query: { sourceType?: SwotSourceType; search?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.sourceType) params.set('sourceType', query.sourceType);
    if (query.search?.trim()) params.set('search', query.search.trim());
    const encodedParams = params.toString();
    const suffix = encodedParams ? `?${encodedParams}` : '';
    return getJson<SwotSource[]>(`/sources${suffix}`);
  },
  createSource: (payload: CreateSwotSourceInput) =>
    postJson<SwotSource>('/sources', payload, { includeErrorDetails: true }),
  archiveSource: (sourceId: string) =>
    patchJson<SwotSource>(`/sources/${encodeURIComponent(sourceId)}/archive`, {}),
  getFactorEvidence: (factorId: string) =>
    getJson<SwotEvidence[]>(`/swot/factors/${encodeURIComponent(factorId)}/evidence`),
  linkFactorEvidence: (
    factorId: string,
    payload: { sourceId: string; excerpt: string; locator?: string },
  ) =>
    postJson<SwotEvidence>(
      `/swot/factors/${encodeURIComponent(factorId)}/evidence`,
      payload,
      { includeErrorDetails: true },
    ),
  getSourceEvidence: (sourceId: string) =>
    getJson<SwotEvidence[]>(`/sources/${encodeURIComponent(sourceId)}/evidence`),

  ...strategyGateApi,
};