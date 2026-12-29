import { apiClient } from './client'; // hoặc axios instance có gắn Bearer token

export interface ItemCategory {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  country: string;
  isDomestic: boolean;
  contactEmail?: string | null;
  contactPhone?: string | null;
  qualityScore: number;
  onTimeDeliveryRate: number;
  avgLeadTimeDays: number;
  capacityScore: number;
  isActive: boolean;
}

export interface ProcurementItem {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  category?: ItemCategory;
  unit: string;
  isCriticalToProduction: boolean;
  productionImpactScore: number;
  primarySupplierId?: string | null;
  primarySupplier?: Supplier | null;
  status: string;
}

export interface ImportRowError {
  row: number;
  field?: string;
  message: string;
}

export interface ImportResult {
  totalRows: number;
  successCount: number;
  failedCount: number;
  errors: ImportRowError[];
}

export const masterDataApi = {
  // Categories
  getCategories: () => apiClient.get<ItemCategory[]>('/master-data/categories').then((r) => r.data),
  createCategory: (payload: Partial<ItemCategory>) =>
    apiClient.post<ItemCategory>('/master-data/categories', payload).then((r) => r.data),
  importCategories: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient
      .post<ImportResult>('/master-data/categories/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  // Suppliers
  getSuppliers: () => apiClient.get<Supplier[]>('/master-data/suppliers').then((r) => r.data),
  createSupplier: (payload: Partial<Supplier>) =>
    apiClient.post<Supplier>('/master-data/suppliers', payload).then((r) => r.data),
  importSuppliers: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient
      .post<ImportResult>('/master-data/suppliers/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  // Procurement Items
  getItems: () => apiClient.get<ProcurementItem[]>('/master-data/items').then((r) => r.data),
  createItem: (payload: Partial<ProcurementItem>) =>
    apiClient.post<ProcurementItem>('/master-data/items', payload).then((r) => r.data),
  importItems: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient
      .post<ImportResult>('/master-data/items/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
};