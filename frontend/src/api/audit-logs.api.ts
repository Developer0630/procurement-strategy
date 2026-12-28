import { apiClient } from './client';

export interface AuditLogUser {
  id: string;
  email: string;
  fullName?: string;
}

export interface AuditLogItem {
  id: string;
  userId?: string | null;
  user?: AuditLogUser | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  details?: Record<string, unknown> | string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
}

export interface AuditLogsQuery {
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
  userId?: string;
}

export interface AuditLogsResponse {
  data: AuditLogItem[];
  total: number;
  page: number;
  limit: number;
}

export async function getAuditLogs(
  params: AuditLogsQuery = {},
): Promise<AuditLogsResponse> {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== ''),
  );

  const res = await apiClient.get<AuditLogsResponse | AuditLogItem[]>('/audit-logs', {
    params: cleanParams,
  });

  if (Array.isArray(res.data)) {
    const page = params.page ?? 1;
    const limit = params.limit ?? (res.data.length || 20);
    return {
      data: res.data,
      total: res.data.length,
      page,
      limit,
    };
  }

  return {
    data: res.data.data ?? [],
    total: res.data.total ?? 0,
    page: res.data.page ?? params.page ?? 1,
    limit: res.data.limit ?? params.limit ?? 20,
  };
}