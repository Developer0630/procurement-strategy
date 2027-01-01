import assert from 'node:assert/strict';
import test from 'node:test';
import { strategyGateApi } from '../src/api/strategy-gate.api.ts';
import {
  filterStrategyRecordsForItem,
  getStrategyRecommendationsForScope,
  isCompleteOptionCriteriaScores,
  LatestRequestSequence,
} from '../src/api/strategy-gate-data.ts';

const itemId = '35b8cb2b-5ffc-49f6-9059-045f10b288f2';
const scores = {
  price: 7,
  quality: 8,
  capacity: 6,
  leadTime: 7,
  logisticsCost: 6,
  risk: 8,
};

async function withApiMocks(fetchMock, callback) {
  const originalFetch = globalThis.fetch;
  const originalStorage = globalThis.localStorage;
  globalThis.fetch = fetchMock;
  globalThis.localStorage = { getItem: () => null };
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = originalStorage;
    }
  }
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('creates options with the backend DTO and selected item ID', async () => {
  const payload = {
    itemId,
    name: 'Dual source',
    sourcingType: 'HYBRID',
    criteriaScores: scores,
    pros: 'Reduces dependency',
    cons: 'More administration',
    riskNotes: 'Qualify second source',
  };
  let request;

  await withApiMocks(async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse({ id: 'option-1', ...payload });
  }, async () => {
    const created = await strategyGateApi.createOption(payload);
    assert.equal(created.itemId, itemId);
  });

  assert.equal(request.url, '/api/v1/strategy/options');
  assert.equal(request.init.method, 'POST');
  assert.deepEqual(JSON.parse(request.init.body), payload);
});

test('reloads the created option through its item-scoped list endpoint', async () => {
  const option = {
    id: 'option-1',
    itemId,
    name: 'Dual source',
    sourcingType: 'HYBRID',
    criteriaScores: scores,
    weights: scores,
    weightedScore: 7,
    isRecommended: false,
  };
  const calls = [];

  await withApiMocks(async (url, init) => {
    calls.push({ url: String(url), method: init.method });
    return init.method === 'POST'
      ? jsonResponse(option)
      : jsonResponse([option]);
  }, async () => {
    await strategyGateApi.createOption({
      itemId,
      name: option.name,
      sourcingType: option.sourcingType,
      criteriaScores: scores,
    });
    const reloaded = await strategyGateApi.getOptions(itemId);
    assert.deepEqual(reloaded, [option]);
  });

  assert.deepEqual(calls, [
    { url: '/api/v1/strategy/options', method: 'POST' },
    { url: `/api/v1/strategy/options?itemId=${itemId}`, method: 'GET' },
  ]);
});

test('loads both collections with an item filter', async () => {
  const requestedUrls = [];
  const period = '2026-Q4';

  await withApiMocks(async (url) => {
    requestedUrls.push(String(url));
    return jsonResponse([]);
  }, async () => {
    await strategyGateApi.getOptions(itemId);
    await strategyGateApi.getRecommendations(itemId, period);
  });

  assert.deepEqual(requestedUrls, [
    `/api/v1/strategy/options?itemId=${itemId}`,
    `/api/v1/strategy/recommendations?itemId=${itemId}&period=${period}`,
  ]);
});

test('generates recommendations for the selected item and period', async () => {
  let request;
  const payload = { itemId, period: '2026-Q4' };

  await withApiMocks(async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse([]);
  }, async () => {
    await strategyGateApi.generateRecommendations(payload);
  });

  assert.equal(request.url, '/api/v1/strategy/recommendations/generate');
  assert.equal(request.init.method, 'POST');
  assert.deepEqual(JSON.parse(request.init.body), payload);
});

test('reloads generated recommendations through the selected item endpoint', async () => {
  const recommendation = {
    id: 'recommendation-1',
    itemId,
    period: '2026-Q4',
    strategyTitle: 'Diversify suppliers',
    strategyType: 'DIVERSIFY_SUPPLIERS',
    rationale: 'Reduce supply concentration.',
    expectedBenefits: 'Improve resilience.',
    keyRisks: 'More administration.',
    status: 'PROPOSED',
  };
  const calls = [];

  await withApiMocks(async (url, init) => {
    calls.push({ url: String(url), method: init.method });
    return jsonResponse([recommendation]);
  }, async () => {
    await strategyGateApi.generateRecommendations({ itemId, period: '2026-Q4' });
    const reloaded = await strategyGateApi.getRecommendations(itemId, '2026-Q4');
    assert.deepEqual(reloaded, [recommendation]);
  });

  assert.deepEqual(calls, [
    { url: '/api/v1/strategy/recommendations/generate', method: 'POST' },
    { url: `/api/v1/strategy/recommendations?itemId=${itemId}&period=2026-Q4`, method: 'GET' },
  ]);
});

test('surfaces allowlisted validation and server errors without exposing backend details', async () => {
  await withApiMocks(async () => jsonResponse({
    statusCode: 400,
    message: [
      'sourcingType must be one of the following values: SINGLE_SOURCE, MULTI_SOURCE, DOMESTIC, INTERNATIONAL, HYBRID',
      'internal database password',
    ],
  }, 400), async () => {
    await assert.rejects(
      strategyGateApi.createOption({
        itemId,
        name: 'Dual source',
        sourcingType: 'HYBRID',
        criteriaScores: scores,
      }),
      (error) => {
        assert.match(error.message, /HTTP 400/);
        assert.match(error.message, /sourcingType must be one of the following values/);
        assert.doesNotMatch(error.message, /password/);
        return true;
      },
    );
  });

  await withApiMocks(async () => jsonResponse({ message: 'internal stack detail' }, 503), async () => {
    await assert.rejects(
      strategyGateApi.getOptions(itemId),
      (error) => {
        assert.match(error.message, /HTTP 503/);
        assert.doesNotMatch(error.message, /stack detail/);
        return true;
      },
    );
  });

  await withApiMocks(async () => jsonResponse({
    message: 'No Kraljic classification found for the selected item and period.',
  }, 404), async () => {
    await assert.rejects(
      strategyGateApi.generateRecommendations({ itemId, period: '2026-Q4' }),
      /No Kraljic classification found for the selected item and period/,
    );
  });
});

test('filters mismatched and legacy-global rows and ignores stale requests', () => {
  assert.deepEqual(
    filterStrategyRecordsForItem([
      { id: 'selected', itemId },
      { id: 'other', itemId: 'another-item' },
      { id: 'global', itemId: null },
    ], itemId),
    [{ id: 'selected', itemId }],
  );

  const requests = new LatestRequestSequence();
  const previousItemRequest = requests.begin();
  const selectedItemRequest = requests.begin();
  assert.equal(requests.isCurrent(previousItemRequest), false);
  assert.equal(requests.isCurrent(selectedItemRequest), true);
  requests.invalidate();
  assert.equal(requests.isCurrent(selectedItemRequest), false);
});

test('clears recommendations across periods and excludes legacy period-null rows', () => {
  const q3Data = {
    itemId,
    period: '2026-Q3',
    records: [
      { id: 'q3', itemId, period: '2026-Q3' },
      { id: 'q4', itemId, period: '2026-Q4' },
      { id: 'legacy', itemId, period: null },
      { id: 'other-item', itemId: 'another-item', period: '2026-Q3' },
    ],
  };

  assert.deepEqual(
    getStrategyRecommendationsForScope(q3Data, itemId, '2026-Q4'),
    [],
  );
  assert.deepEqual(
    getStrategyRecommendationsForScope(
      { ...q3Data, period: '2026-Q4', records: q3Data.records },
      itemId,
      '2026-Q4',
    ),
    [{ id: 'q4', itemId, period: '2026-Q4' }],
  );
});

test('a delayed response from the previous period cannot replace current recommendations', async () => {
  let resolveOldResponse;
  const oldResponse = new Promise((resolve) => {
    resolveOldResponse = resolve;
  });
  const requests = new LatestRequestSequence();
  const oldRequest = requests.begin();
  let data = {
    itemId,
    period: '2026-Q3',
    records: [{ id: 'old', itemId, period: '2026-Q3' }],
  };

  assert.deepEqual(getStrategyRecommendationsForScope(data, itemId, '2026-Q4'), []);
  const currentRequest = requests.begin();
  data = {
    itemId,
    period: '2026-Q4',
    records: [{ id: 'current', itemId, period: '2026-Q4' }],
  };
  resolveOldResponse([{ id: 'late-old', itemId, period: '2026-Q3' }]);
  const staleRecords = await oldResponse;
  if (requests.isCurrent(oldRequest)) {
    data = { itemId, period: '2026-Q3', records: staleRecords };
  }

  assert.equal(requests.isCurrent(currentRequest), true);
  assert.deepEqual(
    getStrategyRecommendationsForScope(data, itemId, '2026-Q4').map((record) => record.id),
    ['current'],
  );
});

test('requires all six integer scores within the DTO range', () => {
  assert.equal(isCompleteOptionCriteriaScores(scores), true);
  assert.equal(isCompleteOptionCriteriaScores({ ...scores, risk: 10.5 }), false);
  assert.equal(isCompleteOptionCriteriaScores({ ...scores, price: 11 }), false);
  assert.equal(isCompleteOptionCriteriaScores({ price: 5 }), false);
});
