import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SUPPLY_RISK_COLLECTION_PATH,
  supplyRiskAssessmentPath,
} from '../src/api/supplyRiskContract.ts';
import {
  initialSupplyRiskFormValues,
  saveAndRefreshSupplyRiskAssessment,
  saveSupplyRiskAssessment,
  supplyRiskApiErrorMessage,
} from '../src/components/supplyRiskForm.ts';

const assessment = {
  id: 'risk/123',
  itemId: 'item-1',
  supplierCount: 3,
  dependencyRate: '72.50',
  marketVolatilityScore: 4,
  leadTimeRiskScore: 2,
  overallRiskScore: '3.34',
  notes: 'Review quarterly',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

test('edit form is populated from the assessment already loaded in the list', () => {
  assert.deepEqual(initialSupplyRiskFormValues(assessment), {
    itemId: 'item-1',
    supplierCount: '3',
    dependencyRate: '72.50',
    marketVolatilityScore: '4',
    leadTimeRiskScore: '2',
    notes: 'Review quarterly',
  });
});

test('editing patches the selected assessment and refreshes the list without fetching by ID', async () => {
  const calls = [];
  const api = {
    createSupplyRiskAssessment: async (payload) => {
      calls.push({ method: 'POST', payload });
      return assessment;
    },
    updateSupplyRiskAssessment: async (id, payload) => {
      calls.push({ method: 'PATCH', id, payload });
      return assessment;
    },
  };

  await saveAndRefreshSupplyRiskAssessment(api, assessment, {
    itemId: 'item-1',
    supplierCount: 5,
    dependencyRate: 60,
    marketVolatilityScore: 3,
    leadTimeRiskScore: 4,
    notes: '  Updated  ',
  }, async () => {
    calls.push({ method: 'REFRESH' });
  });

  assert.deepEqual(calls, [
    {
      method: 'PATCH',
      id: 'risk/123',
      payload: {
        itemId: 'item-1',
        supplierCount: 5,
        dependencyRate: 60,
        marketVolatilityScore: 3,
        leadTimeRiskScore: 4,
        notes: 'Updated',
      },
    },
    { method: 'REFRESH' },
  ]);
});

test('creating still posts and omits blank optional notes', async () => {
  const calls = [];
  const api = {
    createSupplyRiskAssessment: async (payload) => {
      calls.push({ method: 'POST', payload });
      return assessment;
    },
    updateSupplyRiskAssessment: async (id, payload) => {
      calls.push({ method: 'PATCH', id, payload });
      return assessment;
    },
  };

  await saveSupplyRiskAssessment(api, null, {
    itemId: 'item-1',
    supplierCount: 1,
    dependencyRate: 100,
    marketVolatilityScore: 3,
    leadTimeRiskScore: 3,
    notes: '   ',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.equal(Object.hasOwn(calls[0].payload, 'notes'), true);
  assert.equal(calls[0].payload.notes, undefined);
});

test('uses only collection GET and item PATCH paths', () => {
  assert.equal(SUPPLY_RISK_COLLECTION_PATH, '/master-data/supply-risks');
  assert.equal(supplyRiskAssessmentPath('risk/123'), '/master-data/supply-risks/risk%2F123');
});

test('maps 400 validation and 404 errors without exposing raw backend messages', () => {
  assert.equal(
    supplyRiskApiErrorMessage({
      response: {
        status: 400,
        data: { message: ['supplierCount must not be less than 1', 'database password hidden'] },
      },
    }),
    'Dữ liệu chưa hợp lệ: Số nhà cung cấp phải từ 1 trở lên.',
  );
  assert.equal(
    supplyRiskApiErrorMessage({
      response: { status: 404, data: { message: 'private database detail' } },
    }),
    'Không tìm thấy đánh giá hoặc mặt hàng liên quan. Hãy tải lại danh sách rồi thử lại.',
  );
});
