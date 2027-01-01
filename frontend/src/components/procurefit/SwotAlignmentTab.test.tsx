import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SwotAnalysis } from '../../api/procurefit.api';
import type { ProcureFitItem } from '../../api/procurefit-data';
import { SwotAlignmentTab } from './SwotAlignmentTab';

const { effectControl } = vi.hoisted(() => ({ effectControl: { enabled: true } }));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useEffect: (
      effect: Parameters<typeof actual.useEffect>[0],
      dependencies: Parameters<typeof actual.useEffect>[1],
    ) => actual.useEffect(effectControl.enabled ? effect : () => {}, dependencies),
  };
});

const {
  getSwotReports,
  generateSwot,
  getSources,
  createSource,
  archiveSource,
  getFactorEvidence,
  linkFactorEvidence,
  getSourceEvidence,
  alignmentGap,
  getResearchRuns,
  getResearchRun,
  createResearchRun,
  searchResearchRun,
  addManualResearchSource,
  uploadResearchText,
  suggestResearchQueries,
  synthesizeResearch,
  saveResearchSources,
  reviewResearchSuggestions,
  importResearchSwot,
} = vi.hoisted(() => ({
  getSwotReports: vi.fn(),
  generateSwot: vi.fn(),
  getSources: vi.fn(),
  createSource: vi.fn(),
  archiveSource: vi.fn(),
  getFactorEvidence: vi.fn(),
  linkFactorEvidence: vi.fn(),
  getSourceEvidence: vi.fn(),
  alignmentGap: vi.fn(),
  getResearchRuns: vi.fn(),
  getResearchRun: vi.fn(),
  createResearchRun: vi.fn(),
  searchResearchRun: vi.fn(),
  addManualResearchSource: vi.fn(),
  uploadResearchText: vi.fn(),
  suggestResearchQueries: vi.fn(),
  synthesizeResearch: vi.fn(),
  saveResearchSources: vi.fn(),
  reviewResearchSuggestions: vi.fn(),
  importResearchSwot: vi.fn(),
}));

vi.mock('../../api/procurefit.api', () => ({
  procureFitApi: {
    getSwotReports,
    generateSwot,
    getSources,
    createSource,
    archiveSource,
    getFactorEvidence,
    linkFactorEvidence,
    getSourceEvidence,
    alignmentGap,
    getResearchRuns,
    getResearchRun,
    createResearchRun,
    searchResearchRun,
    addManualResearchSource,
    uploadResearchText,
    suggestResearchQueries,
    synthesizeResearch,
    saveResearchSources,
    reviewResearchSuggestions,
    importResearchSwot,
  },
}));

vi.mock('react-chartjs-2', () => ({
  Radar: () => <div data-testid="swot-radar" />,
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ hasRole: () => true }),
}));

function createItem(id: string, code: string): ProcureFitItem {
  return {
    id,
    code,
    name: `Product ${code}`,
    unit: 'unit',
    unitPrice: 10,
    annualQty: 100,
    logisticsCost: 0,
    forecastTotalSpend: 1000,
    currency: 'VND',
    supplierCount: 1,
    leadTimeDays: 2,
    supplyRisk: 'Low',
    criticality: 'Low',
    analysisInput: null,
    dataIssues: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function createReport(
  title: string,
  period: string,
  scope: 'COMPANY_WIDE' | 'PRODUCT',
  itemId?: string,
): SwotAnalysis {
  return {
    id: title,
    title,
    period,
    scope,
    itemId,
    strengths: [],
    weaknesses: [],
    opportunities: [],
    threats: [],
    createdAt: `${period}-01-01T00:00:00.000Z`,
    updatedAt: `${period}-01-01T00:00:00.000Z`,
  };
}

describe('SwotAlignmentTab', () => {
  beforeEach(() => {
    getSwotReports.mockReset().mockResolvedValue([]);
    generateSwot.mockReset().mockResolvedValue({});
    getSources.mockReset().mockResolvedValue([]);
    createSource.mockReset().mockResolvedValue({});
    archiveSource.mockReset().mockResolvedValue({});
    getFactorEvidence.mockReset().mockResolvedValue([]);
    linkFactorEvidence.mockReset();
    getSourceEvidence.mockReset().mockResolvedValue([]);
    alignmentGap.mockReset().mockResolvedValue({ conflictCount: 0, avgSpread: 0, details: [] });
    getResearchRuns.mockReset().mockResolvedValue([]);
    getResearchRun.mockReset();
    createResearchRun.mockReset();
    searchResearchRun.mockReset();
    addManualResearchSource.mockReset();
    uploadResearchText.mockReset();
    suggestResearchQueries.mockReset();
    synthesizeResearch.mockReset();
    saveResearchSources.mockReset();
    reviewResearchSuggestions.mockReset();
    importResearchSwot.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('uses the selected product ID and forecast period for generation and retrieval', async () => {
    const item = createItem('item-1', 'P-01');
    render(<SwotAlignmentTab selectedCode="P-01" selectedItem={item} period="2027" />);

    fireEvent.change(screen.getByLabelText('Phạm vi'), { target: { value: 'PRODUCT' } });
    await waitFor(() => {
      expect(getSwotReports).toHaveBeenLastCalledWith('PRODUCT', '2027', 'item-1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo phiên bản SWOT' }));
    await waitFor(() => {
      expect(generateSwot).toHaveBeenCalledWith(expect.objectContaining({
        scope: 'PRODUCT',
        period: '2027',
        itemId: 'item-1',
      }));
    });
  });

  it('renders Research after Alignment Gap and before SWOT content', async () => {
    render(<SwotAlignmentTab selectedCode="P-01" selectedItem={createItem('item-1', 'P-01')} period="2027" />);

    const alignment = screen.getByText(/Chấm điểm Alignment Gap/);
    const research = await screen.findByRole('heading', {
      name: 'Trợ lý Nghiên cứu AI & Quản lý Nguồn',
    });
    const swot = screen.getByRole('heading', { name: /SWOT —/ });

    expect(alignment.compareDocumentPosition(research) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(research.compareDocumentPosition(swot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(getResearchRuns).toHaveBeenCalledWith(50);
  });

  it('does not render company-wide reports after switching to product scope', async () => {
    getSwotReports
      .mockResolvedValueOnce([createReport('Company report', '2027', 'COMPANY_WIDE')])
      .mockResolvedValueOnce([]);
    render(<SwotAlignmentTab selectedCode="P-01" selectedItem={createItem('item-1', 'P-01')} period="2027" />);

    expect(await screen.findByText('Company report')).toBeTruthy();
    effectControl.enabled = false;
    try {
      fireEvent.change(screen.getByLabelText('Phạm vi'), { target: { value: 'PRODUCT' } });
      expect(screen.queryByText('Company report')).toBeNull();
    } finally {
      effectControl.enabled = true;
    }
  });

  it('does not render the previous product report after changing item', async () => {
    getSwotReports
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([createReport('Item one report', '2027', 'PRODUCT', 'item-1')])
      .mockResolvedValueOnce([]);
    const view = render(
      <SwotAlignmentTab selectedCode="P-01" selectedItem={createItem('item-1', 'P-01')} period="2027" />,
    );
    fireEvent.change(screen.getByLabelText('Phạm vi'), { target: { value: 'PRODUCT' } });

    expect(await screen.findByText('Item one report')).toBeTruthy();
    effectControl.enabled = false;
    try {
      view.rerender(
        <SwotAlignmentTab selectedCode="P-02" selectedItem={createItem('item-2', 'P-02')} period="2027" />,
      );
      expect(screen.queryByText('Item one report')).toBeNull();
    } finally {
      effectControl.enabled = true;
    }
  });

  it('does not render the previous period report after changing period', async () => {
    getSwotReports
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([createReport('2027 product report', '2027', 'PRODUCT', 'item-1')])
      .mockResolvedValueOnce([]);
    const item = createItem('item-1', 'P-01');
    const view = render(<SwotAlignmentTab selectedCode="P-01" selectedItem={item} period="2027" />);
    fireEvent.change(screen.getByLabelText('Phạm vi'), { target: { value: 'PRODUCT' } });

    expect(await screen.findByText('2027 product report')).toBeTruthy();
    effectControl.enabled = false;
    try {
      view.rerender(<SwotAlignmentTab selectedCode="P-01" selectedItem={item} period="2028" />);
      expect(screen.queryByText('2027 product report')).toBeNull();
    } finally {
      effectControl.enabled = true;
    }
  });

  it('ignores late report responses for a previous item and period', async () => {
    const initial = deferred<SwotAnalysis[]>();
    const previous = deferred<SwotAnalysis[]>();
    const current = deferred<SwotAnalysis[]>();
    getSwotReports
      .mockReturnValueOnce(initial.promise)
      .mockReturnValueOnce(previous.promise)
      .mockReturnValueOnce(current.promise);
    const item1 = createItem('item-1', 'P-01');
    const view = render(
      <SwotAlignmentTab selectedCode="P-01" selectedItem={item1} period="2027" />,
    );

    fireEvent.change(screen.getByLabelText('Phạm vi'), { target: { value: 'PRODUCT' } });
    view.rerender(
      <SwotAlignmentTab
        selectedCode="P-02"
        selectedItem={createItem('item-2', 'P-02')}
        period="2028"
      />,
    );

    await act(async () => {
      current.resolve([createReport('Current product report', '2028', 'PRODUCT', 'item-2')]);
      await current.promise;
    });
    await waitFor(() => expect(screen.getByText('Current product report')).toBeTruthy());

    await act(async () => {
      previous.resolve([createReport('Old product report', '2027', 'PRODUCT', 'item-1')]);
      initial.resolve([]);
      await Promise.all([previous.promise, initial.promise]);
    });

    expect(screen.getByText('Current product report')).toBeTruthy();
    expect(screen.queryByText('Old product report')).toBeNull();
    expect(getSwotReports).toHaveBeenLastCalledWith('PRODUCT', '2028', 'item-2');
  });

  it('does not reload an old scope when generation finishes after scope changes', async () => {
    const generation = deferred<Record<string, never>>();
    generateSwot.mockReturnValue(generation.promise);
    const item1 = createItem('item-1', 'P-01');
    const view = render(
      <SwotAlignmentTab selectedCode="P-01" selectedItem={item1} period="2027" />,
    );

    fireEvent.change(screen.getByLabelText('Phạm vi'), { target: { value: 'PRODUCT' } });
    await waitFor(() => {
      expect(getSwotReports).toHaveBeenLastCalledWith('PRODUCT', '2027', 'item-1');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo phiên bản SWOT' }));

    view.rerender(
      <SwotAlignmentTab
        selectedCode="P-02"
        selectedItem={createItem('item-2', 'P-02')}
        period="2028"
      />,
    );
    await waitFor(() => {
      expect(getSwotReports).toHaveBeenLastCalledWith('PRODUCT', '2028', 'item-2');
    });
    const callsBeforeGenerationCompletes = getSwotReports.mock.calls.length;

    await act(async () => {
      generation.resolve({});
      await generation.promise;
    });

    expect(getSwotReports).toHaveBeenCalledTimes(callsBeforeGenerationCompletes);
    expect(getSwotReports).toHaveBeenLastCalledWith('PRODUCT', '2028', 'item-2');
  });

  it('links a source excerpt to a factor and displays only the linked status', async () => {
    getSources.mockResolvedValue([{
      id: 'source-1',
      sourceType: 'MARKET_REPORT',
      title: 'Market outlook',
      createdAt: '2027-01-01T00:00:00.000Z',
    }]);
    getSwotReports.mockResolvedValue([{
      id: 'report-1',
      title: 'Company SWOT',
      period: '2027',
      scope: 'COMPANY_WIDE',
      strengths: [],
      weaknesses: [],
      opportunities: [],
      threats: [],
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
      factors: [{
        id: 'factor-1',
        quadrant: 'STRENGTHS',
        content: 'Strong market access',
        sortOrder: 0,
        origin: 'RULE_GENERATED',
        evidence: [],
      }],
    }]);
    linkFactorEvidence.mockResolvedValue({
      id: 'evidence-1',
      factorId: 'factor-1',
      sourceId: 'source-1',
      excerpt: 'Demand expanded in the region.',
      createdAt: '2027-01-01T00:00:00.000Z',
    });
    render(<SwotAlignmentTab selectedCode="P-01" period="2027" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Quản lý evidence' }));
    fireEvent.change(screen.getByLabelText('Chọn nguồn evidence'), {
      target: { value: 'source-1' },
    });
    fireEvent.change(screen.getByLabelText('Trích đoạn evidence'), {
      target: { value: 'Demand expanded in the region.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Liên kết' }));

    await waitFor(() => {
      expect(linkFactorEvidence).toHaveBeenCalledWith('factor-1', {
        sourceId: 'source-1',
        excerpt: 'Demand expanded in the region.',
      });
      expect(screen.getByText('LINKED (1)')).toBeTruthy();
    });
    expect(screen.getByText(/LINKED chỉ biểu thị có liên kết nguồn, không phải xác minh nội dung/i)).toBeTruthy();
  });
});
