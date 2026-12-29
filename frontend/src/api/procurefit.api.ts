const API_BASE = '/api/v1/strategy';

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json();
}

export const procureFitApi = {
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
};