import { useState, type FormEvent } from 'react';
import {
  masterDataApi,
  type ItemCategory,
  type ProcurementItem,
  type Supplier,
} from '../api/masterData';

interface ProcurementItemFormModalProps {
  item: ProcurementItem | null;
  categories: ItemCategory[];
  suppliers: Supplier[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface ItemFormValues {
  code: string;
  name: string;
  categoryId: string;
  unit: string;
  isCriticalToProduction: boolean;
  productionImpactScore: string;
  primarySupplierId: string;
  status: string;
}

function createInitialValues(item: ProcurementItem | null): ItemFormValues {
  if (!item) {
    return {
      code: '',
      name: '',
      categoryId: '',
      unit: 'unit',
      isCriticalToProduction: false,
      productionImpactScore: '3',
      primarySupplierId: '',
      status: 'ACTIVE',
    };
  }

  return {
    code: item.code,
    name: item.name,
    categoryId: item.categoryId,
    unit: item.unit,
    isCriticalToProduction: item.isCriticalToProduction,
    productionImpactScore: String(item.productionImpactScore),
    primarySupplierId: item.primarySupplierId ?? '',
    status: item.status,
  };
}

function responseMessage(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null || !('message' in payload)) {
    return undefined;
  }

  const { message } = payload;
  if (typeof message === 'string') return message;
  if (Array.isArray(message) && message.every((entry) => typeof entry === 'string')) {
    return message.join('; ');
  }
  return undefined;
}

function getErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const { response } = error;
    if (typeof response === 'object' && response !== null && 'data' in response) {
      const message = responseMessage(response.data);
      if (message) return message;
    }
  }

  return error instanceof Error ? error.message : 'Không thể lưu hàng hóa.';
}

export function ProcurementItemFormModal({
  item,
  categories,
  suppliers,
  onClose,
  onSaved,
}: ProcurementItemFormModalProps) {
  const [values, setValues] = useState(() => createInitialValues(item));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const code = values.code.trim();
    const name = values.name.trim();
    const unit = values.unit.trim();
    const status = values.status.trim();
    const productionImpactScore = Number(values.productionImpactScore);

    if (!item && (!code || code.length > 50)) {
      setErrorMessage('Mã hàng là bắt buộc và tối đa 50 ký tự.');
      return;
    }
    if (!name || name.length > 200) {
      setErrorMessage('Tên hàng là bắt buộc và tối đa 200 ký tự.');
      return;
    }
    if (!categories.some((category) => category.id === values.categoryId)) {
      setErrorMessage('Hãy chọn nhóm hàng hiện có.');
      return;
    }
    if (!unit || unit.length > 50) {
      setErrorMessage('Đơn vị là bắt buộc và tối đa 50 ký tự.');
      return;
    }
    if (!Number.isInteger(productionImpactScore) || productionImpactScore < 1 || productionImpactScore > 5) {
      setErrorMessage('Điểm ảnh hưởng sản xuất phải là số nguyên từ 1 đến 5.');
      return;
    }
    if (!status || status.length > 30) {
      setErrorMessage('Trạng thái là bắt buộc và tối đa 30 ký tự.');
      return;
    }
    if (
      values.primarySupplierId &&
      !suppliers.some((supplier) => supplier.id === values.primarySupplierId)
    ) {
      setErrorMessage('Hãy chọn nhà cung cấp hiện có hoặc để trống.');
      return;
    }

    const fields = {
      name,
      categoryId: values.categoryId,
      unit,
      isCriticalToProduction: values.isCriticalToProduction,
      productionImpactScore,
      primarySupplierId: values.primarySupplierId || null,
      status,
    };

    setSaving(true);
    try {
      if (item) {
        await masterDataApi.updateItem(item.id, fields);
      } else {
        await masterDataApi.createItem({ code, ...fields });
      }
      await onSaved();
      onClose();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-form-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
      >
        <h2 id="item-form-title" className="mb-1 text-lg font-semibold text-gray-900">
          {item ? 'Chỉnh sửa hàng hóa' : 'Tạo hàng hóa'}
        </h2>
        <p className="mb-4 text-xs text-gray-500">
          Giá trị ban đầu khớp mặc định của entity: đơn vị “unit”, criticality tắt, điểm 3 và trạng thái ACTIVE.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Mã hàng</span>
              <input
                required={!item}
                maxLength={50}
                disabled={Boolean(item) || saving}
                value={values.code}
                onChange={(event) => setValues((current) => ({ ...current, code: event.target.value }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 disabled:bg-gray-100"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Tên hàng</span>
              <input
                required
                maxLength={200}
                value={values.name}
                onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Nhóm hàng</span>
              <select
                required
                value={values.categoryId}
                onChange={(event) => setValues((current) => ({ ...current, categoryId: event.target.value }))}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
              >
                <option value="">Chọn nhóm hàng</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.code} — {category.name}
                  </option>
                ))}
              </select>
              {categories.length === 0 && (
                <span className="block text-xs text-rose-600">Cần có nhóm hàng trước khi tạo hàng hóa.</span>
              )}
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Đơn vị</span>
              <input
                required
                maxLength={50}
                value={values.unit}
                onChange={(event) => setValues((current) => ({ ...current, unit: event.target.value }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Ảnh hưởng sản xuất (1–5)</span>
              <input
                type="number"
                required
                min={1}
                max={5}
                step={1}
                value={values.productionImpactScore}
                onChange={(event) =>
                  setValues((current) => ({ ...current, productionImpactScore: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Trạng thái</span>
              <input
                required
                maxLength={30}
                value={values.status}
                onChange={(event) => setValues((current) => ({ ...current, status: event.target.value }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="font-medium text-gray-700">Nhà cung cấp chính (không bắt buộc)</span>
              <select
                value={values.primarySupplierId}
                onChange={(event) =>
                  setValues((current) => ({ ...current, primarySupplierId: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
              >
                <option value="">Không chọn nhà cung cấp chính</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.code} — {supplier.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={values.isCriticalToProduction}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  isCriticalToProduction: event.target.checked,
                }))
              }
              className="h-4 w-4 rounded border-gray-300"
            />
            Critical đối với sản xuất
          </label>

          {errorMessage && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {errorMessage}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || categories.length === 0}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : item ? 'Lưu thay đổi' : 'Tạo hàng hóa'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
