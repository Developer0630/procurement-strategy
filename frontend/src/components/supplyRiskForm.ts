import type {
  CreateSupplyRiskInput,
  SupplyRiskAssessment,
  UpdateSupplyRiskInput,
} from '../api/masterData';

export interface SupplyRiskFormValues {
  itemId: string;
  supplierCount: string;
  dependencyRate: string;
  marketVolatilityScore: string;
  leadTimeRiskScore: string;
  notes: string;
}

export function initialSupplyRiskFormValues(
  assessment: SupplyRiskAssessment | null,
): SupplyRiskFormValues {
  return {
    itemId: assessment?.itemId ?? '',
    supplierCount: assessment ? String(assessment.supplierCount) : '',
    dependencyRate: assessment ? String(assessment.dependencyRate) : '',
    marketVolatilityScore: assessment ? String(assessment.marketVolatilityScore) : '',
    leadTimeRiskScore: assessment ? String(assessment.leadTimeRiskScore) : '',
    notes: assessment?.notes ?? '',
  };
}

export interface SupplyRiskSaveApi {
  createSupplyRiskAssessment: (payload: CreateSupplyRiskInput) => Promise<SupplyRiskAssessment>;
  updateSupplyRiskAssessment: (
    id: string,
    payload: UpdateSupplyRiskInput,
  ) => Promise<SupplyRiskAssessment>;
}

export async function saveSupplyRiskAssessment(
  api: SupplyRiskSaveApi,
  assessment: SupplyRiskAssessment | null,
  values: Omit<CreateSupplyRiskInput, 'notes'> & { notes: string },
): Promise<SupplyRiskAssessment> {
  if (assessment) {
    return api.updateSupplyRiskAssessment(assessment.id, {
      ...values,
      notes: values.notes.trim() || null,
    });
  }
  return api.createSupplyRiskAssessment({
    ...values,
    notes: values.notes.trim() || undefined,
  });
}

export async function saveAndRefreshSupplyRiskAssessment(
  api: SupplyRiskSaveApi,
  assessment: SupplyRiskAssessment | null,
  values: Omit<CreateSupplyRiskInput, 'notes'> & { notes: string },
  onSaved: () => Promise<void>,
): Promise<void> {
  await saveSupplyRiskAssessment(api, assessment, values);
  await onSaved();
}

const SAFE_VALIDATION_MESSAGES = new Map<string, string>([
  ['itemId must be a UUID', 'Mặt hàng không hợp lệ.'],
  ['supplierCount must be an integer number', 'Số nhà cung cấp phải là số nguyên.'],
  ['supplierCount must not be less than 1', 'Số nhà cung cấp phải từ 1 trở lên.'],
  ['supplierCount must not be greater than 2147483647', 'Số nhà cung cấp vượt giới hạn cho phép.'],
  [
    'dependencyRate must be a number conforming to the specified constraints',
    'Tỷ lệ phụ thuộc phải là số hợp lệ, tối đa 2 chữ số thập phân.',
  ],
  ['dependencyRate must not be less than 0', 'Tỷ lệ phụ thuộc không được nhỏ hơn 0%.'],
  ['dependencyRate must not be greater than 100', 'Tỷ lệ phụ thuộc không được lớn hơn 100%.'],
  ['marketVolatilityScore must be an integer number', 'Điểm biến động thị trường phải là số nguyên.'],
  ['marketVolatilityScore must not be less than 1', 'Điểm biến động thị trường phải từ 1 đến 5.'],
  ['marketVolatilityScore must not be greater than 5', 'Điểm biến động thị trường phải từ 1 đến 5.'],
  ['leadTimeRiskScore must be an integer number', 'Điểm rủi ro lead time phải là số nguyên.'],
  ['leadTimeRiskScore must not be less than 1', 'Điểm rủi ro lead time phải từ 1 đến 5.'],
  ['leadTimeRiskScore must not be greater than 5', 'Điểm rủi ro lead time phải từ 1 đến 5.'],
  ['notes must be a string', 'Ghi chú không đúng định dạng.'],
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function supplyRiskApiErrorMessage(error: unknown): string {
  if (!isRecord(error) || !isRecord(error.response)) {
    return 'Không thể kết nối tới dịch vụ Master Data. Vui lòng thử lại.';
  }

  const { status, data } = error.response;
  if (status === 404) {
    return 'Không tìm thấy đánh giá hoặc mặt hàng liên quan. Hãy tải lại danh sách rồi thử lại.';
  }
  if (status === 400) {
    const messages = isRecord(data) && Array.isArray(data.message)
      ? data.message
          .filter((message): message is string => typeof message === 'string')
          .map((message) => SAFE_VALIDATION_MESSAGES.get(message))
          .filter((message): message is string => message !== undefined)
      : [];
    return messages.length > 0
      ? `Dữ liệu chưa hợp lệ: ${[...new Set(messages)].join(' ')}`
      : 'Dữ liệu chưa hợp lệ. Kiểm tra các trường và thử lại.';
  }
  return typeof status === 'number'
    ? `Không thể lưu đánh giá rủi ro (HTTP ${status}). Vui lòng thử lại.`
    : 'Không thể lưu đánh giá rủi ro. Vui lòng thử lại.';
}
