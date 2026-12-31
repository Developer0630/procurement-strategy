import { useEffect, useState } from 'react';
import {
  masterDataApi,
  type ProcurementItem,
  type SupplyRiskAssessment,
} from '../api/masterData';
import { SupplyRiskFormModal } from './SupplyRiskFormModal';
import { supplyRiskApiErrorMessage } from './supplyRiskForm';

interface SupplyRiskManagerProps {
  items: ProcurementItem[];
}

function formatNumber(value: number | string): string {
  if (typeof value === 'string' && value.trim() === '') return '—';
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? numericValue.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
    : String(value);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('vi-VN');
}

function errorText(error: unknown): string {
  return supplyRiskApiErrorMessage(error);
}

export function SupplyRiskManager({ items }: SupplyRiskManagerProps) {
  const [assessments, setAssessments] = useState<SupplyRiskAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<SupplyRiskAssessment | null>(null);

  const loadAssessments = async () => {
    setLoading(true);
    try {
      setAssessments(await masterDataApi.getSupplyRiskAssessments());
      setLoadError(null);
    } catch (error) {
      setLoadError(errorText(error));
      console.error('Supply risk assessment loading failed:', errorText(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAssessments();
  }, []);

  const currentAssessmentIds = new Set<string>();
  const currentItems = new Set<string>();
  for (const assessment of assessments) {
    if (!currentItems.has(assessment.itemId)) {
      currentItems.add(assessment.itemId);
      currentAssessmentIds.add(assessment.id);
    }
  }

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
            setEditingAssessment(null);
            setFormOpen(true);
          }}
          disabled={items.length === 0}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Thêm đánh giá
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Đang tải đánh giá...</div>
        ) : loadError ? (
          <div className="p-8 text-center text-sm text-rose-600">
            Không thể hiển thị danh sách đánh giá khi API tải dữ liệu thất bại.
          </div>
        ) : assessments.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Chưa có dữ liệu đánh giá rủi ro cung ứng. Tạo đánh giá để bắt đầu.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Mặt hàng</th>
                <th className="px-4 py-3">Đánh giá lúc</th>
                <th className="px-4 py-3 text-right">Số NCC</th>
                <th className="px-4 py-3 text-right">Phụ thuộc</th>
                <th className="px-4 py-3 text-right">Biến động</th>
                <th className="px-4 py-3 text-right">Rủi ro lead time</th>
                <th className="px-4 py-3 text-right">Overall score</th>
                <th className="px-4 py-3">Ghi chú</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {assessments.map((assessment) => {
                const item = assessment.item ?? items.find((entry) => entry.id === assessment.itemId);
                return (
                  <tr key={assessment.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div>{item ? `${item.code} — ${item.name}` : assessment.itemId}</div>
                      {currentAssessmentIds.has(assessment.id) && (
                        <span className="mt-1 inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                          Hiện hành
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {formatDate(assessment.assessedAt ?? assessment.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">{formatNumber(assessment.supplierCount)}</td>
                    <td className="px-4 py-3 text-right">{formatNumber(assessment.dependencyRate)}%</td>
                    <td className="px-4 py-3 text-right">
                      {formatNumber(assessment.marketVolatilityScore)}/5
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatNumber(assessment.leadTimeRiskScore)}/5
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatNumber(assessment.overallRiskScore)}/5
                    </td>
                    <td className="max-w-64 whitespace-pre-wrap px-4 py-3">{assessment.notes || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setEditingAssessment(assessment);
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
        <SupplyRiskFormModal
          assessment={editingAssessment}
          items={items}
          onClose={() => setFormOpen(false)}
          onSaved={loadAssessments}
        />
      )}
    </section>
  );
}
