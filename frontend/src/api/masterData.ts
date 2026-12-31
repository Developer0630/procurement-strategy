import { apiClient } from './client'; // hoặc axios instance có gắn Bearer token
import {
  SUPPLY_RISK_COLLECTION_PATH,
  supplyRiskAssessmentPath,
} from './supplyRiskContract';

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

export interface CreateProcurementItemInput {
  code: string;
  name: string;
  categoryId: string;
  unit?: string;
  isCriticalToProduction?: boolean;
  productionImpactScore?: number;
  primarySupplierId?: string | null;
  status?: string;
}

export interface UpdateProcurementItemInput {
  name?: string;
  categoryId?: string;
  unit?: string;
  isCriticalToProduction?: boolean;
  productionImpactScore?: number;
  primarySupplierId?: string | null;
  status?: string;
}

export interface SpendForecast {
  id: string;
  itemId: string;
  item?: ProcurementItem;
  supplierId?: string | null;
  period: string;
  unitPrice: number | string;
  annualQuantity: number | string;
  logisticsCost: number | string;
  totalSpend: number | string;
  forecastQuantity: number | string;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSpendForecastInput {
  itemId: string;
  period: string;
  unitPrice: number;
  annualQuantity: number;
  logisticsCost?: number;
  currency?: string;
  supplierId?: string | null;
  forecastQuantity?: number;
}

export interface UpdateSpendForecastInput {
  itemId?: string;
  period?: string;
  unitPrice?: number;
  annualQuantity?: number;
  logisticsCost?: number;
  currency?: string;
  supplierId?: string | null;
  forecastQuantity?: number;
}

export interface SupplyRiskAssessment {
  id: string;
  itemId: string;
  item?: ProcurementItem;
  supplierCount: number;
  dependencyRate: number | string;
  marketVolatilityScore: number;
  leadTimeRiskScore: number;
  overallRiskScore: number | string;
  notes?: string | null;
  assessedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplyRiskInput {
  itemId: string;
  supplierCount: number;
  dependencyRate: number;
  marketVolatilityScore: number;
  leadTimeRiskScore: number;
  notes?: string;
}

export interface UpdateSupplyRiskInput {
  itemId?: string;
  supplierCount?: number;
  dependencyRate?: number;
  marketVolatilityScore?: number;
  leadTimeRiskScore?: number;
  notes?: string | null;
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
  createItem: (payload: CreateProcurementItemInput) =>
    apiClient.post<ProcurementItem>('/master-data/items', payload).then((r) => r.data),
  updateItem: (id: string, payload: UpdateProcurementItemInput) =>
    apiClient.patch<ProcurementItem>(`/master-data/items/${encodeURIComponent(id)}`, payload).then((r) => r.data),
  importItems: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient
      .post<ImportResult>('/master-data/items/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  // Spend Forecasts
  getSpendForecasts: (itemId?: string) =>
    apiClient
      .get<SpendForecast[]>('/master-data/spend-forecasts', {
        params: itemId ? { itemId } : undefined,
      })
      .then((r) => r.data),
  createSpendForecast: (payload: CreateSpendForecastInput) =>
    apiClient.post<SpendForecast>('/master-data/spend-forecasts', payload).then((r) => r.data),
  updateSpendForecast: (id: string, payload: UpdateSpendForecastInput) =>
    apiClient
      .patch<SpendForecast>(`/master-data/spend-forecasts/${encodeURIComponent(id)}`, payload)
      .then((r) => r.data),

  // Supply Risk Assessments
  getSupplyRiskAssessments: (itemId?: string) =>
    apiClient
      .get<SupplyRiskAssessment[]>(SUPPLY_RISK_COLLECTION_PATH, {
        params: itemId ? { itemId } : undefined,
      })
      .then((r) => r.data),
  createSupplyRiskAssessment: (payload: CreateSupplyRiskInput) =>
    apiClient.post<SupplyRiskAssessment>(SUPPLY_RISK_COLLECTION_PATH, payload).then((r) => r.data),
  updateSupplyRiskAssessment: (id: string, payload: UpdateSupplyRiskInput) =>
    apiClient
      .patch<SupplyRiskAssessment>(supplyRiskAssessmentPath(id), payload)
      .then((r) => r.data),
};