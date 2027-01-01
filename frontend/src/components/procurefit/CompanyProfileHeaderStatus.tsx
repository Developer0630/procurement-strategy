import type { CompanyProfile } from '../../api/company-profile.api';

export type CompanyProfileHeaderState =
  | { status: 'loading' }
  | { status: 'unconfigured' }
  | { status: 'error' }
  | { status: 'configured'; profile: CompanyProfile };

export function CompanyProfileHeaderStatus({
  state,
  onRetry,
}: {
  state: CompanyProfileHeaderState;
  onRetry: () => void;
}) {
  if (state.status === 'loading') {
    return <span role="status">Đang tải hồ sơ doanh nghiệp...</span>;
  }
  if (state.status === 'unconfigured') {
    return <span>Chưa khai báo hồ sơ doanh nghiệp</span>;
  }
  if (state.status === 'error') {
    return (
      <>
        <span role="alert">Không thể tải hồ sơ doanh nghiệp.</span>{' '}
        <button type="button" onClick={onRetry} className="underline">
          Thử tải lại
        </button>
      </>
    );
  }

  return (
    <span>
      {[
        state.profile.displayName,
        state.profile.industry,
        state.profile.headquartersCountry,
      ].join(' • ')}
    </span>
  );
}
