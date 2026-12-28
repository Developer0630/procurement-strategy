import { apiClient } from './client';
import { RoleCode } from '../types/auth';

export interface UserItem {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  roles: RoleCode[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedUsersResponse {
  data: UserItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface QueryUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: RoleCode | '';
  isActive?: boolean | '';
}

export interface CreateUserPayload {
  email: string;
  fullName: string;
  password: string;
  roleCodes: RoleCode[];
}

export interface UpdateUserPayload {
  fullName?: string;
  isActive?: boolean;
  roleCodes?: RoleCode[];
}

export const usersApi = {
  getAll: async (params: QueryUsersParams): Promise<PaginatedUsersResponse> => {
    const cleanParams: Record<string, any> = {};
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;
    if (params.search?.trim()) cleanParams.search = params.search.trim();
    if (params.role) cleanParams.role = params.role;
    if (params.isActive !== '' && params.isActive !== undefined) {
      cleanParams.isActive = params.isActive;
    }

    const { data } = await apiClient.get<PaginatedUsersResponse>('/users', {
      params: cleanParams,
    });
    return data;
  },

  create: async (payload: CreateUserPayload): Promise<UserItem> => {
    const { data } = await apiClient.post<UserItem>('/users', payload);
    return data;
  },

  update: async (id: string, payload: UpdateUserPayload): Promise<UserItem> => {
    const { data } = await apiClient.patch<UserItem>(`/users/${id}`, payload);
    return data;
  },

  updateStatus: async (id: string, isActive: boolean): Promise<UserItem> => {
    const { data } = await apiClient.patch<UserItem>(`/users/${id}/status`, {
      isActive,
    });
    return data;
  },

  resetPassword: async (id: string, newPassword: string) => {
    const { data } = await apiClient.patch(`/users/${id}/reset-password`, {
      newPassword,
    });
    return data;
  },
};