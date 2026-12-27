export const envConfig = {
  apiBaseUrl: (
    import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
  ).replace(/\/+$/, ''),
  appName: import.meta.env.VITE_APP_NAME ?? 'Procurement Strategy',
  appVersion: import.meta.env.VITE_APP_VERSION ?? '0.1.0',
  swaggerUrl:
    import.meta.env.VITE_SWAGGER_URL ?? 'http://localhost:3000/api/docs',
} as const;
