import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { companyProfileApi } from '../api/company-profile.api';
import type { CompanyProfile } from '../api/company-profile.api';
import { CompanyProfilePage } from './CompanyProfilePage';

const { roles } = vi.hoisted(() => ({ roles: [] as string[] }));

vi.mock('../api/company-profile.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/company-profile.api')>();
  return {
    ...actual,
    companyProfileApi: {
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      getHistory: vi.fn(),
    },
  };
});

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    hasRole: (...requiredRoles: string[]) =>
      requiredRoles.some((role) => roles.includes(role)),
  }),
}));

const existingProfile: CompanyProfile = {
  id: 'profile-1',
  legalName: 'Example Manufacturing Ltd',
  displayName: 'Example Manufacturing',
  registrationCode: null,
  industry: 'Manufacturing',
  subIndustry: null,
  businessDescription: null,
  headquartersCountry: 'VN',
  operatingCountries: ['VN'],
  companySizeBand: 'MEDIUM',
  procurementModel: 'HYBRID',
  strategicPriorities: ['Resilience'],
  businessConstraints: [],
  revisionNumber: 2,
  createdBy: 'user-1',
  updatedBy: 'user-1',
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-02T00:00:00.000Z',
};

const api = vi.mocked(companyProfileApi);

function setRoles(nextRoles: string[]) {
  roles.splice(0, roles.length, ...nextRoles);
}

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText('Tên doanh nghiệp *'), {
    target: { value: 'Example Manufacturing Ltd' },
  });
  fireEvent.change(screen.getByLabelText('Tên hiển thị *'), {
    target: { value: 'Example Manufacturing' },
  });
  fireEvent.change(screen.getByLabelText('Ngành nghề *'), {
    target: { value: 'Manufacturing' },
  });
  fireEvent.change(screen.getByLabelText('Quốc gia trụ sở (ISO alpha-2) *'), {
    target: { value: 'VN' },
  });
  fireEvent.change(screen.getByLabelText('Quy mô doanh nghiệp *'), {
    target: { value: 'MEDIUM' },
  });
  fireEvent.change(screen.getByLabelText('Mô hình mua sắm *'), {
    target: { value: 'HYBRID' },
  });
}

describe('CompanyProfilePage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    setRoles(['PROCUREMENT_MANAGER']);
    api.get.mockReset().mockResolvedValue(null);
    api.create.mockReset();
    api.update.mockReset();
    api.remove.mockReset();
    api.getHistory.mockReset().mockResolvedValue([]);
  });

  it('shows an empty state and permits a manager to start profile setup', async () => {
    render(<CompanyProfilePage />);

    expect(await screen.findByText('Chưa thiết lập hồ sơ doanh nghiệp')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Thiết lập hồ sơ' }));

    expect(screen.getByRole('heading', { name: 'Thiết lập hồ sơ' })).toBeTruthy();
  });

  it('loads a profile for read-only users without exposing edit actions', async () => {
    setRoles(['VIEWER']);
    api.get.mockResolvedValue(existingProfile);
    render(<CompanyProfilePage />);

    expect(await screen.findByText('Example Manufacturing')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull();
    expect(api.getHistory).not.toHaveBeenCalled();
  });

  it('creates a profile using API data and shows a success state', async () => {
    api.create.mockResolvedValue(existingProfile);
    render(<CompanyProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thiết lập hồ sơ' }));
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));

    await waitFor(() => {
      expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
        legalName: 'Example Manufacturing Ltd',
        headquartersCountry: 'VN',
        operatingCountries: [],
        strategicPriorities: [],
      }));
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Đã lưu hồ sơ doanh nghiệp.',
    );
    expect(screen.getByText(/Phiên bản/).textContent).toContain('2');
  });

  it('updates an existing profile and reloads its revision history', async () => {
    api.get.mockResolvedValue(existingProfile);
    api.update.mockResolvedValue({
      ...existingProfile,
      displayName: 'Example Group',
      revisionNumber: 3,
    });
    render(<CompanyProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa' }));
    fireEvent.change(screen.getByLabelText('Tên hiển thị *'), {
      target: { value: 'Example Group' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));

    await waitFor(() => {
      expect(api.update).toHaveBeenCalledWith(expect.objectContaining({
        displayName: 'Example Group',
        expectedRevisionNumber: existingProfile.revisionNumber,
      }));
    });
    expect(await screen.findByText('Example Group')).toBeTruthy();
    expect(api.getHistory).toHaveBeenCalledTimes(2);
  });

  it('reports a revision conflict and requires reloading before continuing edits', async () => {
    const latestProfile = {
      ...existingProfile,
      displayName: 'Latest Company Name',
      revisionNumber: 3,
    };
    api.get
      .mockResolvedValueOnce(existingProfile)
      .mockResolvedValueOnce(latestProfile);
    api.update.mockRejectedValueOnce(
      Object.assign(new Error('Request failed with status code 409'), {
        isAxiosError: true,
        response: { status: 409 },
      }),
    );
    render(<CompanyProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa' }));
    fireEvent.change(screen.getByLabelText('Tên hiển thị *'), {
      target: { value: 'Stale Company Name' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Hồ sơ đã được người khác cập nhật',
    );
    expect(api.update).toHaveBeenCalledWith(expect.objectContaining({
      expectedRevisionNumber: existingProfile.revisionNumber,
    }));
    expect(screen.getByRole('button', { name: 'Lưu hồ sơ' })).toHaveProperty(
      'disabled',
      true,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tải dữ liệu mới' }));
    expect(await screen.findByText('Latest Company Name')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Chỉnh sửa hồ sơ' })).toBeNull();
    expect(screen.getByText(/Phiên bản/).textContent).toContain('3');
  });

  it('reports a create conflict as an existing profile without marking a revision conflict', async () => {
    api.create.mockRejectedValueOnce(
      Object.assign(new Error('Request failed with status code 409'), {
        isAxiosError: true,
        response: {
          status: 409,
          data: { message: 'Hồ sơ doanh nghiệp đã tồn tại.' },
        },
      }),
    );
    render(<CompanyProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thiết lập hồ sơ' }));
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Hồ sơ doanh nghiệp đã tồn tại.',
    );
    expect(screen.queryByText('Hồ sơ đã được người khác cập nhật')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tải dữ liệu mới' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Thử tải lại' })).toBeTruthy();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('validates country codes before sending the request', async () => {
    render(<CompanyProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thiết lập hồ sơ' }));
    fillRequiredFields();
    fireEvent.change(screen.getByLabelText('Quốc gia trụ sở (ISO alpha-2) *'), {
      target: { value: 'Vietnam' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'mã ISO 3166-1 alpha-2',
    );
    expect(api.create).not.toHaveBeenCalled();
  });

  it('shows API load errors instead of presenting an empty profile as fact', async () => {
    api.get.mockRejectedValue(new Error('Server unavailable'));
    render(<CompanyProfilePage />);

    expect((await screen.findByRole('alert')).textContent).toContain('Server unavailable');
    expect(screen.queryByText('Chưa thiết lập hồ sơ doanh nghiệp')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại' }));
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('soft-deletes only after explicit confirmation', async () => {
    api.get.mockResolvedValue(existingProfile);
    api.remove.mockResolvedValue({ deleted: true });
    render(<CompanyProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa hồ sơ' }));

    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa mềm' }));

    await waitFor(() => expect(api.remove).toHaveBeenCalledOnce());
    expect(await screen.findByText('Chưa thiết lập hồ sơ doanh nghiệp')).toBeTruthy();
  });
});
