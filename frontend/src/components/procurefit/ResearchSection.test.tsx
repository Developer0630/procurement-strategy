import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  procureFitApi,
  ResearchApiError,
  type ResearchRun,
} from '../../api/procurefit.api';
import { ResearchSection } from './ResearchSection';

const { access } = vi.hoisted(() => ({ access: { canWrite: true } }));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ hasRole: () => access.canWrite }),
}));

function createRun(
  status: ResearchRun['status'],
  results: ResearchRun['results'] = [],
): ResearchRun {
  return {
    id: 'run-1',
    query: 'market supply risks',
    scope: 'COMPANY_WIDE',
    period: '2027',
    status,
    requestedFilters: { countryCode: 'VN' },
    appliedFilters: { country: 'BOOSTED' },
    createdAt: '2027-01-01T00:00:00.000Z',
    retrievedAt: '2027-01-01T00:00:00.000Z',
    results,
  };
}

describe('ResearchSection', () => {
  beforeEach(() => {
    access.canWrite = true;
    vi.spyOn(procureFitApi, 'getResearchRuns').mockResolvedValue([]);
    vi.spyOn(procureFitApi, 'getResearchRun');
    vi.spyOn(procureFitApi, 'createResearchRun');
    vi.spyOn(procureFitApi, 'searchResearchRun');
    vi.spyOn(procureFitApi, 'synthesizeResearch');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('creates and searches a run with the selected country filter', async () => {
    const searched = createRun('SEARCHED', [{
      id: 'result-1',
      origin: 'TAVILY',
      title: 'Supply outlook',
      url: 'https://example.test/report',
      snippet: 'Search result excerpt',
      domain: 'example.test',
      retrievedAt: '2027-01-01T00:00:00.000Z',
    }]);
    vi.mocked(procureFitApi.getResearchRun).mockResolvedValue(createRun('CREATED'));
    vi.mocked(procureFitApi.createResearchRun).mockResolvedValue(createRun('CREATED'));
    vi.mocked(procureFitApi.searchResearchRun).mockResolvedValue(searched);

    render(
      <ResearchSection
        scope="COMPANY_WIDE"
        period="2027"
        onSourcesChanged={vi.fn()}
        onSwotImported={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Lệnh tùy chọn'), {
      target: { value: 'market supply risks' },
    });
    fireEvent.change(screen.getByLabelText('Quốc gia ưu tiên'), {
      target: { value: 'VN' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tự tìm & thêm vào SWOT' }));

    expect(await screen.findByText('Supply outlook')).toBeTruthy();
    expect(procureFitApi.createResearchRun).toHaveBeenCalledWith(expect.objectContaining({
      query: 'market supply risks',
      scope: 'COMPANY_WIDE',
      period: '2027',
      filters: { countryCode: 'VN' },
    }));
    expect(procureFitApi.searchResearchRun).toHaveBeenCalledWith('run-1');
    expect(screen.getByText(/Tavily chỉ ưu tiên kết quả từ quốc gia/)).toBeTruthy();
    expect(procureFitApi.getResearchRuns).toHaveBeenCalledWith(50);
  });

  it('shows quota errors and preserves the retry action without paid fallback', async () => {
    vi.mocked(procureFitApi.getResearchRun)
      .mockResolvedValueOnce(createRun('CREATED'))
      .mockResolvedValueOnce(createRun('SEARCH_FAILED'))
      .mockResolvedValueOnce(createRun('SEARCH_FAILED'))
      .mockResolvedValueOnce(createRun('SEARCH_FAILED'));
    vi.mocked(procureFitApi.createResearchRun).mockResolvedValue(createRun('CREATED'));
    vi.mocked(procureFitApi.searchResearchRun).mockRejectedValue(
      new ResearchApiError(429, 'PROVIDER_QUOTA_EXCEEDED', 'Đã hết quota.'),
    );

    render(
      <ResearchSection
        scope="COMPANY_WIDE"
        period="2027"
        onSourcesChanged={vi.fn()}
        onSwotImported={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Lệnh tùy chọn'), {
      target: { value: 'market supply risks' },
    });
    fireEvent.change(screen.getByLabelText('Quốc gia ưu tiên'), {
      target: { value: 'VN' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tự tìm & thêm vào SWOT' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'hệ thống không tự chuyển sang dịch vụ trả phí.',
    );
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tự tìm & thêm vào SWOT' }))
        .toHaveProperty('disabled', false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tự tìm & thêm vào SWOT' }));
    await waitFor(() => {
      expect(procureFitApi.searchResearchRun).toHaveBeenCalledTimes(2);
    });
    expect(procureFitApi.createResearchRun).toHaveBeenCalledTimes(1);
  });

  it('keeps Research read-only for users without a write role', async () => {
    access.canWrite = false;
    render(
      <ResearchSection
        scope="COMPANY_WIDE"
        period="2027"
        onSourcesChanged={vi.fn()}
        onSwotImported={vi.fn()}
      />,
    );

    expect((await screen.findByRole('status')).textContent).toContain(
      'không thể tìm kiếm, lưu nguồn hoặc import vào SWOT',
    );
    expect(screen.getByRole('button', { name: 'Tự tìm & thêm vào SWOT' }))
      .toHaveProperty('disabled', true);
    expect(procureFitApi.createResearchRun).not.toHaveBeenCalled();
  });

  it('requires and sends explicit consent for Tavily and manual source excerpts', async () => {
    const searched = createRun('SEARCHED', [
      {
        id: 'result-tavily',
        origin: 'TAVILY',
        title: 'Tavily source',
        url: 'https://example.test/tavily',
        snippet: 'Tavily excerpt',
        domain: 'example.test',
        retrievedAt: '2027-01-01T00:00:00.000Z',
      },
      {
        id: 'result-manual',
        origin: 'MANUAL',
        title: 'Manual source',
        url: 'https://example.test/manual',
        snippet: 'Manual excerpt',
        domain: 'example.test',
        retrievedAt: '2027-01-01T00:00:00.000Z',
      },
    ]);
    vi.mocked(procureFitApi.getResearchRun).mockResolvedValue(createRun('CREATED'));
    vi.mocked(procureFitApi.createResearchRun).mockResolvedValue(createRun('CREATED'));
    vi.mocked(procureFitApi.searchResearchRun).mockResolvedValue(searched);
    vi.mocked(procureFitApi.synthesizeResearch).mockResolvedValue({
      runId: 'run-1',
      status: 'SYNTHESIZED',
      suggestions: [],
    });

    render(
      <ResearchSection
        scope="COMPANY_WIDE"
        period="2027"
        onSourcesChanged={vi.fn()}
        onSwotImported={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Lệnh tùy chọn'), {
      target: { value: 'market supply risks' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tự tìm & thêm vào SWOT' }));
    expect(await screen.findByText('Manual source')).toBeTruthy();
    expect(screen.getByText('Tavily source')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByLabelText('Chọn kết quả Tavily source'))
        .toHaveProperty('checked', true);
      expect(screen.getByLabelText('Chọn kết quả Manual source'))
        .toHaveProperty('checked', true);
    });
    expect(screen.getByRole('group', {
      name: 'Xác nhận chia sẻ nội dung nguồn với Gemini',
    })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tổng hợp & xem preview' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Xác nhận rõ ràng trước khi gửi nội dung',
    );
    expect(procureFitApi.synthesizeResearch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Xác nhận gửi nội dung nguồn tới Gemini'));
    fireEvent.click(screen.getByRole('button', { name: 'Tổng hợp & xem preview' }));
    await waitFor(() => {
      expect(procureFitApi.synthesizeResearch).toHaveBeenCalledWith('run-1', {
        resultIds: ['result-tavily', 'result-manual'],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: false,
      });
    });
  });

  it('requires separate confirmation before including uploaded text in Gemini synthesis', async () => {
    const searched = createRun('SEARCHED', [
      {
        id: 'result-tavily',
        origin: 'TAVILY',
        title: 'Tavily source',
        url: 'https://example.test/tavily',
        snippet: 'Tavily excerpt',
        domain: 'example.test',
        retrievedAt: '2027-01-01T00:00:00.000Z',
      },
      {
        id: 'result-upload',
        origin: 'UPLOAD',
        title: 'internal.txt',
        snippet: 'Internal excerpt',
        retrievedAt: '2027-01-01T00:00:00.000Z',
      },
    ]);
    vi.mocked(procureFitApi.getResearchRun).mockResolvedValue(createRun('CREATED'));
    vi.mocked(procureFitApi.createResearchRun).mockResolvedValue(createRun('CREATED'));
    vi.mocked(procureFitApi.searchResearchRun).mockResolvedValue(searched);
    vi.mocked(procureFitApi.synthesizeResearch).mockResolvedValue({
      runId: 'run-1',
      status: 'SYNTHESIZED',
      suggestions: [],
    });

    render(
      <ResearchSection
        scope="COMPANY_WIDE"
        period="2027"
        onSourcesChanged={vi.fn()}
        onSwotImported={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Lệnh tùy chọn'), {
      target: { value: 'market supply risks' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tự tìm & thêm vào SWOT' }));
    await screen.findByText('internal.txt');
    await waitFor(() => {
      expect(screen.getByLabelText('Chọn kết quả Tavily source'))
        .toHaveProperty('checked', true);
    });
    fireEvent.click(screen.getByLabelText('Chọn kết quả internal.txt'));
    fireEvent.click(screen.getByLabelText('Xác nhận gửi nội dung nguồn tới Gemini'));

    fireEvent.click(screen.getByRole('button', { name: 'Tổng hợp & xem preview' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Xác nhận rõ ràng trước khi gửi nội dung file nội bộ',
    );
    expect(procureFitApi.synthesizeResearch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Xác nhận gửi file nội bộ tới Gemini'));
    fireEvent.click(screen.getByRole('button', { name: 'Tổng hợp & xem preview' }));
    await waitFor(() => {
      expect(procureFitApi.synthesizeResearch).toHaveBeenCalledWith('run-1', {
        resultIds: ['result-tavily', 'result-upload'],
        confirmSourceDataSharing: true,
        confirmUploadDataSharing: true,
      });
    });
  });
});
