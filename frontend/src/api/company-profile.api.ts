import { apiClient } from './client';

export type CompanySizeBand =
  | 'MICRO'
  | 'SMALL'
  | 'MEDIUM'
  | 'LARGE'
  | 'ENTERPRISE'
  | 'UNSPECIFIED';

export type ProcurementModel =
  | 'CENTRALIZED'
  | 'DECENTRALIZED'
  | 'HYBRID'
  | 'UNSPECIFIED';

export interface CompanyProfile {
  id: string;
  legalName: string;
  displayName: string;
  registrationCode?: string | null;
  industry: string;
  subIndustry?: string | null;
  businessDescription?: string | null;
  headquartersCountry: string;
  operatingCountries: string[];
  companySizeBand: CompanySizeBand;
  procurementModel: ProcurementModel;
  strategicPriorities: string[];
  businessConstraints: string[];
  revisionNumber: number;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface CompanyProfileInput {
  legalName: string;
  displayName: string;
  registrationCode?: string | null;
  industry: string;
  subIndustry?: string | null;
  businessDescription?: string | null;
  headquartersCountry: string;
  operatingCountries: string[];
  companySizeBand: CompanySizeBand;
  procurementModel: ProcurementModel;
  strategicPriorities: string[];
  businessConstraints: string[];
}

export interface CompanyProfileUpdateInput extends Partial<CompanyProfileInput> {
  expectedRevisionNumber: number;
}

export interface CompanyProfileRevision {
  id: string;
  profileId: string;
  revisionNumber: number;
  action: 'CREATED' | 'UPDATED' | 'DELETED' | 'RESTORED';
  snapshot: Record<string, unknown>;
  changedBy?: string | null;
  createdAt: string;
}

export const companyProfileApi = {
  async get(): Promise<CompanyProfile | null> {
    const response = await apiClient.get<CompanyProfile | null>('/company-profile');
    return response.data;
  },

  async create(input: CompanyProfileInput): Promise<CompanyProfile> {
    const response = await apiClient.post<CompanyProfile>('/company-profile', input);
    return response.data;
  },

  async update(input: CompanyProfileUpdateInput): Promise<CompanyProfile> {
    const response = await apiClient.patch<CompanyProfile>('/company-profile', input);
    return response.data;
  },

  async remove(): Promise<{ deleted: true }> {
    const response = await apiClient.delete<{ deleted: true }>('/company-profile');
    return response.data;
  },

  async getHistory(): Promise<CompanyProfileRevision[]> {
    const response = await apiClient.get<CompanyProfileRevision[]>(
      '/company-profile/history',
    );
    return response.data;
  },
};
