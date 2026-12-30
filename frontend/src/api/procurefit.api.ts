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

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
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

  kraljicRelative: (items: any[]) =>
    postJson<any[]>('/kraljic/relative', { items }),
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
  getSwot: () => getJson<any[]>('/swot'),
  generateSwot: (payload: Record<string, unknown> = {}) =>
    postJson<any>('/swot/generate', payload),

  // Sourcing Options
  getOptions: () => getJson<any[]>('/options'),
  createOption: (payload: Record<string, unknown>) =>
    postJson<any>('/options', payload),

  // Recommendations
  getRecommendations: () => getJson<any[]>('/recommendations'),
  generateRecommendations: (payload: Record<string, unknown> = {}) =>
    postJson<any>('/recommendations/generate', payload),
};