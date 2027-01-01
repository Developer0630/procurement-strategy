import { TOKEN_KEY } from './auth.constants.ts';
import type {
  CreateStrategyOptionInput,
  GenerateRecommendationsInput,
  StrategyOption,
  StrategyRecommendation,
} from './strategy';
import { formatProcureFitApiError } from './procurefit-data.ts';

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

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      formatProcureFitApiError(path, response.status, await readErrorPayload(response)),
    );
  }
  return response.json();
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    throw new Error(
      formatProcureFitApiError(path, response.status, await readErrorPayload(response)),
    );
  }
  return response.json();
}

export const strategyGateApi = {
  getOptions: (itemId: string) =>
    getJson<StrategyOption[]>(`/options?itemId=${encodeURIComponent(itemId)}`),
  createOption: (payload: CreateStrategyOptionInput) =>
    postJson<StrategyOption>('/options', payload),
  getRecommendations: (itemId: string, period: string) =>
    getJson<StrategyRecommendation[]>(
      `/recommendations?itemId=${encodeURIComponent(itemId)}&period=${encodeURIComponent(period)}`,
    ),
  generateRecommendations: (payload: GenerateRecommendationsInput) =>
    postJson<StrategyRecommendation[]>('/recommendations/generate', payload),
};
