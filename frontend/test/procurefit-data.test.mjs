import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatProcureFitApiError,
  getCurrentKraljicCategory,
  getForecastPeriods,
  loadProcureFitMasterData,
  matchesProcureFitItemSearch,
  mapProcureFitItems,
  ProcureFitDataLoadError,
} from '../src/api/procurefit-data.ts';

const period = '2026-Q4';

function createItem(overrides = {}) {
  return {
    id: 'item-1',
    code: 'ITEM-1',
    name: 'Test item',
    categoryId: 'category-1',
    unit: 'kg',
    isCriticalToProduction: false,
    productionImpactScore: 3,
    status: 'ACTIVE',
    primarySupplier: { avgLeadTimeDays: 12 },
    ...overrides,
  };
}

function createForecast(overrides = {}) {
  return {
    id: 'forecast-1',
    itemId: 'item-1',
    period,
    unitPrice: '100.00',
    annualQuantity: '10.00',
    logisticsCost: '25.00',
    totalSpend: '1025.00',
    forecastQuantity: '10.00',
    currency: 'VND',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function createRisk(overrides = {}) {
  return {
    id: 'risk-1',
    itemId: 'item-1',
    supplierCount: 2,
    dependencyRate: '75.00',
    marketVolatilityScore: 4,
    leadTimeRiskScore: 3,
    overallRiskScore: '3.20',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function mapOne({
  item = createItem(),
  forecasts = [createForecast()],
  risks = [createRisk()],
  selectedPeriod = period,
} = {}) {
  return mapProcureFitItems([item], forecasts, risks, selectedPeriod)[0];
}

test('maps real forecast, logistics, supplier, risk, and criticality fields', () => {
  const result = mapOne();

  assert.equal(result.unitPrice, 100);
  assert.equal(result.annualQty, 10);
  assert.equal(result.logisticsCost, 25);
  assert.equal(result.forecastTotalSpend, 1025);
  assert.equal(result.supplierCount, 2);
  assert.equal(result.leadTimeDays, 12);
  assert.equal(result.supplyRisk, 'Medium');
  assert.equal(result.criticality, 'Medium');
  assert.deepEqual(result.analysisInput, {
    code: 'ITEM-1',
    name: 'Test item',
    unitPrice: 100,
    annualQty: 10,
    supplierCount: 2,
    leadTimeDays: 12,
    supplyRisk: 'Medium',
    criticality: 'Medium',
  });
});

test('uses the backend totalSpend precision rather than recomputing it', () => {
  const result = mapOne({
    forecasts: [createForecast({
      unitPrice: '0.10',
      annualQuantity: '0.10',
      logisticsCost: '0.29',
      totalSpend: '0.30',
    })],
  });

  assert.equal(result.forecastTotalSpend, 0.3);
});

test('marks missing forecast and risk as missing and blocks analysis input', () => {
  const missingForecast = mapOne({ forecasts: [] });
  const missingRisk = mapOne({ risks: [] });

  assert.equal(missingForecast.analysisInput, null);
  assert.ok(missingForecast.dataIssues.some(
    (issue) => issue.kind === 'missing' && issue.message.includes('Spend Forecast'),
  ));
  assert.equal(missingRisk.analysisInput, null);
  assert.ok(missingRisk.dataIssues.some(
    (issue) => issue.kind === 'missing' && issue.message.includes('Supply Risk'),
  ));
});

test('marks missing primary supplier lead time without supplying a fallback', () => {
  const result = mapOne({ item: createItem({ primarySupplier: null }) });

  assert.equal(result.leadTimeDays, null);
  assert.equal(result.analysisInput, null);
  assert.ok(result.dataIssues.some(
    (issue) => issue.kind === 'missing' && issue.message.includes('lead time'),
  ));
});

test('selects only the requested forecast period', () => {
  const result = mapOne({
    forecasts: [
      createForecast({ id: 'q3', period: '2026-Q3', unitPrice: 5, annualQuantity: 8, logisticsCost: 1 }),
      createForecast({ id: 'q4', period: '2026-Q4', unitPrice: 100, annualQuantity: 10, logisticsCost: 25 }),
    ],
  });

  assert.equal(result.unitPrice, 100);
  assert.equal(result.forecastTotalSpend, 1025);
  assert.deepEqual(getForecastPeriods([
    createForecast({ period: '2026-Q3' }),
    createForecast({ period: '2026-Q4' }),
    createForecast({ period: '2026-Q3', id: 'q3-copy' }),
  ]), ['2026-Q3', '2026-Q4']);
});

test('rejects duplicate forecasts for an item and selected period as invalid data', () => {
  const result = mapOne({
    forecasts: [
      createForecast({ id: 'a' }),
      createForecast({ id: 'b' }),
    ],
  });

  assert.equal(result.analysisInput, null);
  assert.ok(result.dataIssues.some((issue) => issue.kind === 'invalid'));
});

test('uses the most recently updated assessment and applies approved category bands', () => {
  const result = mapOne({
    item: createItem({ isCriticalToProduction: true, productionImpactScore: null }),
    risks: [
      createRisk({ id: 'created-newer', createdAt: '2026-03-01T00:00:00.000Z', updatedAt: '2026-03-02T00:00:00.000Z', overallRiskScore: 2 }),
      createRisk({ id: 'updated-newer', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-03-03T00:00:00.000Z', overallRiskScore: 4.25 }),
    ],
  });

  assert.equal(result.supplyRisk, 'High');
  assert.equal(result.criticality, 'High');
  assert.equal(result.analysisInput?.supplyRisk, 'High');
});

test('flags invalid numeric input rather than normalizing it', () => {
  const result = mapOne({
    forecasts: [createForecast({ unitPrice: 'not-a-number' })],
  });

  assert.equal(result.unitPrice, null);
  assert.equal(result.analysisInput, null);
  assert.ok(result.dataIssues.some(
    (issue) => issue.kind === 'invalid' && issue.message.includes('Đơn giá'),
  ));
});

test('keeps malformed item rows visible without crashing search or substituting identity values', () => {
  const incompleteIdentity = mapOne({
    item: createItem({ code: null, name: '' }),
  });
  const malformedRecord = mapProcureFitItems([null], [], [], period)[0];

  assert.equal(incompleteIdentity.code, null);
  assert.equal(incompleteIdentity.name, null);
  assert.equal(incompleteIdentity.analysisInput, null);
  assert.ok(incompleteIdentity.dataIssues.some((issue) => issue.message.includes('mã hàng hóa')));
  assert.ok(incompleteIdentity.dataIssues.some((issue) => issue.message.includes('tên hàng hóa')));
  assert.equal(matchesProcureFitItemSearch(incompleteIdentity, 'missing'), false);
  assert.equal(malformedRecord.code, null);
  assert.equal(malformedRecord.name, null);
  assert.ok(malformedRecord.dataIssues.some((issue) => issue.kind === 'invalid'));
});

test('does not export a Kraljic category from an old analysis key', () => {
  const result = [{ code: 'ITEM-1', category: 'Strategic' }];

  assert.equal(getCurrentKraljicCategory(result, 'ITEM-1', 'period-Q3', 'period-Q4'), '');
  assert.equal(getCurrentKraljicCategory(result, 'ITEM-1', 'period-Q4', 'period-Q4'), 'Strategic');
  assert.equal(getCurrentKraljicCategory(result, null, 'period-Q4', 'period-Q4'), '');
});

test('shows only allowlisted HTTP 400 validation details', () => {
  const message = formatProcureFitApiError('/kraljic/relative', 400, {
    message: [
      'unitPrice must not be less than 0',
      'database password is hidden',
    ],
  });

  assert.match(message, /unitPrice must not be less than 0/);
  assert.doesNotMatch(message, /password|hidden/);
  assert.equal(
    formatProcureFitApiError('/kraljic/relative', 400, { message: 'database failure' }),
    'API /kraljic/relative failed: HTTP 400.',
  );
});

test('formats Master Data HTTP 400 validation errors without exposing other backend text', async () => {
  await assert.rejects(
    loadProcureFitMasterData({
      getItems: async () => {
        throw {
          response: {
            status: 400,
            data: {
              message: [
                'unitPrice must not be less than 0',
                'database password is hidden',
              ],
            },
          },
        };
      },
      getSpendForecasts: async () => [],
      getSupplyRiskAssessments: async () => [],
    }),
    (error) => error instanceof ProcureFitDataLoadError &&
      error.message.includes('HTTP 400') &&
      error.message.includes('unitPrice must not be less than 0') &&
      !error.message.includes('password'),
  );
});

test('propagates API errors and leaves empty API results empty', async () => {
  await assert.rejects(
    loadProcureFitMasterData({
      getItems: async () => { throw new Error('connection refused'); },
      getSpendForecasts: async () => [],
      getSupplyRiskAssessments: async () => [],
    }),
    (error) => error instanceof ProcureFitDataLoadError &&
      error.kind === 'api' &&
      error.message.includes('Không thể kết nối tới dịch vụ Master Data.') &&
      !error.message.includes('connection refused'),
  );

  const empty = await loadProcureFitMasterData({
    getItems: async () => [],
    getSpendForecasts: async () => [],
    getSupplyRiskAssessments: async () => [],
  });
  assert.deepEqual(empty, { items: [], forecasts: [], riskAssessments: [] });
});

test('reports malformed API response shape as invalid data', async () => {
  await assert.rejects(
    loadProcureFitMasterData({
      getItems: async () => ({}),
      getSpendForecasts: async () => [],
      getSupplyRiskAssessments: async () => [],
    }),
    (error) => error instanceof ProcureFitDataLoadError &&
      error.kind === 'invalid' &&
      error.message.includes('response API không đúng định dạng'),
  );
});
