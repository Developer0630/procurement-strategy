import { useState, type FormEvent } from 'react';
import {
  masterDataApi,
  type ProcurementItem,
  type SupplyRiskAssessment,
} from '../api/masterData';

interface SupplyRiskFormValues {
  itemId: string;
  supplierCount: string;
  dependencyRate: string;
  marketVolatilityScore: string;
  leadTimeRiskScore: string;
  notes: string;
}

interface SupplyRiskFormModalProps {
  assessment: SupplyRiskAssessment | null;
  items: ProcurementItem[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function initialValues(assessment: SupplyRiskAssessment | null): SupplyRiskFormValues {
  return {
    itemId: assessment?.itemId ?? '',
    supplierCount: assessment ? String(assessment.supplierCount) : '',
    dependencyRate: assessment ? String(assessment.dependencyRate) : '',
    marketVolatilityScore: assessment ? String(assessment.marketVolatilityScore) : '',
    leadTimeRiskScore: assessment ? String(assessment.leadTimeRiskScore) : '',
    notes: assessment?.notes ?? '',
  };
}

function decimalInRange(value: string, minimum: number, maximum: number): number | undefined {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : undefined;
}

function integerInRange(value: string, minimum: number, maximum: number): number | undefined {
  if (!/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : undefined;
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
  return error instanceof Error ? error.message : 'Không thể lưu đánh giá rủi ro cung ứng.';
}

function riskScorePreview(
  dependencyRate: number | undefined,
  marketVolatilityScore: number | undefined,
  leadTimeRiskScore: number | undefined,
): number | undefined {
  if (
    dependencyRate === undefined ||
    marketVolatilityScore === undefined ||
    leadTimeRiskScore === undefined
  ) {
    return undefined;
  }
  const dependencyScore = 1 + (dependencyRate / 100) * 4;
  return Number(
    (
      dependencyScore * 0.4 +
      marketVolatilityScore * 0.3 +
      leadTimeRiskScore * 0.3
    ).toFixed(2),
  );
}

export function SupplyRiskFormModal({
  assessment,
  items,
  onClose,
  onSaved,
}: SupplyRiskFormModalProps) {
  const [values, setValues] = useState(() => initialValues(assessment));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const supplierCount = integerInRange(values.supplierCount, 1, 2147483647);
  const dependencyRate = decimalInRange(values.dependencyRate, 0, 100);
  const marketVolatilityScore = integerInRange(values.marketVolatilityScore, 1, 5);
  const leadTimeRiskScore = integerInRange(values.leadTimeRiskScore, 1, 5);
  const overallRiskScore = riskScorePreview(
    dependencyRate,
    marketVolatilityScore,
    leadTimeRiskScore,
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!items.some((item) => item.id === values.itemId)) {
      setErrorMessage('Hãy chọn mặt hàng hiện có.');
      return;
    }
    if (
      supplierCount === undefined ||
      dependencyRate === undefined ||
      marketVolatilityScore === undefined ||
      leadTimeRiskScore === undefined
    ) {
      setErrorMessage('Nhập đủ tiêu chí với giới hạn số liệu được hiển thị.');
      return;
    }

    const payload = {
      itemId: values.itemId,
      supplierCount,
      dependencyRate,
      marketVolatilityScore,
      leadTimeRiskScore,
    };

    setSaving(true);
    try {
      if (assessment) {
        await masterDataApi.updateSupplyRiskAssessment(assessment.id, {
          ...payload,
          notes: values.notes.trim() || null,
        });
      } else {
        await masterDataApi.createSupplyRiskAssessment({
          ...payload,
          notes: values.notes.trim() || undefined,
        });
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
        aria-labelledby="supply-risk-form-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
      >
        <h2 id="supply-risk-form-title" className="mb-4 text-lg font-semibold text-gray-900">
          {assessment ? 'Chỉnh sửa đánh giá rủi ro' : 'Tạo đánh giá rủi ro'}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-gray-700">Mặt hàng</span>
            <select
              required
              value={values.itemId}
              onChange={(event) => setValues((current) => ({ ...current, itemId: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
            >
              <option value="">Chọn mặt hàng</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
            {items.length === 0 && (
              <span className="block text-xs text-rose-600">Cần có mặt hàng trước khi đánh giá rủi ro.</span>
            )}
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Số nhà cung cấp</span>
              <input
                required
                type="number"
                min={1}
                max={2147483647}
                step={1}
                value={values.supplierCount}
                onChange={(event) =>
                  setValues((current) => ({ ...current, supplierCount: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Tỷ lệ phụ thuộc (%)</span>
              <input
                required
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={values.dependencyRate}
                onChange={(event) =>
                  setValues((current) => ({ ...current, dependencyRate: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Biến động thị trường (1–5)</span>
              <input
                required
                type="number"
                min={1}
                max={5}
                step={1}
                value={values.marketVolatilityScore}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    marketVolatilityScore: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Rủi ro lead time (1–5)</span>
              <input
                required
                type="number"
                min={1}
                max={5}
                step={1}
                value={values.leadTimeRiskScore}
                onChange={(event) =>
                  setValues((current) => ({ ...current, leadTimeRiskScore: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          </div>

          <label className="block space-y-1 text-sm">
            <span className="font-medium text-gray-700">Ghi chú (không bắt buộc)</span>
            <textarea
              rows={3}
              value={values.notes}
              onChange={(event) => setValues((current) => ({ ...current, notes: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>

          <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700" aria-live="polite">
            Overall risk score:{' '}
            {overallRiskScore === undefined
              ? 'Nhập đủ tiêu chí để tính điểm.'
              : overallRiskScore.toFixed(2)}
            <span className="mt-1 block text-xs text-gray-500">
              Điểm được tính lại và lưu ở backend; không nhận điểm do frontend gửi lên.
            </span>
          </p>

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
              disabled={saving || items.length === 0}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : assessment ? 'Lưu thay đổi' : 'Tạo đánh giá'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
