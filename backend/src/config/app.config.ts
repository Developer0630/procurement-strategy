import { registerAs } from '@nestjs/config';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  appName: string;
  appVersion: string;
  apiPrefix: string;
  corsOrigins: string[];
}

export const appConfig = registerAs('app', (): AppConfig => {
  const rawOrigins = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  const corsOrigins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number.parseInt(process.env.PORT ?? '3000', 10),
    appName: process.env.APP_NAME ?? 'Procurement Strategy API',
    appVersion: process.env.APP_VERSION ?? '0.1.0',
    apiPrefix: (process.env.API_PREFIX ?? 'api/v1').replace(/^\/+|\/+$/g, ''),
    corsOrigins,
  };
});
