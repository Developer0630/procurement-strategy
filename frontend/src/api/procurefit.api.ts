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
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
  metricsSnapshot?: Record<string, unknown> | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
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
  generateSwot: () =>
    postJson<SwotAnalysis>(
      '/swot/generate',
      { title: 'Phân tích SWOT toàn doanh nghiệp' },
      { includeErrorDetails: true },
    ),

  ...strategyGateApi,
};