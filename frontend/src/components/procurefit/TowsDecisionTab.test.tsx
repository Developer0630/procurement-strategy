import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { towsStrategyApi } from '../../api/tows-strategy.api';
import { RoleCode } from '../../types/auth';
import { TowsDecisionTab } from './TowsDecisionTab';

let currentRoles: RoleCode[] = [RoleCode.PROCUREMENT_MANAGER];

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-1', username: 'tester', roles: currentRoles },
    isAuthenticated: true,
    isLoading: false,
    hasRole: (...roles: RoleCode[]) =>
      roles.some((r) => currentRoles.includes(r)),
  }),
}));

const MOCK_PROPOSAL = {
  id: 'prop-1',
  swotAnalysisId: 'swot-1',
  scope: 'PRODUCT' as const,
  itemId: 'item-1',
  period: '2026-Q4',
  title: 'Multi-year Fixed Freight Contract',
  towsQuadrant: 'SO' as const,
  summary: 'Lock 70% container volume under fixed annual rates.',
  rationale: 'Reduce Q4 volatility.',
  factualBasis: [
    {
      statement: 'Freight index fell 12% YoY',
      sourceType: 'RESEARCH_SOURCE' as const,
      referenceId: 'src-1',
    },
  ],
  aiInferences: [
    'AI_INFERENCE: Locking 70% capacity could reduce Q4 spot volatility.',
  ],
  actionPlan: 'Issue Q4 RFP.',
  priority: 'HIGH' as const,
  suitabilityScore: 4,
  impactScore: 5,
  feasibilityScore: 4,
  evaluationNotes: 'Strong fit.',
  status: 'UNDER_REVIEW' as const,
  version: 2,
  createdBy: 'analyst-1',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-02T00:00:00.000Z',
};

describe('TowsDecisionTab', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    currentRoles = [RoleCode.PROCUREMENT_MANAGER];
  });

  afterEach(() => {
    cleanup();
  });

  it('renders empty state when no SWOT reports exist and error state on API failure', async () => {
    vi.spyOn(towsStrategyApi, 'listSwotReports').mockResolvedValueOnce([]);

    render(<TowsDecisionTab />);
    expect(screen.getByRole('status').textContent).toContain('Đang tải dữ liệu');

    expect(
      await screen.findByText(/Chưa có báo cáo SWOT phù hợp/i),
    ).toBeTruthy();

    cleanup();
    vi.spyOn(towsStrategyApi, 'listSwotReports').mockRejectedValueOnce(
      new Error('Network unavailable'),
    );
    render(<TowsDecisionTab />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Network unavailable',
    );
  });

  it('renders FACT vs AI_INFERENCE, decision history, and enforces role-based ACCEPT/REJECT visibility', async () => {
    vi.spyOn(towsStrategyApi, 'listSwotReports').mockResolvedValue([
      { id: 'swot-1', title: 'SWOT Q4', scope: 'PRODUCT', itemId: 'item-1', period: '2026-Q4' },
    ]);
    vi.spyOn(towsStrategyApi, 'listTowsMatrices').mockResolvedValue([]);
    vi.spyOn(towsStrategyApi, 'listProposals').mockResolvedValue([MOCK_PROPOSAL]);
    vi.spyOn(towsStrategyApi, 'getProposalDecisions').mockResolvedValue([
      {
        id: 'dec-1',
        proposalId: 'prop-1',
        previousStatus: 'PROPOSED',
        newStatus: 'UNDER_REVIEW',
        actionType: 'SUBMITTED_FOR_REVIEW',
        comment: 'Ready for review',
        actorId: 'analyst-1',
        createdAt: '2026-10-02T00:00:00.000Z',
      },
    ]);

    // 1. PROCUREMENT_ANALYST: sees FACT/AI_INFERENCE & history, MUST NOT see ACCEPT/REJECT
    currentRoles = [RoleCode.PROCUREMENT_ANALYST];
    render(<TowsDecisionTab />);

    expect(await screen.findByText(/Freight index fell 12% YoY/)).toBeTruthy();
    expect(screen.getByText(/RESEARCH_SOURCE: src-1/)).toBeTruthy();
    expect(screen.getByText(/AI_INFERENCE: Locking 70% capacity/)).toBeTruthy();
    expect(await screen.findByText(/SUBMITTED_FOR_REVIEW/)).toBeTruthy();
    expect(screen.queryByText(/ACCEPT chiến lược/)).toBeNull();
    expect(screen.queryByText(/REJECT chiến lược/)).toBeNull();

    // 2. VIEWER: read-only, MUST NOT see preview/evaluate/accept/reject buttons
    cleanup();
    currentRoles = [RoleCode.VIEWER];
    render(<TowsDecisionTab />);
    expect(
      (await screen.findAllByText(/Multi-year Fixed Freight Contract/)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Tạo AI Recommendation Preview/)).toBeNull();
    expect(screen.queryByText(/Lưu đánh giá/)).toBeNull();
    expect(screen.queryByText(/ACCEPT chiến lược/)).toBeNull();

    // 3. PROCUREMENT_MANAGER: sees ACCEPT/REJECT and confirms explicitly
    cleanup();
    currentRoles = [RoleCode.PROCUREMENT_MANAGER];
    const decideSpy = vi
      .spyOn(towsStrategyApi, 'decideProposal')
      .mockResolvedValue({ ...MOCK_PROPOSAL, status: 'ACCEPTED', version: 3 });

    render(<TowsDecisionTab />);
    const acceptBtn = await screen.findByText(/ACCEPT chiến lược/);
    fireEvent.click(acceptBtn);

    const confirmBtn = await screen.findByText(/Xác nhận ACCEPTED/);
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(decideSpy).toHaveBeenCalledWith(
        'prop-1',
        expect.objectContaining({
          expectedVersion: 2,
          decision: 'ACCEPTED',
        }),
      );
    });
  });

  it('supports AI preview and explicit user confirmation before persisting', async () => {
    currentRoles = [RoleCode.PROCUREMENT_ANALYST];
    vi.spyOn(towsStrategyApi, 'listSwotReports').mockResolvedValue([
      { id: 'swot-1', title: 'SWOT Q4', scope: 'PRODUCT', itemId: 'item-1', period: '2026-Q4' },
    ]);
    vi.spyOn(towsStrategyApi, 'listTowsMatrices').mockResolvedValue([]);
    vi.spyOn(towsStrategyApi, 'listProposals').mockResolvedValue([]);
    vi.spyOn(towsStrategyApi, 'getProposalDecisions').mockResolvedValue([]);

    const previewSpy = vi
      .spyOn(towsStrategyApi, 'generateRecommendationPreview')
      .mockResolvedValue({
        previewToken: 'signed.token',
        previewId: 'prev-1',
        expiresAt: '2099-01-01T00:00:00.000Z',
        swotAnalysisId: 'swot-1',
        towsMatrixId: null,
        scope: 'PRODUCT',
        itemId: 'item-1',
        period: '2026-Q4',
        companyProfileRevision: 2,
        llmProvider: 'GEMINI',
        llmModel: 'gemini-2.5-flash',
        consentedResearchSourceCount: 1,
        recommendations: [
          {
            title: 'Previewed Strategy A',
            towsQuadrant: 'SO',
            towsStrategyId: null,
            summary: 'Preview summary',
            rationale: 'Preview rationale',
            factualBasis: [
              {
                statement: 'Verified factor fact',
                sourceType: 'SWOT_FACTOR',
                referenceId: 'fac-1',
              },
            ],
            aiInferences: ['AI_INFERENCE: Expected 5% savings.'],
            actionPlan: null,
            priority: 'HIGH',
            swotFactorIds: ['fac-1'],
          },
        ],
      });

    const confirmSpy = vi
      .spyOn(towsStrategyApi, 'confirmRecommendationPreview')
      .mockResolvedValue({
        run: { id: 'run-1' },
        proposals: [MOCK_PROPOSAL],
      });

    render(<TowsDecisionTab />);
    const genBtn = await screen.findByText(/Tạo AI Recommendation Preview/);
    fireEvent.click(genBtn);

    expect(
      await screen.findByText(/Bản xem trước AI Recommendation \(Chưa lưu vào hệ thống\)/),
    ).toBeTruthy();
    expect(previewSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText(/Xác nhận lưu đề xuất/));
    fireEvent.click(await screen.findByText(/Đồng ý xác nhận & Lưu/));

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith(
        expect.objectContaining({ previewToken: 'signed.token' }),
      );
    });
  });
});
