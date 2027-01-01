import { useCallback, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { companyProfileApi } from '../api/company-profile.api';
import type {
  CompanyProfile,
  CompanyProfileInput,
  CompanyProfileRevision,
  CompanySizeBand,
  ProcurementModel,
} from '../api/company-profile.api';
import { useAuth } from '../contexts/AuthContext';
import { RoleCode } from '../types/auth';

interface ProfileForm {
  legalName: string;
  displayName: string;
  registrationCode: string;
  industry: string;
  subIndustry: string;
  businessDescription: string;
  headquartersCountry: string;
  operatingCountries: string;
  companySizeBand: CompanySizeBand | '';
  procurementModel: ProcurementModel | '';
  strategicPriorities: string;
  businessConstraints: string;
}

const EMPTY_FORM: ProfileForm = {
  legalName: '',
  displayName: '',
  registrationCode: '',
  industry: '',
  subIndustry: '',
  businessDescription: '',
  headquartersCountry: '',
  operatingCountries: '',
  companySizeBand: '',
  procurementModel: '',
  strategicPriorities: '',
  businessConstraints: '',
};

function formFromProfile(profile: CompanyProfile): ProfileForm {
  return {
    legalName: profile.legalName,
    displayName: profile.displayName,
    registrationCode: profile.registrationCode ?? '',
    industry: profile.industry,
    subIndustry: profile.subIndustry ?? '',
    businessDescription: profile.businessDescription ?? '',
    headquartersCountry: profile.headquartersCountry,
    operatingCountries: profile.operatingCountries.join('\n'),
    companySizeBand: profile.companySizeBand,
    procurementModel: profile.procurementModel,
    strategicPriorities: profile.strategicPriorities.join('\n'),
    businessConstraints: profile.businessConstraints.join('\n'),
  };
}

function parseLines(value: string): string[] {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function getErrorMessage(
  error: unknown,
  operation?: 'create' | 'update',
): string {
  if (isAxiosError(error) && error.response?.status === 409) {
    if (operation === 'update') {
      return 'Hồ sơ đã được người khác cập nhật. Hãy tải dữ liệu mới trước khi chỉnh sửa tiếp.';
    }
    if (operation === 'create') {
      const responseMessage = error.response.data?.message;
      return typeof responseMessage === 'string'
        ? responseMessage
        : 'Hồ sơ doanh nghiệp đã tồn tại. Hãy tải lại dữ liệu hồ sơ.';
    }
  }
  return error instanceof Error
    ? error.message
    : 'Không thể hoàn thành thao tác hồ sơ doanh nghiệp.';
}

function countryCodesAreValid(value: string): boolean {
  return parseLines(value).every((country) => /^[A-Z]{2}$/.test(country));
}

export function CompanyProfilePage() {
  const { hasRole } = useAuth();
  const canManage = hasRole(RoleCode.SYSTEM_ADMIN, RoleCode.PROCUREMENT_MANAGER);
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [history, setHistory] = useState<CompanyProfileRevision[]>([]);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isRevisionConflict, setIsRevisionConflict] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadProfile = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await companyProfileApi.get();
      setProfile(result);
      setForm(result ? formFromProfile(result) : EMPTY_FORM);
      return true;
    } catch (loadError) {
      setError(getErrorMessage(loadError));
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    if (!canManage) return;
    try {
      setHistory(await companyProfileApi.getHistory());
      setHistoryError(null);
    } catch (loadError) {
      setHistoryError(getErrorMessage(loadError));
    }
  }, [canManage]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const updateForm = (field: keyof ProfileForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const reloadAfterConflict = async () => {
    if (await loadProfile()) {
      setIsRevisionConflict(false);
      setIsEditing(false);
      setSuccess('Đã tải hồ sơ mới nhất. Bạn có thể tiếp tục chỉnh sửa.');
    }
  };

  const validateForm = (): CompanyProfileInput | null => {
    if (
      !form.legalName.trim() ||
      !form.displayName.trim() ||
      !form.industry.trim() ||
      !form.companySizeBand ||
      !form.procurementModel
    ) {
      setError('Vui lòng nhập đầy đủ tên doanh nghiệp, tên hiển thị, ngành và quy mô/mô hình mua sắm.');
      return null;
    }
    if (!/^[A-Z]{2}$/.test(form.headquartersCountry.trim())) {
      setError('Quốc gia trụ sở phải là mã ISO 3166-1 alpha-2 viết hoa, ví dụ VN.');
      return null;
    }
    if (!countryCodesAreValid(form.operatingCountries)) {
      setError('Mỗi quốc gia hoạt động phải là mã ISO 3166-1 alpha-2 viết hoa.');
      return null;
    }

    return {
      legalName: form.legalName.trim(),
      displayName: form.displayName.trim(),
      registrationCode: form.registrationCode.trim() || null,
      industry: form.industry.trim(),
      subIndustry: form.subIndustry.trim() || null,
      businessDescription: form.businessDescription.trim() || null,
      headquartersCountry: form.headquartersCountry.trim(),
      operatingCountries: parseLines(form.operatingCountries),
      companySizeBand: form.companySizeBand,
      procurementModel: form.procurementModel,
      strategicPriorities: parseLines(form.strategicPriorities),
      businessConstraints: parseLines(form.businessConstraints),
    };
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = validateForm();
    if (!input) return;

    setIsSaving(true);
    setError(null);
    setSuccess(null);
    const operation = profile ? 'update' : 'create';
    try {
      const saved = profile
        ? await companyProfileApi.update({
            ...input,
            expectedRevisionNumber: profile.revisionNumber,
          })
        : await companyProfileApi.create(input);
      setProfile(saved);
      setForm(formFromProfile(saved));
      setIsEditing(false);
      setIsRevisionConflict(false);
      setSuccess('Đã lưu hồ sơ doanh nghiệp.');
      await loadHistory();
    } catch (saveError) {
      if (
        operation === 'update' &&
        isAxiosError(saveError) &&
        saveError.response?.status === 409
      ) {
        setIsRevisionConflict(true);
      }
      setError(getErrorMessage(saveError, operation));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await companyProfileApi.remove();
      setProfile(null);
      setForm(EMPTY_FORM);
      setIsEditing(false);
      setIsRevisionConflict(false);
      setConfirmDelete(false);
      setSuccess('Hồ sơ đã được xóa mềm. Lịch sử các phiên bản vẫn được giữ lại.');
      await loadHistory();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <div className="mx-auto max-w-5xl p-6 text-sm text-slate-600">Đang tải hồ sơ doanh nghiệp...</div>;
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Company Profile</h1>
        <p className="mt-1 text-sm text-slate-600">
          Thông tin do doanh nghiệp khai báo; hệ thống không tự điền dữ liệu mặc định.
        </p>
      </header>

      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {isRevisionConflict && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => void reloadAfterConflict()}
          className="rounded-lg border border-indigo-300 bg-white px-3 py-2 text-sm font-medium text-indigo-700 disabled:opacity-60"
        >
          {isLoading ? 'Đang tải...' : 'Tải dữ liệu mới'}
        </button>
      )}
      {success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>}

      {error && !profile && (
        <button type="button" onClick={() => void loadProfile()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          Thử tải lại
        </button>
      )}

      {!profile && !isEditing && !error && (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-800">Chưa thiết lập hồ sơ doanh nghiệp</h2>
          <p className="mt-2 text-sm text-slate-600">
            Hãy khai báo thông tin thật của doanh nghiệp. Không có dữ liệu mẫu được sử dụng.
          </p>
          {canManage ? (
            <button
              type="button"
              onClick={() => {
                setForm(EMPTY_FORM);
                setError(null);
                setIsEditing(true);
              }}
              className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Thiết lập hồ sơ
            </button>
          ) : (
            <p className="mt-4 text-xs text-slate-500">
              Liên hệ System Admin hoặc Procurement Manager để thiết lập hồ sơ.
            </p>
          )}
        </section>
      )}

      {profile && !isEditing && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">{profile.displayName}</h2>
              <p className="mt-1 text-sm text-slate-600">{profile.legalName}</p>
            </div>
            {canManage && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm(formFromProfile(profile));
                    setError(null);
                    setIsEditing(true);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"
                >
                  Chỉnh sửa
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="rounded-lg border border-rose-200 px-3 py-2 text-sm text-rose-700 hover:bg-rose-50"
                >
                  Xóa hồ sơ
                </button>
              </div>
            )}
          </div>

          {confirmDelete && (
            <div role="alertdialog" aria-label="Xác nhận xóa hồ sơ" className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm text-amber-900">
                Hồ sơ sẽ được ẩn; các phiên bản lịch sử vẫn được giữ lại. Bạn có chắc muốn tiếp tục?
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={isSaving} onClick={() => void handleDelete()} className="rounded-lg bg-rose-700 px-3 py-2 text-sm text-white disabled:opacity-60">
                  Xác nhận xóa mềm
                </button>
                <button type="button" disabled={isSaving} onClick={() => setConfirmDelete(false)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  Hủy
                </button>
              </div>
            </div>
          )}

          <dl className="grid gap-4 sm:grid-cols-2">
            <ProfileField label="Mã đăng ký doanh nghiệp" value={profile.registrationCode} />
            <ProfileField label="Ngành nghề" value={profile.industry} />
            <ProfileField label="Ngành phụ" value={profile.subIndustry} />
            <ProfileField label="Quốc gia trụ sở" value={profile.headquartersCountry} />
            <ProfileField label="Quy mô" value={profile.companySizeBand} />
            <ProfileField label="Mô hình mua sắm" value={profile.procurementModel} />
            <ProfileField label="Mô tả doanh nghiệp" value={profile.businessDescription} />
            <ProfileField label="Quốc gia đang hoạt động" value={profile.operatingCountries.join(', ')} />
            <ProfileField label="Ưu tiên chiến lược" value={profile.strategicPriorities.join('\n')} />
            <ProfileField label="Hạn chế và điều kiện" value={profile.businessConstraints.join('\n')} />
          </dl>
          <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
            Phiên bản {profile.revisionNumber} · Cập nhật {new Date(profile.updatedAt).toLocaleString()}
          </p>
        </section>
      )}

      {isEditing && canManage && (
        <form onSubmit={handleSave} noValidate className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            {profile ? 'Chỉnh sửa hồ sơ' : 'Thiết lập hồ sơ'}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Tên doanh nghiệp" value={form.legalName} required maxLength={200} onChange={(value) => updateForm('legalName', value)} />
            <TextField label="Tên hiển thị" value={form.displayName} required maxLength={150} onChange={(value) => updateForm('displayName', value)} />
            <TextField label="Mã đăng ký doanh nghiệp (không bắt buộc)" value={form.registrationCode} maxLength={100} onChange={(value) => updateForm('registrationCode', value)} />
            <TextField label="Ngành nghề" value={form.industry} required maxLength={150} onChange={(value) => updateForm('industry', value)} />
            <TextField label="Ngành phụ" value={form.subIndustry} maxLength={150} onChange={(value) => updateForm('subIndustry', value)} />
            <TextField
              label="Quốc gia trụ sở (ISO alpha-2)"
              value={form.headquartersCountry}
              required
              maxLength={2}
              placeholder="VN"
              onChange={(value) => updateForm('headquartersCountry', value.toUpperCase())}
            />
            <SelectField
              label="Quy mô doanh nghiệp"
              value={form.companySizeBand}
              options={[
                ['MICRO', 'Siêu nhỏ'],
                ['SMALL', 'Nhỏ'],
                ['MEDIUM', 'Vừa'],
                ['LARGE', 'Lớn'],
                ['ENTERPRISE', 'Tập đoàn'],
                ['UNSPECIFIED', 'Chưa phân loại'],
              ]}
              onChange={(value) => updateForm('companySizeBand', value)}
            />
            <SelectField
              label="Mô hình mua sắm"
              value={form.procurementModel}
              options={[
                ['CENTRALIZED', 'Tập trung'],
                ['DECENTRALIZED', 'Phân quyền'],
                ['HYBRID', 'Kết hợp'],
                ['UNSPECIFIED', 'Chưa phân loại'],
              ]}
              onChange={(value) => updateForm('procurementModel', value)}
            />
          </div>
          <TextAreaField label="Mô tả doanh nghiệp" value={form.businessDescription} maxLength={5000} onChange={(value) => updateForm('businessDescription', value)} />
          <TextAreaField label="Các quốc gia đang hoạt động (mỗi dòng một mã ISO alpha-2)" value={form.operatingCountries} onChange={(value) => updateForm('operatingCountries', value.toUpperCase())} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextAreaField label="Ưu tiên chiến lược (mỗi dòng một ưu tiên)" value={form.strategicPriorities} onChange={(value) => updateForm('strategicPriorities', value)} />
            <TextAreaField label="Hạn chế và điều kiện kinh doanh (mỗi dòng một mục)" value={form.businessConstraints} onChange={(value) => updateForm('businessConstraints', value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={isSaving || isRevisionConflict} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
              {isSaving ? 'Đang lưu...' : 'Lưu hồ sơ'}
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setIsEditing(false);
                setError(null);
                setForm(profile ? formFromProfile(profile) : EMPTY_FORM);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {historyError && canManage && (
        <p role="alert" className="text-xs text-amber-700">Không tải được lịch sử phiên bản: {historyError}</p>
      )}
      {canManage && history.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-800">Lịch sử hồ sơ</h2>
          <ol className="mt-3 space-y-2">
            {history.map((revision) => (
              <li key={revision.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                <span>Phiên bản {revision.revisionNumber} · {revision.action}</span>
                <time>{new Date(revision.createdAt).toLocaleString()}</time>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}

function ProfileField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-line text-sm text-slate-800">{value?.trim() || 'Chưa khai báo'}</dd>
    </div>
  );
}

function TextField({
  label,
  value,
  required = false,
  maxLength,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-slate-700">{label}{required ? ' *' : ''}</span>
      <input
        value={value}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  maxLength,
  onChange,
}: {
  label: string;
  value: string;
  maxLength?: number;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <textarea
        value={value}
        maxLength={maxLength}
        rows={3}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-slate-700">{label} *</span>
      <select
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
      >
        <option value="">Chọn giá trị</option>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>{optionLabel}</option>
        ))}
      </select>
    </label>
  );
}
