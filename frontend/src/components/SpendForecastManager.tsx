import { useEffect, useState } from 'react';
import {
  masterDataApi,
  type ProcurementItem,
  type SpendForecast,
} from '../api/masterData';
import { SpendForecastFormModal } from './SpendForecastFormModal';

interface SpendForecastManagerProps {
  items: ProcurementItem[];
}

function formatValue(value: number | string): string {
  if (typeof value === 'string' && value.trim() === '') return '—';
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? numericValue.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
    : String(value);
}

function formatMoney(value: number | string, currency: string): string {
  if (typeof value === 'string' && value.trim() === '') return '—';
  const numericValue = Number(value);
  const amount = Number.isFinite(numericValue)
    ? numericValue.toLocaleString('vi-VN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : String(value);
  return `${amount} ${currency}`;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể tải danh sách dự báo chi tiêu.';
}

export function SpendForecastManager({ items }: SpendForecastManagerProps) {
  const [forecasts, setForecasts] = useState<SpendForecast[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingForecast, setEditingForecast] = useState<SpendForecast | null>(null);

  const loadForecasts = async () => {
    setLoading(true);
    try {
      setForecasts(await masterDataApi.getSpendForecasts());
      setLoadError(null);
    } catch (error) {
      setLoadError(errorText(error));
      console.error('Spend forecast loading failed:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadForecasts();
  }, []);

  return (
    <section className="space-y-4">
      {loadError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {loadError}
        </p>
      )}
      <div className="flex justify-end">
        <button
          onClick={() => {
            setEditingForecast(null);
            setFormOpen(true);
          }}
          disabled={items.length === 0}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Thêm dự báo
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Đang tải dự báo...</div>
        ) : loadError ? (
          <div className="p-8 text-center text-sm text-rose-600">
            Không thể hiển thị danh sách dự báo khi API tải dữ liệu thất bại.
          </div>
        ) : forecasts.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Chưa có dữ liệu dự báo chi tiêu. Tạo dự báo để bắt đầu.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Mặt hàng</th>
                <th className="px-4 py-3">Kỳ</th>
                <th className="px-4 py-3 text-right">Đơn giá</th>
                <th className="px-4 py-3 text-right">Số lượng/năm</th>
                <th className="px-4 py-3 text-right">Logistics</th>
                <th className="px-4 py-3 text-right">Tổng chi tiêu</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {forecasts.map((forecast) => {
                const item = forecast.item ?? items.find((entry) => entry.id === forecast.itemId);
                return (
                  <tr key={forecast.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      {item ? `${item.code} — ${item.name}` : forecast.itemId}
                    </td>
                    <td className="px-4 py-3">{forecast.period}</td>
                    <td className="px-4 py-3 text-right">
                      {formatMoney(forecast.unitPrice, forecast.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">{formatValue(forecast.annualQuantity)}</td>
                    <td className="px-4 py-3 text-right">
                      {formatMoney(forecast.logisticsCost, forecast.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatMoney(forecast.totalSpend, forecast.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setEditingForecast(forecast);
                          setFormOpen(true);
                        }}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        Chỉnh sửa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <SpendForecastFormModal
          forecast={editingForecast}
          items={items}
          currencies={forecasts.map((entry) => entry.currency)}
          onClose={() => setFormOpen(false)}
          onSaved={loadForecasts}
        />
      )}
    </section>
  );
}
