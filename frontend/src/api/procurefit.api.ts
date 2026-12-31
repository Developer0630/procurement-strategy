import { TOKEN_KEY } from "./client";

export interface ProcureFitItem {
  code: string;
  name: string;
  unit: string;
  unitPrice: number;
  annualQty: number;
  supplierCount: number;
  leadTimeDays: number;
  supplyRisk: 'Low' | 'Medium' | 'High';
  criticality: 'Low' | 'Medium' | 'High';
}
type KraljicRelativeItem = Omit<ProcureFitItem, 'unit'>;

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

const API_BASE = '/api/v1/strategy';
const MASTER_ITEMS_URL = '/api/v1/master-data/items';

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function normalizeRisk(v: unknown): 'Low' | 'Medium' | 'High' {
  const s = String(v ?? 'Medium').toLowerCase();
  if (s.includes('high') || s.includes('cao')) return 'High';
  if (s.includes('low') || s.includes('thấp')) return 'Low';
  return 'Medium';
}

function getApiErrorMessage(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null || !('message' in payload)) {
    return undefined;
  }

  const { message } = payload;
  if (typeof message === 'string') return message;
  if (Array.isArray(message) && message.every((entry) => typeof entry === 'string')) {
    return message.join('; ');
  }
  return undefined;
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
    const errorMessage = `API ${path} failed: ${res.status}`;
    if (!options.includeErrorDetails) throw new Error(errorMessage);

    const responseText = await res.text();
    if (responseText) {
      let payload: unknown;
      try {
        payload = JSON.parse(responseText) as unknown;
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }

      const details = getApiErrorMessage(payload);
      if (details) throw new Error(`${errorMessage}: ${details}`);
    }
    throw new Error(errorMessage);
  }
  return res.json();
}
async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json();
}
export const procureFitApi = {
  // Lấy danh sách mặt hàng thật từ Master Data
  getMasterItems: async (): Promise<ProcureFitItem[]> => {
    const res = await fetch(MASTER_ITEMS_URL, {
      headers: getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Master Data API failed: ${res.status}`);
    const raw = await res.json();
    const list: any[] = Array.isArray(raw) ? raw : (raw.data ?? raw.items ?? []);

    return list.map((r) => ({
      code: r.code ?? r.itemCode ?? r.item_code ?? `ITEM-${r.id ?? ''}`,
      name: r.name ?? r.itemName ?? r.item_name ?? 'Chưa đặt tên',
      unit: r.unit ?? r.uom ?? 'đv',
      unitPrice: Number(r.unitPrice ?? r.unit_price ?? r.price ?? 0),
      annualQty: Number(r.annualQty ?? r.annual_qty ?? r.annualDemand ?? r.annual_demand ?? 0),
      supplierCount: Number(r.supplierCount ?? r.supplier_count ?? r.suppliers?.length ?? 1),
      leadTimeDays: Number(r.leadTimeDays ?? r.lead_time_days ?? r.leadTime ?? 14),
      supplyRisk: normalizeRisk(r.supplyRisk ?? r.supply_risk),
      criticality: normalizeRisk(r.criticality),
    }));
  },

  kraljicRelative: (items: ProcureFitItem[]) =>
    postJson<any[]>('/kraljic/relative', {
      items: items.map((item): KraljicRelativeItem => ({
        code: item.code,
        name: item.name,
        unitPrice: item.unitPrice,
        annualQty: item.annualQty,
        supplierCount: item.supplierCount,
        leadTimeDays: item.leadTimeDays,
        supplyRisk: item.supplyRisk,
        criticality: item.criticality,
      })),
    }),
  alignmentGap: (payload: { finance: any; ops: any; procurement: any }) =>
    postJson<any>('/alignment-gap', payload),
  simulateTco: (payload: any) =>
    postJson<any>('/tco/simulate', payload),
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

  // Sourcing Options
  getOptions: () => getJson<any[]>('/options'),
  createOption: (payload: Record<string, unknown>) =>
    postJson<any>('/options', payload),

  // Recommendations
  getRecommendations: () => getJson<any[]>('/recommendations'),
  generateRecommendations: (payload: Record<string, unknown> = {}) =>
    postJson<any>('/recommendations/generate', payload),
};