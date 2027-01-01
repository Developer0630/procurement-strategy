import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TcoSimulationAvailableResponse } from '../../api/procurefit.api';
import type { ProcureFitItem } from '../../api/procurefit-data';
import { TcoSimulatorTab } from './TcoSimulatorTab';

const { simulateTco } = vi.hoisted(() => ({ simulateTco: vi.fn() }));

vi.mock('../../api/procurefit.api', () => ({
  procureFitApi: { simulateTco },
}));

vi.mock('react-chartjs-2', () => ({
  Bar: () => <div data-testid="tco-chart" />,
}));

const itemId = '4e4dcb2e-3bba-4c50-9b11-4a7b870f4c9b';

function createItem(overrides: Partial<ProcureFitItem> = {}): ProcureFitItem {
  return {
    id: itemId,
    code: 'ITEM-01',
    name: 'Test item',
    unit: 'unit',
    unitPrice: 100,
    annualQty: 365,
    logisticsCost: 0,
    forecastTotalSpend: 36500,
    currency: 'VND',
    supplierCount: 1,
    leadTimeDays: 10,
    supplyRisk: 'Low',
    criticality: 'Low',
    analysisInput: null,
    dataIssues: [],
    ...overrides,
  };
}

function createResult(
  period: string,
  amount: number,
  resultItemId = itemId,
): TcoSimulationAvailableResponse {
  return {
    status: 'available',
    itemId: resultItemId,
    period,
    unitPrice: 100,
    annualQty: 365,
    currency: 'VND',
    scenarioA: {
      purchaseA: amount,
      holdingA: 0,
      adminA: 0,
      riskA: 0,
      tcoA: amount,
    },
    scenarioB: {
      purchaseB: amount + 1,
      holdingB: 0,
      adminB: 0,
      riskB: 0,
      tcoB: amount + 1,
    },
    switchingCost: 0,
    netDelta: 1,
    premiumPct: 1,
    paybackMonths: null,
    beLocalPremiumPct: null,
    beDowntimeDay: null,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('TcoSimulatorTab', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    simulateTco.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('sends the selected item and forecast period with Master Data values', async () => {
    simulateTco.mockResolvedValue(createResult('2027', 1000));
    render(<TcoSimulatorTab item={createItem()} period="2027" />);

    expect(screen.getByText(/chưa xác minh là Global/i)).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });

    expect(simulateTco).toHaveBeenCalledWith(expect.objectContaining({
      itemId,
      period: '2027',
      unitPrice: 100,
      annualQty: 365,
      leadTimeGlobalDays: 10,
    }));
  });

  it('blocks non-VND forecasts and missing or non-positive forecast values', () => {
    const { rerender } = render(
      <TcoSimulatorTab item={createItem({ currency: 'USD' })} period="2027" />,
    );

    expect(screen.getByRole('alert').textContent).toContain('currency USD');
    expect(simulateTco).not.toHaveBeenCalled();

    rerender(
      <TcoSimulatorTab
        item={createItem({ unitPrice: 0, annualQty: null })}
        period="2027"
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('Unit price');
    expect(screen.getByRole('alert').textContent).toContain('Annual quantity');
    expect(simulateTco).not.toHaveBeenCalled();
  });

  it('blocks monthly and quarterly forecast periods without converting quantity', () => {
    const { rerender } = render(
      <TcoSimulatorTab item={createItem()} period="2027-Q1" />,
    );

    expect(screen.getByRole('alert').textContent).toContain('không tự quy đổi tháng/quý');
    expect(simulateTco).not.toHaveBeenCalled();

    rerender(<TcoSimulatorTab item={createItem()} period="2027-01" />);
    expect(screen.getByRole('alert').textContent).toContain('không tự quy đổi tháng/quý');
    expect(simulateTco).not.toHaveBeenCalled();
  });

  it('clears stale results and ignores a delayed response for the previous period', async () => {
    const oldRequest = deferred<TcoSimulationAvailableResponse>();
    const currentRequest = deferred<TcoSimulationAvailableResponse>();
    simulateTco
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(currentRequest.promise);
    const view = render(<TcoSimulatorTab item={createItem()} period="2027" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });
    expect(simulateTco).toHaveBeenCalledTimes(1);

    const otherItemId = '51f2954f-7fb1-4f78-9dbc-0c7659bbdc5f';
    view.rerender(
      <TcoSimulatorTab
        item={createItem({ id: otherItemId, code: 'ITEM-02', name: 'Other item' })}
        period="2028"
      />,
    );
    expect(screen.queryByTestId('tco-scenario-a')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });
    expect(simulateTco).toHaveBeenCalledTimes(2);

    await act(async () => {
      currentRequest.resolve(createResult('2028', 2000, otherItemId));
      await currentRequest.promise;
    });
    expect(screen.getByTestId('tco-scenario-a').textContent).toContain('2.000');

    await act(async () => {
      oldRequest.resolve(createResult('2027', 1000));
      await oldRequest.promise;
    });
    expect(screen.getByTestId('tco-scenario-a').textContent).toContain('2.000');
    expect(screen.getByTestId('tco-scenario-a').textContent).not.toContain('1.000');
  });

  it('rejects results calculated from a different Master Data forecast snapshot', async () => {
    simulateTco.mockResolvedValue({
      ...createResult('2027', 1000),
      annualQty: 400,
    });
    render(<TcoSimulatorTab item={createItem()} period="2027" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });

    expect(screen.queryByTestId('tco-scenario-a')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain(
      'Spend Forecast đã thay đổi trong lúc tính TCO',
    );
  });

  it.each([
    ['validation', 'API /tco/simulate failed: HTTP 400. invalid forecast'],
    ['server', 'API /tco/simulate failed: HTTP 500. Internal Server Error'],
  ])('shows API %s errors instead of leaving the result blank', async (_kind, message) => {
    simulateTco.mockRejectedValue(new Error(message));
    render(<TcoSimulatorTab item={createItem()} period="2027" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });

    expect(screen.getAllByRole('alert').some((alert) =>
      alert.textContent?.includes(message),
    )).toBe(true);
  });

  it('marks changed assumptions and recalculates using the edited value', async () => {
    simulateTco.mockResolvedValue(createResult('2027', 1000));
    render(<TcoSimulatorTab item={createItem()} period="2027" />);

    fireEvent.change(screen.getByRole('spinbutton', { name: /Chênh giá Local/ }), {
      target: { value: '8' },
    });
    expect(screen.getByText('Đã chỉnh sửa')).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });
    expect(simulateTco).toHaveBeenLastCalledWith(
      expect.objectContaining({ localDeltaPct: 8 }),
    );
  });

  it('requires a validated Global lead-time assumption when the primary supplier value is missing', async () => {
    simulateTco.mockResolvedValue(createResult('2027', 1000));
    render(
      <TcoSimulatorTab item={createItem({ leadTimeDays: null })} period="2027" />,
    );

    expect(screen.getByRole('alert').textContent).toContain('LT Global assumption');
    expect(simulateTco).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('spinbutton', { name: /LT Global/ }), {
      target: { value: '12' },
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });
    expect(simulateTco).toHaveBeenCalledWith(
      expect.objectContaining({ leadTimeGlobalDays: 12 }),
    );
  });

  it('does not carry a lead-time assumption from the previous item', async () => {
    simulateTco.mockResolvedValue(createResult('2027', 1000));
    const view = render(<TcoSimulatorTab item={createItem()} period="2027" />);
    fireEvent.change(screen.getByRole('spinbutton', { name: /LT Global/ }), {
      target: { value: '18' },
    });

    const otherItemId = '51f2954f-7fb1-4f78-9dbc-0c7659bbdc5f';
    view.rerender(
      <TcoSimulatorTab
        item={createItem({
          id: otherItemId,
          code: 'ITEM-02',
          name: 'Other item',
          leadTimeDays: 25,
        })}
        period="2027"
      />,
    );

    const globalLeadTimeInput = screen.getByRole(
      'spinbutton',
      { name: /LT Global/ },
    ) as HTMLInputElement;
    expect(globalLeadTimeInput.value).toBe('25');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });
    expect(simulateTco).toHaveBeenLastCalledWith(
      expect.objectContaining({
        itemId: otherItemId,
        leadTimeGlobalDays: 25,
      }),
    );
  });

  it('shows payback and break-even equations with the current inputs', async () => {
    simulateTco.mockResolvedValue({
      ...createResult('2027', 1000),
      switchingCost: 125_000_000,
    });
    render(<TcoSimulatorTab item={createItem()} period="2027" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });

    expect(screen.getByText(/switchingCost \/ abs\(netDelta\) × 12/)).toBeTruthy();
    expect(screen.getByText(/switchingCost \/ abs\(netDelta\) × 12 = .*125\.000\.000/)).toBeTruthy();
    expect(screen.getByText(/holdingA−holdingB.*Q×α.*pGlobal.*Q=365.*α=0,3.*pGlobal=100/)).toBeTruthy();
    expect(screen.getByText(/purchaseB−purchaseA.*probA×daysA.*probB×daysB/)).toBeTruthy();
    expect(screen.getByText(/Ngày gián đoạn kỳ vọng theo giả định: A 2,5, B 0,32/)).toBeTruthy();
  });
});
