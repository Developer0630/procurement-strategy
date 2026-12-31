import { useState, type FormEvent } from 'react';
import {
  masterDataApi,
  type ProcurementItem,
  type SpendForecast,
} from '../api/masterData';

type PeriodMode = 'year' | 'quarter' | 'month' | 'custom';

function getPeriodMode(value: string): PeriodMode {
  if (value === 'year' || value === 'quarter' || value === 'month' || value === 'custom') {
    return value;
  }
  return 'custom';
}

interface PeriodParts {
  mode: PeriodMode;
  year: string;
  part: string;
  custom: string;
}

interface SpendForecastFormValues extends PeriodParts {
  itemId: string;
  unitPrice: string;
  annualQuantity: string;
  logisticsCost: string;
  currency: string;
}

interface SpendForecastFormModalProps {
  forecast: SpendForecast | null;
  items: ProcurementItem[];
  currencies: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function parsePeriod(period: string): PeriodParts {
  const yearMatch = /^(\d{4})$/.exec(period);
  if (yearMatch) {
    return { mode: 'year', year: yearMatch[1], part: '1', custom: '' };
  }

  const quarterMatch = /^(\d{4})-Q([1-4])$/i.exec(period);
  if (quarterMatch) {
    return { mode: 'quarter', year: quarterMatch[1], part: quarterMatch[2], custom: '' };
  }

  const monthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (monthMatch) {
    return { mode: 'month', year: monthMatch[1], part: monthMatch[2], custom: '' };
  }

  return { mode: 'custom', year: '', part: '1', custom: period };
}

function initialValues(forecast: SpendForecast | null): SpendForecastFormValues {
  const period = forecast
    ? parsePeriod(forecast.period)
    : { mode: 'year' as const, year: '', part: '1', custom: '' };
  return {
    ...period,
    itemId: forecast?.itemId ?? '',
    unitPrice: forecast ? String(forecast.unitPrice) : '',
    annualQuantity: forecast ? String(forecast.annualQuantity) : '',
    logisticsCost: forecast ? String(forecast.logisticsCost) : '',
    currency: forecast?.currency ?? 'VND',
  };
}

function toPeriod(values: PeriodParts): string | undefined {
  if (values.mode === 'custom') {
    const period = values.custom.trim();
    return period.length > 0 && period.length <= 20 ? period : undefined;
  }
  if (!/^\d{4}$/.test(values.year)) return undefined;
  if (values.mode === 'year') return values.year;
  if (values.mode === 'quarter' && /^[1-4]$/.test(values.part)) {
    return `${values.year}-Q${values.part}`;
  }
  if (values.mode === 'month' && /^(0[1-9]|1[0-2])$/.test(values.part)) {
    return `${values.year}-${values.part}`;
  }
  return undefined;
}

function parseAmount(value: string): number | undefined {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return undefined;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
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
  return error instanceof Error ? error.message : 'Không thể lưu dự báo chi tiêu.';
}

function formatAmount(value: number): string {
  return value.toLocaleString('vi-VN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function SpendForecastFormModal({
  forecast,
  items,
  currencies,
  onClose,
  onSaved,
}: SpendForecastFormModalProps) {
  const [values, setValues] = useState(() => initialValues(forecast));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const unitPrice = parseAmount(values.unitPrice);
  const annualQuantity = parseAmount(values.annualQuantity);
  const logisticsCost = parseAmount(values.logisticsCost);
  const totalPreview =
    unitPrice !== undefined && annualQuantity !== undefined && logisticsCost !== undefined
      ? unitPrice * annualQuantity + logisticsCost
      : undefined;
  const period = toPeriod(values);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!items.some((item) => item.id === values.itemId)) {
      setErrorMessage('Hãy chọn mặt hàng hiện có.');
      return;
    }
    if (!period) {
      setErrorMessage('Hãy nhập kỳ dự báo hợp lệ (tối đa 20 ký tự).');
      return;
    }
    if (unitPrice === undefined || annualQuantity === undefined || logisticsCost === undefined) {
      setErrorMessage('Đơn giá, số lượng và chi phí logistics phải là số không âm, tối đa 2 chữ số thập phân.');
      return;
    }
    if (!Number.isFinite(totalPreview) || (totalPreview ?? 0) >= 1e16) {
      setErrorMessage('Tổng chi tiêu vượt quá giới hạn lưu trữ.');
      return;
    }
    const currency = values.currency.trim().toUpperCase();
    if (!currency || currency.length > 10) {
      setErrorMessage('Mã tiền tệ là bắt buộc và tối đa 10 ký tự.');
      return;
    }

    const payload = {
      itemId: values.itemId,
      period,
      unitPrice,
      annualQuantity,
      logisticsCost,
      currency,
    };

    setSaving(true);
    try {
      if (forecast) {
        await masterDataApi.updateSpendForecast(forecast.id, payload);
      } else {
        await masterDataApi.createSpendForecast(payload);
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
        aria-labelledby="spend-forecast-form-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
      >
        <h2 id="spend-forecast-form-title" className="mb-4 text-lg font-semibold text-gray-900">
          {forecast ? 'Chỉnh sửa dự báo chi tiêu' : 'Tạo dự báo chi tiêu'}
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
              <span className="block text-xs text-rose-600">Cần có mặt hàng trước khi tạo dự báo.</span>
            )}
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Loại kỳ</span>
              <select
                value={values.mode}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    mode: getPeriodMode(event.target.value),
                  }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
              >
                <option value="year">Năm</option>
                <option value="quarter">Quý</option>
                <option value="month">Tháng</option>
                <option value="custom">Tùy chỉnh</option>
              </select>
            </label>
            {values.mode === 'custom' ? (
              <label className="space-y-1 text-sm">
                <span className="font-medium text-gray-700">Kỳ dự báo</span>
                <input
                  required
                  maxLength={20}
                  value={values.custom}
                  onChange={(event) => setValues((current) => ({ ...current, custom: event.target.value }))}
                  placeholder="Tối đa 20 ký tự"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
            ) : (
              <>
                <label className="space-y-1 text-sm">
                  <span className="font-medium text-gray-700">Năm</span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={4}
                    value={values.year}
                    onChange={(event) => setValues((current) => ({ ...current, year: event.target.value }))}
                    placeholder="YYYY"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </label>
                {values.mode !== 'year' && (
                  <label className="space-y-1 text-sm sm:col-span-2">
                    <span className="font-medium text-gray-700">
                      {values.mode === 'quarter' ? 'Quý' : 'Tháng'}
                    </span>
                    <select
                      value={values.part}
                      onChange={(event) => setValues((current) => ({ ...current, part: event.target.value }))}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
                    >
                      {values.mode === 'quarter'
                        ? ['1', '2', '3', '4'].map((quarter) => (
                            <option key={quarter} value={quarter}>
                              Quý {quarter}
                            </option>
                          ))
                        : Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0')).map(
                            (month) => (
                              <option key={month} value={month}>
                                {month}
                              </option>
                            ),
                          )}
                    </select>
                  </label>
                )}
              </>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Đơn giá</span>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={values.unitPrice}
                onChange={(event) => setValues((current) => ({ ...current, unitPrice: event.target.value }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Số lượng dự kiến</span>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={values.annualQuantity}
                onChange={(event) =>
                  setValues((current) => ({ ...current, annualQuantity: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Chi phí logistics</span>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={values.logisticsCost}
                onChange={(event) =>
                  setValues((current) => ({ ...current, logisticsCost: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-gray-700">Tiền tệ</span>
              <input
                required
                maxLength={10}
                list="spend-forecast-currencies"
                value={values.currency}
                onChange={(event) => setValues((current) => ({ ...current, currency: event.target.value }))}
                placeholder="VD: VND"
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
              <datalist id="spend-forecast-currencies">
                {Array.from(new Set(['VND', ...currencies])).map((currency) => (
                  <option key={currency} value={currency} />
                ))}
              </datalist>
            </label>
          </div>

          <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700" aria-live="polite">
            Tổng chi tiêu dự kiến:{' '}
            {totalPreview !== undefined && Number.isFinite(totalPreview) && totalPreview < 1e16
              ? `${formatAmount(Number(totalPreview.toFixed(2)))} ${values.currency.trim().toUpperCase()}`
              : 'Nhập đủ đơn giá, số lượng và logistics để xem tổng.'}
            <span className="mt-1 block text-xs text-gray-500">
              Tổng được tính và lưu ở backend theo công thức đơn giá × số lượng + logistics.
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
              {saving ? 'Đang lưu...' : forecast ? 'Lưu thay đổi' : 'Tạo dự báo'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
