export interface DatabaseHealth {
  status: 'up' | 'down';
  type: 'mysql' | 'postgres';
  latencyMs: number;
  version?: string;
  message?: string;
}

export interface HealthResponse {
  status: 'ok' | 'error';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: DatabaseHealth;
}
