import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Clock3,
  ExternalLink,
  LoaderCircle,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  procureFitApi,
  ResearchApiError,
  type ResearchDecisionRequest,
  type ResearchResult,
  type ResearchRun,
  type ResearchSuggestion,
  type SwotQuadrant,
  type SwotScope,
} from '../../api/procurefit.api';
import { useAuth } from '../../contexts/AuthContext';
import { RoleCode } from '../../types/auth';

const COUNTRIES = [
  ['VN', 'Việt Nam'],
  ['US', 'Hoa Kỳ'],
  ['GB', 'Vương quốc Anh'],
  ['CN', 'Trung Quốc'],
  ['JP', 'Nhật Bản'],
  ['KR', 'Hàn Quốc'],
  ['SG', 'Singapore'],
  ['TH', 'Thái Lan'],
  ['MY', 'Malaysia'],
  ['ID', 'Indonesia'],
  ['IN', 'Ấn Độ'],
  ['DE', 'Đức'],
  ['FR', 'Pháp'],
  ['AU', 'Úc'],
  ['CA', 'Canada'],
  ['BR', 'Brazil'],
] as const;

const QUADRANTS: Array<{ value: SwotQuadrant; label: string }> = [
  { value: 'STRENGTHS', label: 'Điểm mạnh' },
  { value: 'WEAKNESSES', label: 'Điểm yếu' },
  { value: 'OPPORTUNITIES', label: 'Cơ hội' },
  { value: 'THREATS', label: 'Thách thức' },
];
const MAX_SELECTED_RESULTS = 10;

type ReviewDraft = {
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  quadrant: SwotQuadrant;
  content: string;
  evidenceResultIds: string[];
};

function describeError(error: unknown): string {
  if (error instanceof ResearchApiError) {
    if (error.errorCode === 'PROVIDER_QUOTA_EXCEEDED' || error.statusCode === 429) {
      return `${error.message} Hãy chờ quota được cấp lại rồi thử lại; hệ thống không tự chuyển sang dịch vụ trả phí.`;
    }
    if (error.errorCode === 'PROVIDER_PLAN_LIMIT' || error.statusCode === 402) {
      return `${error.message} Kiểm tra giới hạn gói hoặc hạn mức tài khoản; hệ thống không tự chuyển sang dịch vụ trả phí.`;
    }
    if (error.errorCode === 'PROVIDER_AUTH_FAILED') {
      return `${error.message} Kiểm tra lại API key của provider trong cấu hình backend.`;
    }
    if (error.errorCode === 'PROVIDER_NOT_CONFIGURED') {
      return `${error.message} Cần cấu hình API key trong biến môi trường backend.`;
    }
    if (error.errorCode === 'SOURCE_ARCHIVED') return error.message;
    return error.message;
  }
  return error instanceof Error ? error.message : 'Đã xảy ra lỗi khi xử lý nghiên cứu.';
}

function isUpload(file: File): boolean {
  return /\.txt$/i.test(file.name) && file.type === 'text/plain';
}

export function ResearchSection({
  scope,
  itemId,
  itemLabel,
  period,
  onSourcesChanged,
  onSwotImported,
}: {
  scope: SwotScope;
  itemId?: string;
  itemLabel?: string;
  period: string;
  onSourcesChanged: () => void;
  onSwotImported: () => void;
}) {
  const { hasRole } = useAuth();
  const canWrite = hasRole(
    RoleCode.SYSTEM_ADMIN,
    RoleCode.PROCUREMENT_MANAGER,
    RoleCode.PROCUREMENT_ANALYST,
  );
  const contextKey = JSON.stringify([scope, scope === 'PRODUCT' ? itemId ?? null : null, period]);
  const contextRef = useRef(contextKey);
  contextRef.current = contextKey;
  const historyRequestId = useRef(0);
  const uploadInput = useRef<HTMLInputElement>(null);
  const [runState, setRunState] = useState<{ contextKey: string; run: ResearchRun | null }>({
    contextKey,
    run: null,
  });
  const run = runState.contextKey === contextKey ? runState.run : null;
  const [history, setHistory] = useState<ResearchRun[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [query, setQuery] = useState('');
  const [yearMode, setYearMode] = useState<'all' | 'other'>('all');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [countryCode, setCountryCode] = useState('');
  const [working, setWorking] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [querySuggestions, setQuerySuggestions] = useState<string[]>([]);
  const [resultSelection, setResultSelection] = useState<{ runId: string; ids: string[] }>({
    runId: '',
    ids: [],
  });
  const selectedResultIds = resultSelection.runId === run?.id ? resultSelection.ids : [];
  const selectedResults = (run?.results ?? []).filter((result) =>
    selectedResultIds.includes(result.id),
  );
  const selectedUploads = selectedResults.some((result) => result.origin === 'UPLOAD');
  const [sourceConsent, setSourceConsent] = useState(false);
  const [uploadConsent, setUploadConsent] = useState(false);
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, ReviewDraft>>({});
  const [savedSourceIds, setSavedSourceIds] = useState<string[]>([]);
  const [expandedResultIds, setExpandedResultIds] = useState<string[]>([]);
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualExcerpt, setManualExcerpt] = useState('');
  const [manualPublisher, setManualPublisher] = useState('');
  const [manualDate, setManualDate] = useState('');
  const [manualCountry, setManualCountry] = useState('');

  const matchingHistory = useMemo(
    () => history.filter((entry) =>
      entry.scope === scope &&
      entry.period === period &&
      (scope === 'COMPANY_WIDE'
        ? !entry.itemId
        : entry.itemId === itemId),
    ),
    [history, itemId, period, scope],
  );

  useEffect(() => {
    const requestId = ++historyRequestId.current;
    setRunState({ contextKey, run: null });
    setHistory([]);
    setError(null);
    setNotice(null);
    setResultSelection({ runId: '', ids: [] });
    setReviewDrafts({});
    setSavedSourceIds([]);
    setSourceConsent(false);
    setUploadConsent(false);
    setLoadingHistory(true);
    procureFitApi.getResearchRuns(50)
      .then((runs) => {
        if (requestId === historyRequestId.current && contextRef.current === contextKey) {
          setHistory(runs);
        }
      })
      .catch((loadError: unknown) => {
        if (requestId === historyRequestId.current && contextRef.current === contextKey) {
          setError(`Không thể tải lịch sử Research: ${describeError(loadError)}`);
        }
      })
      .finally(() => {
        if (requestId === historyRequestId.current) setLoadingHistory(false);
      });
  }, [contextKey]);

  useEffect(() => {
    if (!run) return;
    setResultSelection({
      runId: run.id,
      ids: (run.results ?? [])
        .filter((result) => result.origin !== 'UPLOAD')
        .slice(0, MAX_SELECTED_RESULTS)
        .map((result) => result.id),
    });
    setReviewDrafts(Object.fromEntries(
      (run.suggestions ?? []).map((suggestion) => [
        suggestion.id,
        {
          status: suggestion.reviewStatus,
          quadrant: suggestion.reviewedQuadrant ?? suggestion.quadrant,
          content: suggestion.reviewedFactor ?? suggestion.suggestedFactor,
          evidenceResultIds:
            suggestion.evidence.map((evidence) => evidence.resultId),
        },
      ]),
    ));
    setSavedSourceIds(
      (run.results ?? [])
        .filter((result) => result.sourceId)
        .map((result) => result.id),
    );
    setSourceConsent(false);
    setUploadConsent(false);
  }, [run?.id]);

  const setActiveRun = (nextRun: ResearchRun) => {
    if (contextRef.current === contextKey) {
      setRunState({ contextKey, run: nextRun });
    }
  };

  const createRun = async (runQuery: string) => {
    if (!period) throw new Error('Cần chọn kỳ phân tích trước khi nghiên cứu.');
    if (scope === 'PRODUCT' && !itemId) {
      throw new Error('Cần chọn sản phẩm trước khi nghiên cứu theo PRODUCT.');
    }
    if (
      yearMode === 'other' &&
      (!/^\d{4}$/.test(year) ||
        Number(year) < 1900 ||
        Number(year) > new Date().getFullYear())
    ) {
      throw new Error(`Năm xuất bản phải từ 1900 đến ${new Date().getFullYear()}.`);
    }
    return procureFitApi.createResearchRun({
      query: runQuery,
      scope,
      period,
      ...(scope === 'PRODUCT' && itemId ? { itemId } : {}),
      filters: {
        ...(yearMode === 'other' && /^\d{4}$/.test(year) ? { year: Number(year) } : {}),
        ...(countryCode ? { countryCode } : {}),
      },
    });
  };

  const ensureRun = async () => {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) throw new Error('Nhập câu hỏi nghiên cứu trước.');
    if (run && run.query === normalizedQuery && run.status !== 'SYNTHESIZED') return run;
    const created = await createRun(normalizedQuery);
    setActiveRun(created);
    return created;
  };

  const startSearch = async () => {
    setWorking('search');
    setError(null);
    setNotice(null);
    let researchRunId: string | undefined;
    try {
      const normalizedQuery = query.trim();
      if (!normalizedQuery) throw new Error('Nhập câu hỏi nghiên cứu trước.');
      const requestedFilters = {
        ...(yearMode === 'other' ? { year: Number(year) } : {}),
        ...(countryCode ? { countryCode } : {}),
      };
      const filtersMatch =
        run?.requestedFilters?.year === requestedFilters.year &&
        run?.requestedFilters?.countryCode === requestedFilters.countryCode;
      const researchRun =
        run?.query === normalizedQuery &&
        filtersMatch &&
        (run.status === 'CREATED' || run.status === 'SEARCH_FAILED')
          ? run
          : await createRun(normalizedQuery);
      researchRunId = researchRun.id;
      const current = await procureFitApi.getResearchRun(researchRun.id);
      if (current.status === 'SEARCHED' || current.status === 'SYNTHESIZED') {
        setActiveRun(current);
      } else {
        setActiveRun(await procureFitApi.searchResearchRun(current.id));
      }
    } catch (searchError) {
      setError(describeError(searchError));
      if (researchRunId) {
        try {
          setActiveRun(await procureFitApi.getResearchRun(researchRunId));
        } catch {
          setNotice('ResearchRun đã được lưu; có thể tải lại từ lịch sử để thử lại.');
        }
      }
    } finally {
      setWorking('');
    }
  };

  const requestQuerySuggestions = async () => {
    setWorking('suggest');
    setError(null);
    setNotice(null);
    try {
      const response = await procureFitApi.suggestResearchQueries({
        scope,
        period,
        ...(scope === 'PRODUCT' && itemId ? { itemId } : {}),
      });
      setQuerySuggestions(response.suggestions);
      if (response.source === 'LOCAL_FALLBACK') {
        setNotice('AI gợi ý tạm thời không khả dụng; đang hiển thị gợi ý truy vấn cục bộ an toàn.');
      }
    } catch (suggestError) {
      setError(describeError(suggestError));
    } finally {
      setWorking('');
    }
  };

  const synthesize = async () => {
    if (!run) return;
    if (!selectedResultIds.length) {
      setError('Chọn ít nhất một kết quả trước khi tổng hợp AI.');
      return;
    }
    if (!sourceConsent) {
      setError('Xác nhận rõ ràng trước khi gửi nội dung các nguồn đã chọn tới Gemini.');
      return;
    }
    if (selectedUploads && !uploadConsent) {
      setError('Xác nhận rõ ràng trước khi gửi nội dung file nội bộ tới Gemini.');
      return;
    }
    setWorking('synthesis');
    setError(null);
    setNotice(null);
    try {
      await procureFitApi.synthesizeResearch(run.id, {
        resultIds: selectedResultIds,
        confirmSourceDataSharing: sourceConsent,
        confirmUploadDataSharing: uploadConsent,
      });
      setActiveRun(await procureFitApi.getResearchRun(run.id));
      setNotice('AI đã tạo preview. Chưa có yếu tố SWOT nào được ghi.');
    } catch (synthesisError) {
      setError(describeError(synthesisError));
      try {
        setActiveRun(await procureFitApi.getResearchRun(run.id));
      } catch {
        setNotice('Có thể tải lại ResearchRun từ lịch sử.');
      }
    } finally {
      setWorking('');
    }
  };

  const saveSources = async (ids: string[]) => {
    if (!run || ids.length === 0) return;
    setWorking('sources');
    setError(null);
    setNotice(null);
    try {
      await procureFitApi.saveResearchSources(run.id, ids);
      setSavedSourceIds((current) => [...new Set([...current, ...ids])]);
      await onSourcesChanged();
      setNotice('Đã lưu nguồn vào Source Management; nguồn chưa được xác minh độc lập.');
    } catch (saveError) {
      setError(describeError(saveError));
    } finally {
      setWorking('');
    }
  };

  const persistReviewAndImport = async () => {
    if (!run) return;
    const suggestions = run.suggestions ?? [];
    const decisions: ResearchDecisionRequest[] = suggestions.flatMap((suggestion) => {
      const draft = reviewDrafts[suggestion.id];
      if (!draft || draft.status === 'PENDING') return [];
      return [{
        suggestionId: suggestion.id,
        status: draft.status,
        quadrant: draft.quadrant,
        reviewedFactor: draft.content,
        evidenceResultIds: draft.status === 'ACCEPTED' ? draft.evidenceResultIds : [],
      }];
    });
    if (!decisions.some((decision) => decision.status === 'ACCEPTED')) {
      setError('Chấp nhận ít nhất một suggestion có evidence trước khi tạo SWOT version.');
      return;
    }
    setWorking('import');
    setError(null);
    setNotice(null);
    try {
      await procureFitApi.reviewResearchSuggestions(run.id, decisions);
      const imported = await procureFitApi.importResearchSwot(run.id);
      setActiveRun(await procureFitApi.getResearchRun(run.id));
      setNotice(`Đã tạo phiên bản SWOT mới (${imported.reportId}); lịch sử cũ không bị sửa.`);
      onSwotImported();
    } catch (importError) {
      setError(describeError(importError));
    } finally {
      setWorking('');
    }
  };

  const addManualSource = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setWorking('manual');
    setError(null);
    setNotice(null);
    try {
      const researchRun = await ensureRun();
      await procureFitApi.addManualResearchSource(researchRun.id, {
        title: manualTitle.trim(),
        url: manualUrl.trim(),
        excerpt: manualExcerpt.trim(),
        ...(manualPublisher.trim() ? { publisher: manualPublisher.trim() } : {}),
        ...(manualDate ? { publicationDate: manualDate } : {}),
        ...(manualCountry ? { countryCode: manualCountry } : {}),
      });
      setManualTitle('');
      setManualUrl('');
      setManualExcerpt('');
      setManualPublisher('');
      setManualDate('');
      setManualCountry('');
      setActiveRun(await procureFitApi.getResearchRun(researchRun.id));
      setNotice('Đã thêm trích đoạn do người dùng cung cấp; URL/nội dung chưa được kiểm chứng.');
    } catch (manualError) {
      setError(describeError(manualError));
    } finally {
      setWorking('');
    }
  };

  const uploadText = async (file?: File) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    if (!isUpload(file)) {
      setError('Chỉ hỗ trợ file .txt với MIME text/plain.');
      return;
    }
    if (file.size > 128 * 1024) {
      setError('File .txt không được vượt quá 128 KiB.');
      return;
    }
    setWorking('upload');
    try {
      const researchRun = await ensureRun();
      await procureFitApi.uploadResearchText(researchRun.id, file);
      setActiveRun(await procureFitApi.getResearchRun(researchRun.id));
      setNotice('Đã parse và lưu file UTF-8 .txt; nội dung chưa được gửi tới Gemini.');
    } catch (uploadError) {
      setError(describeError(uploadError));
    } finally {
      setWorking('');
      if (uploadInput.current) uploadInput.current.value = '';
    }
  };

  const loadHistoryRun = async (runId: string) => {
    setWorking('history');
    setError(null);
    try {
      const previousRun = await procureFitApi.getResearchRun(runId);
      if (
        previousRun.scope !== scope ||
        previousRun.period !== period ||
        (scope === 'PRODUCT' && previousRun.itemId !== itemId) ||
        (scope === 'COMPANY_WIDE' && previousRun.itemId)
      ) {
        throw new Error('ResearchRun không thuộc scope/item/kỳ hiện tại.');
      }
      setQuery(previousRun.query);
      setActiveRun(previousRun);
    } catch (historyError) {
      setError(describeError(historyError));
    } finally {
      setWorking('');
    }
  };

  const toggleResult = (resultId: string) => {
    if (
      !selectedResultIds.includes(resultId) &&
      selectedResultIds.length >= MAX_SELECTED_RESULTS
    ) {
      setError(`Chọn tối đa ${MAX_SELECTED_RESULTS} kết quả cho mỗi thao tác.`);
      return;
    }
    setSourceConsent(false);
    setUploadConsent(false);
    setResultSelection((current) => {
      const ids = current.runId === run?.id ? current.ids : [];
      return {
        runId: run?.id ?? '',
        ids: ids.includes(resultId)
          ? ids.filter((id) => id !== resultId)
          : [...ids, resultId],
      };
    });
  };

  const updateReviewDraft = (suggestion: ResearchSuggestion, patch: Partial<ReviewDraft>) => {
    const current = reviewDrafts[suggestion.id] ?? {
      status: suggestion.reviewStatus,
      quadrant: suggestion.reviewedQuadrant ?? suggestion.quadrant,
      content: suggestion.reviewedFactor ?? suggestion.suggestedFactor,
      evidenceResultIds: suggestion.evidence.map((evidence) => evidence.resultId),
    };
    setReviewDrafts((drafts) => ({
      ...drafts,
      [suggestion.id]: { ...current, ...patch },
    }));
  };

  const resultQuadrants = (resultId: string) => [...new Set(
    (run?.suggestions ?? [])
      .filter((suggestion) => suggestion.evidence.some((evidence) => evidence.resultId === resultId))
      .map((suggestion) => suggestion.quadrant),
  )];

  const canResearch = Boolean(period) && (scope === 'COMPANY_WIDE' || Boolean(itemId));

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-slate-100 shadow-lg">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/80 px-5 py-4">
        <div>
          <h3 className="text-sm font-bold">Trợ lý Nghiên cứu AI &amp; Quản lý Nguồn</h3>
          <p className="mt-1 text-xs text-slate-400">
            Tavily Search độc lập với Gemini; nguồn được lưu không đồng nghĩa đã xác minh.
          </p>
          <p className="mt-1 max-w-3xl text-[10px] text-amber-200">
            Truy vấn được gửi tới Tavily; tối đa 2.500 ký tự mỗi kết quả đã chọn được gửi tới Gemini API Free.
            Không nhập bí mật kinh doanh, dữ liệu nhà cung cấp hoặc dữ liệu chi tiêu. Google có thể dùng dữ liệu
            Gemini API Free để cải thiện sản phẩm.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="rounded-full bg-indigo-500/20 px-2.5 py-1 font-semibold text-indigo-200">Auto</span>
          <span
            aria-disabled="true"
            title="Chat nhiều lượt không thuộc luồng Research T2."
            className="rounded-full border border-slate-700 px-2.5 py-1 text-slate-500"
          >
            Chat
          </span>
          <button
            type="button"
            onClick={() => uploadInput.current?.click()}
            disabled={!canResearch || !canWrite || Boolean(working)}
            className="inline-flex items-center gap-1 rounded-full border border-slate-700 px-2.5 py-1 text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <Upload className="h-3 w-3" /> Upload
          </button>
          <input
            ref={uploadInput}
            className="hidden"
            type="file"
            accept=".txt,text/plain"
            onChange={(event) => void uploadText(event.currentTarget.files?.[0])}
          />
        </div>
      </header>

      <div className="space-y-5 p-5">
        {!canWrite && (
          <p role="status" className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300">
            Bạn có quyền xem Research nhưng không thể tìm kiếm, lưu nguồn hoặc import vào SWOT.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => uploadInput.current?.click()}
            disabled={!canResearch || !canWrite || Boolean(working)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs hover:bg-slate-900 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" /> Tải file lên (.txt)
          </button>
          <button
            type="button"
            onClick={() => void requestQuerySuggestions()}
            disabled={!canResearch || !canWrite || Boolean(working)}
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/50 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-100 hover:bg-indigo-500/20 disabled:opacity-50"
          >
            {working === 'suggest'
              ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              : <Sparkles className="h-3.5 w-3.5" />}
            Gợi ý AI nhanh
          </button>
        </div>

        {!canResearch && (
          <p role="status" className="rounded-lg border border-amber-700/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            Chọn kỳ phân tích{scope === 'PRODUCT' ? ' và sản phẩm' : ''} trước khi nghiên cứu.
          </p>
        )}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
          <label className="block text-xs text-slate-300">
            Lệnh tùy chọn
            <textarea
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Ví dụ: Rủi ro và xu hướng nguồn cung nguyên liệu trong thị trường mục tiêu..."
              className="mt-1.5 w-full resize-y rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400"
            />
          </label>
          <div className="space-y-3">
            <label className="block text-xs text-slate-300">
              Năm xuất bản
              <select
                value={yearMode}
                onChange={(event) => setYearMode(event.target.value as 'all' | 'other')}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
              >
                <option value="all">Mọi năm</option>
                <option value="other">Năm khác</option>
              </select>
              {yearMode === 'other' && (
                <input
                  aria-label="Năm xuất bản"
                  type="number"
                  min="1900"
                  max={new Date().getFullYear()}
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                />
              )}
            </label>
            <label className="block text-xs text-slate-300">
              Quốc gia ưu tiên
              <select
                value={countryCode}
                onChange={(event) => setCountryCode(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
              >
                <option value="">Mọi quốc gia</option>
                {COUNTRIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void startSearch()}
            disabled={!canResearch || !canWrite || !query.trim() || Boolean(working)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
          >
            {working === 'search'
              ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              : <Search className="h-3.5 w-3.5" />}
            Tự tìm &amp; thêm vào SWOT
          </button>
          <a
            href={query.trim()
              ? `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`
              : undefined}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!query.trim()}
            className={`rounded-lg border border-slate-700 px-3 py-2.5 text-xs ${
              query.trim() ? 'text-slate-200 hover:bg-slate-900' : 'pointer-events-none text-slate-600'
            }`}
          >
            Mở Google <ExternalLink className="ml-1 inline h-3 w-3" />
          </a>
          {run && (
            <button
              type="button"
              onClick={() => void synthesize()}
              disabled={!canWrite || Boolean(working) || !selectedResultIds.length}
              className="rounded-lg border border-emerald-600/70 px-3 py-2.5 text-xs text-emerald-200 hover:bg-emerald-950/40 disabled:opacity-50"
            >
              {working === 'synthesis' ? 'Đang tổng hợp...' : 'Tổng hợp & xem preview'}
            </button>
          )}
        </div>

        {querySuggestions.length > 0 && (
          <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-3">
            <p className="mb-2 text-[11px] font-semibold text-slate-300">Gợi ý truy vấn — chưa thực hiện search</p>
            <div className="flex flex-wrap gap-2">
              {querySuggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setQuery(suggestion)}
                  className="rounded-full border border-slate-700 px-3 py-1.5 text-left text-[11px] text-slate-200 hover:border-indigo-400"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-700/60 bg-rose-950/40 px-3 py-2.5 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg border border-emerald-700/50 bg-emerald-950/30 px-3 py-2.5 text-xs text-emerald-200">
            {notice}
          </p>
        )}

        {run && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-200">Research results</h4>
                <p className="mt-1 text-[11px] text-slate-500">
                  {run.scope === 'PRODUCT' ? `PRODUCT · ${itemLabel ?? run.itemId}` : 'COMPANY_WIDE'}
                  {' · '}{run.period}
                  {run.retrievedAt ? ` · Truy xuất ${new Date(run.retrievedAt).toLocaleString('vi-VN')}` : ''}
                </p>
                <p className="mt-1 text-[10px] text-slate-500">
                  Chọn tối đa {MAX_SELECTED_RESULTS} kết quả cho mỗi thao tác lưu nguồn hoặc tổng hợp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void saveSources(selectedResultIds)}
                disabled={!canWrite || !selectedResultIds.length || Boolean(working)}
                className="rounded-lg border border-slate-700 px-3 py-2 text-[11px] text-slate-200 hover:bg-slate-900 disabled:opacity-50"
              >
                Lưu các nguồn đã chọn
              </button>
            </div>
            {run.appliedFilters?.year === 'STRICT_PUBLISHED_DATE' && (
              <p className="text-[11px] text-slate-400">
                Tavily lọc nghiêm ngặt theo ngày xuất bản; kết quả không có ngày xuất bản bị loại.
              </p>
            )}
            {run.appliedFilters?.country === 'BOOSTED' && (
              <p className="text-[11px] text-amber-200">
                Tavily chỉ ưu tiên kết quả từ quốc gia đã chọn, không bảo đảm lọc tuyệt đối hay xác nhận quốc gia của publisher.
              </p>
            )}
            {(run.results ?? []).length === 0 ? (
              <p className="rounded-lg border border-slate-800 px-3 py-5 text-center text-xs text-slate-400">
                Run chưa có kết quả. Có thể thử lại search hoặc bổ sung nguồn thủ công.
              </p>
            ) : (
              <div className="space-y-3">
                {(run.results ?? []).map((result) => (
                  <ResearchResultCard
                    key={result.id}
                    result={result}
                    selected={selectedResultIds.includes(result.id)}
                    saved={savedSourceIds.includes(result.id)}
                    expanded={expandedResultIds.includes(result.id)}
                    quadrants={resultQuadrants(result.id)}
                    canWrite={canWrite}
                    onToggle={() => toggleResult(result.id)}
                    onSave={() => void saveSources([result.id])}
                    onExpand={() => setExpandedResultIds((current) =>
                      current.includes(result.id)
                        ? current.filter((id) => id !== result.id)
                        : [...current, result.id],
                    )}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {selectedResults.length > 0 && (
          <div
            role="group"
            aria-label="Xác nhận chia sẻ nội dung nguồn với Gemini"
            className="space-y-2 rounded-lg border border-amber-700/50 bg-amber-950/30 p-3 text-xs text-amber-100"
          >
            <p>
              Trước khi tổng hợp, Gemini sẽ nhận trích đoạn (tối đa 2.500 ký tự mỗi kết quả)
              từ các nguồn đang chọn:
            </p>
            <ul className="list-inside list-disc text-[11px] text-amber-100/90">
              {selectedResults.map((result) => (
                <li key={result.id} className="mb-2">
                  <span>
                    {result.title} · {result.origin === 'TAVILY'
                      ? 'Tavily'
                      : result.origin === 'MANUAL' ? 'Nguồn nhập tay' : 'File tải lên'}
                  </span>
                  <p className="mt-1 whitespace-pre-wrap break-words rounded bg-black/20 p-2 text-[10px] text-amber-50/80">
                    {result.snippet.slice(0, 2500)}
                  </p>
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                aria-label="Xác nhận gửi nội dung nguồn tới Gemini"
                checked={sourceConsent}
                onChange={(event) => setSourceConsent(event.target.checked)}
                className="mt-0.5"
              />
              Tôi xác nhận gửi nội dung các nguồn đang chọn tới Gemini API Free để tổng hợp.
            </label>
          </div>
        )}

        {selectedUploads && (
          <label className="flex items-start gap-2 rounded-lg border border-amber-700/50 bg-amber-950/30 p-3 text-xs text-amber-100">
            <input
              type="checkbox"
              aria-label="Xác nhận gửi file nội bộ tới Gemini"
              checked={uploadConsent}
              onChange={(event) => setUploadConsent(event.target.checked)}
              className="mt-0.5"
            />
            Tôi xác nhận thêm việc gửi tối đa 2.500 ký tự đầu của file nội bộ đã chọn tới Gemini.
          </label>
        )}

        {(run?.suggestions?.length ?? 0) > 0 && (
          <section className="space-y-3 rounded-xl border border-indigo-800/60 bg-slate-900/70 p-4">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-indigo-100">Preview SWOT — cần người dùng review</h4>
                <p className="mt-1 text-[11px] text-slate-400">
                  FACT là nội dung do nguồn nêu, không phải sự thật được xác minh. Không có confidence score.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void persistReviewAndImport()}
                disabled={!canWrite || Boolean(working) || !run?.suggestions?.some((suggestion) =>
                  reviewDrafts[suggestion.id]?.status === 'ACCEPTED',
                )}
                className="rounded-lg bg-emerald-600 px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {working === 'import' ? 'Đang lưu...' : 'Lưu review & tạo SWOT version'}
              </button>
            </header>
            {(run?.suggestions ?? []).map((suggestion) => {
              const draft = reviewDrafts[suggestion.id] ?? {
                status: suggestion.reviewStatus,
                quadrant: suggestion.reviewedQuadrant ?? suggestion.quadrant,
                content: suggestion.reviewedFactor ?? suggestion.suggestedFactor,
                evidenceResultIds: suggestion.evidence.map((evidence) => evidence.resultId),
              };
              const canAccept = suggestion.claimType !== 'UNVERIFIED' && suggestion.evidence.length > 0;
              return (
                <article key={suggestion.id} className="space-y-2 rounded-lg border border-slate-700 bg-slate-950/80 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-indigo-500/20 px-2 py-1 text-[10px] font-semibold text-indigo-100">
                        {quadrantLabel(draft.quadrant)}
                      </span>
                      <span className="rounded-full border border-slate-700 px-2 py-1 text-[10px] text-slate-300">
                        {claimLabel(suggestion.claimType)}
                      </span>
                      <span className="text-[10px] text-slate-500">{draft.status}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={!canWrite || !canAccept}
                        onClick={() => updateReviewDraft(suggestion, { status: 'ACCEPTED' })}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-700 px-2 py-1 text-[10px] text-emerald-200 disabled:opacity-40"
                      >
                        <Check className="h-3 w-3" /> Chấp nhận
                      </button>
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => updateReviewDraft(suggestion, { status: 'REJECTED' })}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-800 px-2 py-1 text-[10px] text-rose-200"
                      >
                        <X className="h-3 w-3" /> Từ chối
                      </button>
                    </div>
                  </div>
                  <select
                    aria-label={`Quadrant ${suggestion.id}`}
                    value={draft.quadrant}
                    disabled={!canWrite}
                    onChange={(event) => updateReviewDraft(suggestion, {
                      quadrant: event.target.value as SwotQuadrant,
                    })}
                    className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] text-white"
                  >
                    {QUADRANTS.map((quadrant) => (
                      <option key={quadrant.value} value={quadrant.value}>{quadrant.label}</option>
                    ))}
                  </select>
                  <textarea
                    aria-label={`Nội dung factor ${suggestion.id}`}
                    value={draft.content}
                    disabled={!canWrite}
                    onChange={(event) => updateReviewDraft(suggestion, { content: event.target.value })}
                    maxLength={2000}
                    rows={2}
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                  />
                  <p className="text-[11px] text-slate-400">{suggestion.explanation}</p>
                  {suggestion.evidence.length === 0 ? (
                    <p className="text-[11px] text-amber-200">Chưa có nguồn liên kết; không thể chấp nhận/import.</p>
                  ) : (
                    <div className="space-y-1">
                      {suggestion.evidence.map((evidence) => {
                        const result = run?.results?.find((candidate) => candidate.id === evidence.resultId);
                        const checked = draft.evidenceResultIds.includes(evidence.resultId);
                        return (
                          <label key={evidence.resultId} className="flex gap-2 rounded bg-slate-900 px-2.5 py-2 text-[11px] text-slate-300">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canWrite}
                              onChange={(event) => updateReviewDraft(suggestion, {
                                evidenceResultIds: event.target.checked
                                  ? [...draft.evidenceResultIds, evidence.resultId]
                                  : draft.evidenceResultIds.filter((id) => id !== evidence.resultId),
                              })}
                              className="mt-0.5"
                            />
                            <span>
                              <strong>{result?.title ?? 'Nguồn nghiên cứu'}</strong>
                              <span className="mt-1 block text-slate-400">{evidence.excerpt}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}

        <details className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
          <summary className="cursor-pointer text-xs font-semibold text-slate-200">
            Bổ sung trích đoạn từ Google / bài báo
          </summary>
          <p className="mt-2 text-[11px] text-slate-400">
            Thông tin nhập tay được đánh dấu là chưa kiểm chứng; hệ thống không tự truy cập URL.
          </p>
          <form onSubmit={(event) => void addManualSource(event)} className="mt-3 grid gap-2 md:grid-cols-2">
            <input
              required
              maxLength={500}
              value={manualTitle}
              onChange={(event) => setManualTitle(event.target.value)}
              placeholder="Tên bài báo / nguồn"
              className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs"
            />
            <input
              required
              type="url"
              maxLength={2048}
              value={manualUrl}
              onChange={(event) => setManualUrl(event.target.value)}
              placeholder="https://..."
              className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs"
            />
            <input
              maxLength={255}
              value={manualPublisher}
              onChange={(event) => setManualPublisher(event.target.value)}
              placeholder="Publisher (nếu biết)"
              className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={manualDate}
                onChange={(event) => setManualDate(event.target.value)}
                aria-label="Ngày xuất bản của nguồn thủ công"
                className="min-w-0 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs"
              />
              <select
                value={manualCountry}
                onChange={(event) => setManualCountry(event.target.value)}
                aria-label="Quốc gia của nguồn thủ công"
                className="min-w-0 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">Quốc gia (nếu biết)</option>
                {COUNTRIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </div>
            <textarea
              required
              maxLength={5000}
              rows={3}
              value={manualExcerpt}
              onChange={(event) => setManualExcerpt(event.target.value)}
              placeholder="Trích đoạn làm căn cứ (tối đa 5.000 ký tự)"
              className="md:col-span-2 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={!canResearch || !canWrite || Boolean(working)}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 disabled:opacity-50 md:col-span-2 md:justify-self-start"
            >
              Thêm trích đoạn vào ResearchRun
            </button>
          </form>
        </details>

        <details className="rounded-xl border border-slate-800 p-4">
          <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-300">
            <Clock3 className="h-3.5 w-3.5" /> Lịch sử Research {loadingHistory ? '— đang tải...' : ''}
          </summary>
          {matchingHistory.length === 0 ? (
            <p className="mt-3 text-[11px] text-slate-500">
              {loadingHistory ? 'Đang tải lịch sử...' : 'Chưa có ResearchRun cho scope/item/kỳ này.'}
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-800">
              {matchingHistory.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  disabled={Boolean(working)}
                  onClick={() => void loadHistoryRun(entry.id)}
                  className="flex w-full items-center justify-between gap-3 py-2 text-left text-[11px] hover:text-indigo-200 disabled:opacity-50"
                >
                  <span className="line-clamp-2">{entry.query}</span>
                  <span className="shrink-0 text-slate-500">{entry.status}</span>
                </button>
              ))}
            </div>
          )}
        </details>
      </div>
    </section>
  );
}

function ResearchResultCard({
  result,
  selected,
  saved,
  expanded,
  quadrants,
  canWrite,
  onToggle,
  onSave,
  onExpand,
}: {
  result: ResearchResult;
  selected: boolean;
  saved: boolean;
  expanded: boolean;
  quadrants: SwotQuadrant[];
  canWrite: boolean;
  onToggle: () => void;
  onSave: () => void;
  onExpand: () => void;
}) {
  return (
    <article className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
      <div className="flex items-start gap-3">
        <input
          aria-label={`Chọn kết quả ${result.title}`}
          type="checkbox"
          checked={selected}
          disabled={!canWrite}
          onChange={onToggle}
          className="mt-1"
        />
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {quadrants.map((quadrant) => (
              <span key={quadrant} className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] text-indigo-100">
                {quadrantLabel(quadrant)}
              </span>
            ))}
            {result.origin !== 'TAVILY' && (
              <span className="rounded-full border border-amber-700/60 px-2 py-0.5 text-[10px] text-amber-200">
                {result.origin === 'UPLOAD' ? 'File nội bộ' : 'Người dùng cung cấp'}
              </span>
            )}
          </div>
          <h5 className="break-words text-xs font-semibold text-slate-100">{result.title}</h5>
          <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[11px] leading-5 text-slate-300">
            {result.snippet}
          </p>
          <p className="mt-2 break-all text-[10px] text-slate-500">
            {result.publisher ? `${result.publisher} · ` : ''}
            {result.domain ?? 'Nguồn nội bộ'}
            {' · '}
            {result.publicationDate
              ? `Xuất bản ${result.publicationDate}`
              : 'Ngày xuất bản chưa được cung cấp'}
            {' · '}
            Truy xuất {new Date(result.retrievedAt).toLocaleString('vi-VN')}
            {result.countryCode ? ` · Quốc gia do người dùng cung cấp: ${result.countryCode}` : ''}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {result.url && (
              <a href={result.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] text-indigo-300 hover:underline">
                <ExternalLink className="h-3 w-3" /> Mở nguồn
              </a>
            )}
            <button type="button" onClick={onExpand} className="text-[10px] text-slate-300 hover:underline">
              {expanded ? 'Ẩn chi tiết' : 'Xem chi tiết & số liệu'}
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saved || !canWrite}
              className="text-[10px] text-emerald-200 hover:underline disabled:text-slate-500 disabled:no-underline"
            >
              {saved ? 'Đã lưu Source' : 'Lưu vào Source Management'}
            </button>
          </div>
          {expanded && (
            <div className="mt-3 space-y-1 rounded-lg border border-slate-800 bg-slate-950 p-3 text-[10px] text-slate-300">
              <p>Loại provenance: {result.origin}</p>
              <p>Provider result ID: {result.providerResultId ?? 'Provider không cung cấp ID'}</p>
              <p>Ngày xuất bản: {result.publicationDate ?? 'Không được cung cấp'}</p>
              <p className="whitespace-pre-wrap break-words">{result.snippet}</p>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function quadrantLabel(quadrant: SwotQuadrant): string {
  return QUADRANTS.find((item) => item.value === quadrant)?.label ?? quadrant;
}

function claimLabel(claimType: ResearchSuggestion['claimType']): string {
  const labels = {
    FACT: 'Nguồn nêu dữ kiện',
    INFERENCE: 'Suy luận từ nguồn',
    UNVERIFIED: 'Chưa đủ căn cứ',
  };
  return labels[claimType];
}
