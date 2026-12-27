import { apiRequest } from '@/services/apiClient';
import type { HealthResponse } from '@/types/health';

export const healthService = {
  getHealth: (signal?: AbortSignal): Promise<HealthResponse> =>
    apiRequest<HealthResponse>('/health', { signal }),
};
