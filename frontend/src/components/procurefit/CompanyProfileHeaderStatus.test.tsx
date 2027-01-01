import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CompanyProfile } from '../../api/company-profile.api';
import { CompanyProfileHeaderStatus } from './CompanyProfileHeaderStatus';

const profile: CompanyProfile = {
  id: 'profile-1',
  legalName: 'Example Manufacturing Ltd',
  displayName: 'Example Manufacturing',
  industry: 'Manufacturing',
  headquartersCountry: 'VN',
  operatingCountries: [],
  companySizeBand: 'MEDIUM',
  procurementModel: 'HYBRID',
  strategicPriorities: [],
  businessConstraints: [],
  revisionNumber: 1,
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-01T00:00:00.000Z',
};

describe('CompanyProfileHeaderStatus', () => {
  it('renders loading, unconfigured and configured states distinctly', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <CompanyProfileHeaderStatus state={{ status: 'loading' }} onRetry={onRetry} />,
    );
    expect(screen.getByRole('status').textContent).toContain('Đang tải');

    rerender(
      <CompanyProfileHeaderStatus state={{ status: 'unconfigured' }} onRetry={onRetry} />,
    );
    expect(screen.getByText('Chưa khai báo hồ sơ doanh nghiệp')).toBeTruthy();

    rerender(
      <CompanyProfileHeaderStatus
        state={{ status: 'configured', profile }}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByText('Example Manufacturing • Manufacturing • VN')).toBeTruthy();
  });

  it('shows a retry action instead of the unconfigured state on fetch error', () => {
    const onRetry = vi.fn();
    render(
      <CompanyProfileHeaderStatus state={{ status: 'error' }} onRetry={onRetry} />,
    );

    expect(screen.getByRole('alert').textContent).toContain('Không thể tải');
    expect(screen.queryByText('Chưa khai báo hồ sơ doanh nghiệp')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
