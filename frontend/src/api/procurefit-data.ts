import type {
  ProcurementItem,
  SpendForecast,
  SupplyRiskAssessment,
} from './masterData';

export type RiskCategory = 'Low' | 'Medium' | 'High';

export interface KraljicRelativeItem {
  code: string;
  name: string;
  unitPrice: number;
  annualQty: number;
  supplierCount: number;
  leadTimeDays: number;
  supplyRisk: RiskCategory;
  criticality: RiskCategory;
}

export interface ProcureFitItem {
  id: string | null;
  code: string | null;
  name: string | null;
  unit: string | null;
  unitPrice: number | null;
  annualQty: number | null;
  logisticsCost: number | null;
  forecastTotalSpend: number | null;
  currency: string | null;
  supplierCount: number | null;
  leadTimeDays: number | null;
  supplyRisk: RiskCategory | null;
  criticality: RiskCategory | null;
  analysisInput: KraljicRelativeItem | null;
  dataIssues: ProcureFitDataIssue[];
}

export interface ProcureFitDataIssue {
  kind: 'missing' | 'invalid';
  message: string;
}

export interface ProcureFitMasterData {
  items: ProcurementItem[];
  forecasts: SpendForecast[];
  riskAssessments: SupplyRiskAssessment[];
}

export interface ProcureFitDataSource {
  getItems: () => Promise<ProcurementItem[]>;
  getSpendForecasts: () => Promise<SpendForecast[]>;
  getSupplyRiskAssessments: () => Promise<SupplyRiskAssessment[]>;
}

export class ProcureFitDataLoadError extends Error {
  readonly kind: 'api' | 'invalid';

  constructor(
    kind: 'api' | 'invalid',
    message: string,
  ) {
    super(message);
    this.name = 'ProcureFitDataLoadError';
    this.kind = kind;
  }
}

export async function loadProcureFitMasterData(
  source: ProcureFitDataSource,
): Promise<ProcureFitMasterData> {
  const [itemsResult, forecastsResult, risksResult] = await Promise.allSettled([
    source.getItems(),
    source.getSpendForecasts(),
    source.getSupplyRiskAssessments(),
  ]);
  const errors: string[] = [];
  let hasApiError = false;

  if (itemsResult.status === 'rejected') {
    hasApiError = true;
    errors.push(`Hàng hóa: ${describeMasterDataApiError(itemsResult.reason)}`);
  } else if (!Array.isArray(itemsResult.value)) {
    errors.push('Hàng hóa: response API không đúng định dạng danh sách.');
  }
  if (forecastsResult.status === 'rejected') {
    hasApiError = true;
    errors.push(`Spend Forecast: ${describeMasterDataApiError(forecastsResult.reason)}`);
  } else if (!Array.isArray(forecastsResult.value)) {
    errors.push('Spend Forecast: response API không đúng định dạng danh sách.');
  }
  if (risksResult.status === 'rejected') {
    hasApiError = true;
    errors.push(`Supply Risk: ${describeMasterDataApiError(risksResult.reason)}`);
  } else if (!Array.isArray(risksResult.value)) {
    errors.push('Supply Risk: response API không đúng định dạng danh sách.');
  }

  if (errors.length > 0) {
    throw new ProcureFitDataLoadError(
      hasApiError ? 'api' : 'invalid',
      `${hasApiError ? 'Lỗi API' : 'Response không hợp lệ'}: ${errors.join(' | ')}`,
    );
  }

  if (
    itemsResult.status !== 'fulfilled' ||
    forecastsResult.status !== 'fulfilled' ||
    risksResult.status !== 'fulfilled'
  ) {
    throw new Error('Không thể tải đủ dữ liệu Master Data.');
  }

  return {
    items: itemsResult.value,
    forecasts: forecastsResult.value,
    riskAssessments: risksResult.value,
  };
}

export function getForecastPeriods(forecasts: SpendForecast[]): string[] {
  return [...new Set(
    forecasts
      .map((forecast) => typeof forecast.period === 'string' ? forecast.period.trim() : '')
      .filter(Boolean),
  )]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function mapProcureFitItems(
  items: ProcurementItem[],
  forecasts: SpendForecast[],
  riskAssessments: SupplyRiskAssessment[],
  period: string | null,
): ProcureFitItem[] {
  const latestRiskByItem = new Map<string, SupplyRiskAssessment>();
  const sortedAssessments = [...riskAssessments].sort(compareRiskRecency);
  for (const assessment of sortedAssessments) {
    if (!latestRiskByItem.has(assessment.itemId)) {
      latestRiskByItem.set(assessment.itemId, assessment);
    }
  }

  return items.map((item) => {
    const dataIssues: ProcureFitDataIssue[] = [];
    if (!isRecord(item)) {
      return invalidItemResult();
    }

    const id = nonEmptyString(item.id);
    const code = nonEmptyString(item.code);
    const name = nonEmptyString(item.name);
    if (id === null) addIssue(dataIssues, 'invalid', 'Thiếu hoặc không hợp lệ ID hàng hóa.');
    if (code === null) addIssue(dataIssues, 'invalid', 'Thiếu hoặc không hợp lệ mã hàng hóa.');
    if (name === null) addIssue(dataIssues, 'invalid', 'Thiếu hoặc không hợp lệ tên hàng hóa.');

    let unitPrice: number | null = null;
    let annualQty: number | null = null;
    let logisticsCost: number | null = null;
    let forecastTotalSpend: number | null = null;
    let currency: string | null = null;
    let supplierCount: number | null = null;
    let leadTimeDays: number | null = null;
    let supplyRisk: RiskCategory | null = null;
    let criticality: RiskCategory | null = null;
    let analysisInput: KraljicRelativeItem | null = null;

    if (period !== null && id !== null) {
      const matchingForecasts = forecasts.filter(
        (forecast) =>
          forecast.itemId === id &&
          typeof forecast.period === 'string' &&
          forecast.period.trim() === period,
      );
      let forecast: SpendForecast | undefined;
      if (matchingForecasts.length === 0) {
        addIssue(dataIssues, 'missing', `Chưa có Spend Forecast cho kỳ ${period}.`);
      } else if (matchingForecasts.length > 1) {
        addIssue(dataIssues, 'invalid', `Có nhiều Spend Forecast trùng kỳ ${period}; cần xử lý dữ liệu trước.`);
      } else {
        [forecast] = matchingForecasts;
      }

      if (forecast) {
        unitPrice = readNumber(forecast.unitPrice, 'Đơn giá', dataIssues, 0);
        annualQty = readNumber(forecast.annualQuantity, 'Số lượng năm', dataIssues, 0);
        logisticsCost = readNumber(forecast.logisticsCost, 'Chi phí logistics', dataIssues, 0);
        currency = typeof forecast.currency === 'string' && forecast.currency.trim()
          ? forecast.currency.trim().toUpperCase()
          : null;
        if (currency === null) addIssue(dataIssues, 'missing', 'Thiếu mã tiền tệ của Spend Forecast.');

        forecastTotalSpend = readNumber(
          forecast.totalSpend,
          'Tổng chi tiêu forecast',
          dataIssues,
          0,
        );
      }

      const assessment = latestRiskByItem.get(id);
      if (!assessment) {
        addIssue(dataIssues, 'missing', 'Chưa có Supply Risk Assessment.');
      } else {
        supplierCount = readNumber(assessment.supplierCount, 'Số nhà cung cấp', dataIssues, 1, true);
        const score = readNumber(assessment.overallRiskScore, 'Overall risk score', dataIssues, 1, false, 5);
        if (score !== null) supplyRisk = riskCategory(score);
      }

      if (typeof item.isCriticalToProduction !== 'boolean') {
        addIssue(dataIssues, 'invalid', 'Criticality sản xuất không hợp lệ.');
      } else if (item.isCriticalToProduction) {
        criticality = 'High';
      } else {
        const impact = readNumber(item.productionImpactScore, 'Production impact score', dataIssues, 1, true, 5);
        if (impact !== null) {
          criticality = impact <= 2 ? 'Low' : impact === 3 ? 'Medium' : 'High';
        }
      }

      const supplierLeadTime = item.primarySupplier?.avgLeadTimeDays;
      if (item.primarySupplier == null) {
        addIssue(dataIssues, 'missing', 'Thiếu nhà cung cấp chính và lead time.');
      } else {
        leadTimeDays = readNumber(supplierLeadTime, 'Lead time nhà cung cấp', dataIssues, 0, true);
      }

      if (
        dataIssues.length === 0 &&
        id !== null &&
        code !== null &&
        name !== null &&
        unitPrice !== null &&
        annualQty !== null &&
        supplierCount !== null &&
        leadTimeDays !== null &&
        supplyRisk !== null &&
        criticality !== null
      ) {
        analysisInput = {
          code,
          name,
          unitPrice,
          annualQty,
          supplierCount,
          leadTimeDays,
          supplyRisk,
          criticality,
        };
      }
    }

    return {
      id,
      code,
      name,
      unit: typeof item.unit === 'string' && item.unit.trim() ? item.unit : null,
      unitPrice,
      annualQty,
      logisticsCost,
      forecastTotalSpend,
      currency,
      supplierCount,
      leadTimeDays,
      supplyRisk,
      criticality,
      analysisInput,
      dataIssues,
    };
  });
}

export function getCurrentKraljicCategory(
  results: Array<{ code: string; category: string }>,
  code: string | null,
  currentAnalysisKey: string,
  resultsAnalysisKey: string | null,
): string {
  if (code === null || resultsAnalysisKey !== currentAnalysisKey) return '';
  return results.find((result) => result.code === code)?.category ?? '';
}

export function matchesProcureFitItemSearch(
  item: Pick<ProcureFitItem, 'code' | 'name'>,
  search: string,
): boolean {
  const query = search.trim().toLowerCase();
  return !query || [item.code, item.name].some(
    (value) => typeof value === 'string' && value.toLowerCase().includes(query),
  );
}

function invalidItemResult(): ProcureFitItem {
  return {
    id: null,
    code: null,
    name: null,
    unit: null,
    unitPrice: null,
    annualQty: null,
    logisticsCost: null,
    forecastTotalSpend: null,
    currency: null,
    supplierCount: null,
    leadTimeDays: null,
    supplyRisk: null,
    criticality: null,
    analysisInput: null,
    dataIssues: [{ kind: 'invalid', message: 'Bản ghi hàng hóa không đúng định dạng.' }],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function readNumber(
  value: unknown,
  label: string,
  issues: ProcureFitDataIssue[],
  minimum: number,
  integer = false,
  maximum = Number.POSITIVE_INFINITY,
): number | null {
  if (value === null || value === undefined || value === '') {
    addIssue(issues, 'missing', `Thiếu ${label}.`);
    return null;
  }
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string'
      ? Number(value)
      : Number.NaN;
  if (
    !Number.isFinite(parsed) ||
    parsed < minimum ||
    parsed > maximum ||
    (integer && !Number.isInteger(parsed))
  ) {
    addIssue(issues, 'invalid', `${label} không hợp lệ.`);
    return null;
  }
  return parsed;
}

function addIssue(
  issues: ProcureFitDataIssue[],
  kind: ProcureFitDataIssue['kind'],
  message: string,
): void {
  issues.push({ kind, message });
}

function riskCategory(score: number): RiskCategory {
  if (score <= 2) return 'Low';
  if (score < 4) return 'Medium';
  return 'High';
}

function compareRiskRecency(
  a: SupplyRiskAssessment,
  b: SupplyRiskAssessment,
): number {
  return (
    timestamp(b.updatedAt) - timestamp(a.updatedAt) ||
    timestamp(b.createdAt) - timestamp(a.createdAt) ||
    b.id.localeCompare(a.id)
  );
}

function timestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function describeMasterDataApiError(error: unknown): string {
  if (!isRecord(error) || !isRecord(error.response)) {
    return 'Không thể kết nối tới dịch vụ Master Data.';
  }
  const status = error.response.status;
  if (typeof status !== 'number' || !Number.isInteger(status)) {
    return 'Dịch vụ Master Data trả về lỗi không xác định.';
  }
  return formatProcureFitApiError('Master Data', status, error.response.data);
}

const SAFE_VALIDATION_MESSAGES = new Set([
  'period should not be empty',
  'period must be shorter than or equal to 20 characters',
  'items must be an array',
  'each value in nested property items must be either object or array',
  'code must be a string',
  'name must be a string',
  'unitPrice must be a number conforming to the specified constraints',
  'unitPrice must not be less than 0',
  'annualQty must be a number conforming to the specified constraints',
  'annualQty must not be less than 0',
  'supplierCount must be a number conforming to the specified constraints',
  'supplierCount must not be less than 1',
  'leadTimeDays must be a number conforming to the specified constraints',
  'leadTimeDays must not be less than 0',
  'criticality must be one of the following values: High, Medium, Low',
  'supplyRisk must be one of the following values: High, Medium, Low',
  'name should not be empty',
  'name must be a string',
  'sourcingType must be one of the following values: SINGLE_SOURCE, MULTI_SOURCE, DOMESTIC, INTERNATIONAL, HYBRID',
  'itemId must be a UUID',
  'period must be a string',
  'swotAnalysisId must be a UUID',
  'scope must be one of the following values: COMPANY_WIDE, PRODUCT',
  'sourceType must be one of the following values: INTERNAL_DOCUMENT, MARKET_REPORT, WEBSITE, SUPPLIER_REPORT, EXTERNAL_RESEARCH, OTHER',
  'title must be a string',
  'title should not be empty',
  'title must be shorter than or equal to 200 characters',
  'publisher must be a string',
  'publisher must be shorter than or equal to 255 characters',
  'referenceCode must be a string',
  'referenceCode must be shorter than or equal to 120 characters',
  'url must be a URL address',
  'url must be shorter than or equal to 2048 characters',
  'publicationDate must be a valid ISO 8601 date string',
  'publicationDate must use YYYY-MM-DD format',
  'supplierId must be a UUID',
  'sourceId must be a UUID',
  'excerpt must be a string',
  'excerpt should not be empty',
  'locator must be a string',
  'locator must be shorter than or equal to 500 characters',
]);

const SAFE_NOT_FOUND_MESSAGES = new Set([
  'No Kraljic classification found for the selected item and period.',
  'No Spend Forecast found for the selected item and period.',
  'Không tìm thấy mặt hàng được chọn.',
  'Không tìm thấy nhà cung cấp',
  'Không tìm thấy nguồn',
  'Không tìm thấy nhận định SWOT',
]);

const SAFE_API_ERROR_MESSAGES = new Set([
  'itemId and period must be provided together.',
  'TCO requires an annual Spend Forecast period (YYYY). Monthly and quarterly periods are not converted.',
  'Multiple Spend Forecast records exist for the selected item and period.',
  'TCO requires a VND Spend Forecast. The selected forecast currency is not supported.',
  'The selected Spend Forecast must have a valid unitPrice greater than zero.',
  'The selected Spend Forecast must have a valid annualQuantity greater than zero.',
  'period is required for scoped SWOT generation.',
  'itemId is required for PRODUCT SWOT generation.',
  'itemId must not be supplied for COMPANY_WIDE SWOT generation.',
  'itemId is required for PRODUCT SWOT reports.',
  'itemId must not be supplied for COMPANY_WIDE SWOT reports.',
  'url is required for WEBSITE sources.',
  'Không thể liên kết nguồn đã archive với nhận định mới.',
  'Không xác định được người tạo liên kết evidence.',
]);

export function formatProcureFitApiError(
  endpoint: string,
  status: number,
  payload: unknown,
): string {
  const details = status === 400
    ? safeValidationMessages(payload)
    : status === 404
      ? safeNotFoundMessages(payload)
      : [];
  return `API ${endpoint} failed: HTTP ${status}.${details.length > 0 ? ` ${details.join('; ')}` : ''}`;
}

function safeValidationMessages(payload: unknown): string[] {
  if (!isRecord(payload)) return [];
  if (typeof payload.message === 'string') {
    return SAFE_API_ERROR_MESSAGES.has(payload.message) ? [payload.message] : [];
  }
  if (!Array.isArray(payload.message)) return [];
  return payload.message
    .filter((message): message is string =>
      typeof message === 'string' && (
        SAFE_VALIDATION_MESSAGES.has(message) ||
        /^(unitPrice|annualQty|leadTimeGlobalDays|localSharePct|localDeltaPct|leadTimeLocalDays|holdRatePct|safetyStockADays|safetyStockBDays|adminPerSupplier|downtimePerDay|probA|daysA|probB|daysB|swQa|swTrial|swAudit) must (be a number conforming to the specified constraints|not be less than 0|not be greater than (0|1|20|100))$/.test(message) ||
        /^(criteriaScores|weights)\.(price|quality|capacity|leadTime|logisticsCost|risk) must (be a number conforming to the specified constraints|not be less than 0|not be greater than 10)$/.test(message)
      ),
    )
    .slice(0, 8);
}

function safeNotFoundMessages(payload: unknown): string[] {
  if (!isRecord(payload) || typeof payload.message !== 'string') return [];
  return SAFE_NOT_FOUND_MESSAGES.has(payload.message) ? [payload.message] : [];
}
