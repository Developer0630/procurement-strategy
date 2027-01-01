import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Radar } from 'react-chartjs-2';
import { AlertTriangle, CheckCircle2, Plus, Archive, ExternalLink } from 'lucide-react';
import type { FormEvent } from 'react';
import { ResearchSection } from './ResearchSection';
import {
  procureFitApi,
  type SwotAnalysis,
  type SwotEvidence,
  type SwotFactor,
  type SwotQuadrant,
  type SwotScope,
  type SwotSource,
  type SwotSourceType,
} from '../../api/procurefit.api';
import type { ProcureFitItem } from '../../api/procurefit-data';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

type DimKey = 'leverage' | 'supplyRisk' | 'marketOpp' | 'priceVol';
type DeptScores = Record<DimKey, number>;

const DIMS: Array<{ key: DimKey; label: string }> = [
  { key: 'leverage', label: 'Đòn bẩy mua hàng' },
  { key: 'supplyRisk', label: 'Rủi ro nguồn cung' },
  { key: 'marketOpp', label: 'Cơ hội thị trường' },
  { key: 'priceVol', label: 'Biến động giá' },
];

const SWOT_SECTIONS = [
  { key: 'strengths', label: 'Strengths (Điểm mạnh)', tone: 'bg-emerald-50/70 border-emerald-200 text-emerald-800' },
  { key: 'weaknesses', label: 'Weaknesses (Điểm yếu)', tone: 'bg-amber-50/70 border-amber-200 text-amber-800' },
  { key: 'opportunities', label: 'Opportunities (Cơ hội)', tone: 'bg-indigo-50/70 border-indigo-200 text-indigo-800' },
  { key: 'threats', label: 'Threats (Thách thức)', tone: 'bg-rose-50/70 border-rose-200 text-rose-800' },
] as const;

export function SwotAlignmentTab({
  selectedCode,
  selectedItem,
  period,
  onConflictChange,
  onConflictCountChange,
}: {
  selectedCode: string;
  selectedItem?: ProcureFitItem;
  period: string;
  onConflictChange?: (hasNoConflict: boolean) => void;
  onConflictCountChange?: (count: number) => void;
}) {
  const [finance, setFinance] = useState<DeptScores>({ leverage: 4, supplyRisk: 2, marketOpp: 3, priceVol: 5 });
  const [ops, setOps] = useState<DeptScores>({ leverage: 2, supplyRisk: 5, marketOpp: 2, priceVol: 3 });
  const [procurement, setProcurement] = useState<DeptScores>({ leverage: 3, supplyRisk: 4, marketOpp: 4, priceVol: 4 });
  const [result, setResult] = useState<any>(null);
  const [swotScope, setSwotScope] = useState<SwotScope>('COMPANY_WIDE');
  const currentReportKey = JSON.stringify([
    swotScope,
    period,
    swotScope === 'PRODUCT' ? selectedItem?.id ?? null : null,
  ]);
  const [swotReportState, setSwotReportState] = useState<{
    queryKey: string;
    reports: SwotAnalysis[];
  }>({ queryKey: currentReportKey, reports: [] });
  const swotAnalyses = swotReportState.queryKey === currentReportKey
    ? swotReportState.reports
    : [];
  const [swotError, setSwotError] = useState<string | null>(null);
  const [loadingSwot, setLoadingSwot] = useState(true);
  const [generatingSwot, setGeneratingSwot] = useState(false);
  const generatingSwotRef = useRef(false);
  const swotRequestId = useRef(0);
  const reportKeyRef = useRef(currentReportKey);
  reportKeyRef.current = currentReportKey;
  const [sources, setSources] = useState<SwotSource[]>([]);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [loadingSources, setLoadingSources] = useState(false);
  const [sourceType, setSourceType] = useState<SwotSourceType>('INTERNAL_DOCUMENT');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourcePublisher, setSourcePublisher] = useState('');
  const [sourceReference, setSourceReference] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourcePublicationDate, setSourcePublicationDate] = useState('');
  const [expandedFactorId, setExpandedFactorId] = useState<string | null>(null);
  const [evidenceByFactor, setEvidenceByFactor] = useState<Record<string, SwotEvidence[]>>({});
  const [sourceByFactor, setSourceByFactor] = useState<Record<string, string>>({});
  const [excerptByFactor, setExcerptByFactor] = useState<Record<string, string>>({});
  const [locatorByFactor, setLocatorByFactor] = useState<Record<string, string>>({});
  const [sourceEvidence, setSourceEvidence] = useState<Record<string, SwotEvidence[]>>({});
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);

  const loadSwot = useCallback(async () => {
    const requestId = ++swotRequestId.current;
    const requestReportKey = JSON.stringify([
      swotScope,
      period,
      swotScope === 'PRODUCT' ? selectedItem?.id ?? null : null,
    ]);
    setSwotReportState({ queryKey: requestReportKey, reports: [] });
    setSwotError(null);
    if (!period || (swotScope === 'PRODUCT' && !selectedItem?.id)) {
      setLoadingSwot(false);
      return;
    }
    setLoadingSwot(true);
    try {
      const reports = await procureFitApi.getSwotReports(
        swotScope,
        period,
        swotScope === 'PRODUCT' ? selectedItem?.id ?? undefined : undefined,
      );
      if (
        requestId === swotRequestId.current &&
        reportKeyRef.current === requestReportKey
      ) {
        setSwotReportState({ queryKey: requestReportKey, reports });
      }
    } catch (error) {
      if (requestId === swotRequestId.current) {
        setSwotError(error instanceof Error ? error.message : 'Không thể tải SWOT đã lưu.');
      }
      console.warn('SWOT API error:', error);
    } finally {
      if (requestId === swotRequestId.current) setLoadingSwot(false);
    }
  }, [period, selectedItem?.id, swotScope]);

  const loadSources = useCallback(async () => {
    setLoadingSources(true);
    try {
      setSources(await procureFitApi.getSources());
      setSourceError(null);
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Không thể tải nguồn.');
    } finally {
      setLoadingSources(false);
    }
  }, []);

  const handleGenerateSwot = async () => {
    if (generatingSwotRef.current) return;
    if (!period || (swotScope === 'PRODUCT' && !selectedItem?.id)) return;
    const requestReportKey = currentReportKey;

    generatingSwotRef.current = true;
    setGeneratingSwot(true);
    setSwotError(null);
    try {
      await procureFitApi.generateSwot({
        title: swotScope === 'PRODUCT'
          ? `Phân tích SWOT sản phẩm ${selectedItem?.code ?? ''}`
          : 'Phân tích SWOT toàn doanh nghiệp',
        scope: swotScope,
        period,
        ...(swotScope === 'PRODUCT' && selectedItem?.id ? { itemId: selectedItem.id } : {}),
      });
      if (reportKeyRef.current === requestReportKey) await loadSwot();
    } catch (error) {
      if (reportKeyRef.current === requestReportKey) {
        setSwotError(error instanceof Error ? error.message : 'Không thể tạo SWOT.');
      }
      console.error('Generate SWOT error:', error);
    } finally {
      generatingSwotRef.current = false;
      setGeneratingSwot(false);
    }
  };

  // Company-wide SWOT does not depend on the selected item.
  useEffect(() => {
    void loadSwot();
  }, [loadSwot]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  useEffect(() => {
    setEvidenceByFactor({});
    setExpandedFactorId(null);
    setSourceEvidence({});
    setExpandedSourceId(null);
  }, [period, selectedItem?.id, swotScope]);

  const handleCreateSource = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sourceTitle.trim()) return;
    setSourceError(null);
    try {
      await procureFitApi.createSource({
        sourceType,
        title: sourceTitle.trim(),
        ...(sourcePublisher.trim() ? { publisher: sourcePublisher.trim() } : {}),
        ...(sourceReference.trim() ? { referenceCode: sourceReference.trim() } : {}),
        ...(sourceUrl.trim() ? { url: sourceUrl.trim() } : {}),
        ...(sourcePublicationDate ? { publicationDate: sourcePublicationDate } : {}),
      });
      setSourceTitle('');
      setSourcePublisher('');
      setSourceReference('');
      setSourceUrl('');
      setSourcePublicationDate('');
      await loadSources();
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Không thể lưu nguồn.');
    }
  };

  const handleArchiveSource = async (sourceId: string) => {
    setSourceError(null);
    try {
      await procureFitApi.archiveSource(sourceId);
      await loadSources();
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Không thể archive nguồn.');
    }
  };

  const handleToggleFactorEvidence = async (factor: SwotFactor) => {
    if (expandedFactorId === factor.id) {
      setExpandedFactorId(null);
      return;
    }
    setExpandedFactorId(factor.id);
    if (evidenceByFactor[factor.id]) return;
    try {
      const evidence = await procureFitApi.getFactorEvidence(factor.id);
      setEvidenceByFactor((current) => ({ ...current, [factor.id]: evidence }));
    } catch (error) {
      setSwotError(error instanceof Error ? error.message : 'Không thể tải evidence.');
    }
  };

  const handleLinkEvidence = async (factorId: string) => {
    const sourceId = sourceByFactor[factorId];
    const excerpt = excerptByFactor[factorId]?.trim();
    if (!sourceId || !excerpt) return;
    try {
      const evidence = await procureFitApi.linkFactorEvidence(factorId, {
        sourceId,
        excerpt,
        ...(locatorByFactor[factorId]?.trim()
          ? { locator: locatorByFactor[factorId].trim() }
          : {}),
      });
      setEvidenceByFactor((current) => {
        const existing = current[factorId] ?? [];
        return {
          ...current,
          [factorId]: existing.some((record) => record.id === evidence.id)
            ? existing
            : [...existing, evidence],
        };
      });
      setExcerptByFactor((current) => ({ ...current, [factorId]: '' }));
      setLocatorByFactor((current) => ({ ...current, [factorId]: '' }));
      setSwotReportState((current) => current.queryKey !== currentReportKey
        ? current
        : {
            ...current,
            reports: current.reports.map((report) => ({
              ...report,
              factors: report.factors?.map((factor) =>
                factor.id === factorId
                  ? {
                      ...factor,
                      evidence: [...(factor.evidence ?? []), evidence].filter(
                        (record, index, records) =>
                          records.findIndex((candidate) => candidate.id === record.id) === index,
                      ),
                    }
                  : factor,
              ),
            })),
          });
    } catch (error) {
      setSwotError(error instanceof Error ? error.message : 'Không thể liên kết evidence.');
    }
  };

  const handleToggleSourceEvidence = async (sourceId: string) => {
    if (expandedSourceId === sourceId) {
      setExpandedSourceId(null);
      return;
    }
    setExpandedSourceId(sourceId);
    if (sourceEvidence[sourceId]) return;
    try {
      const evidence = await procureFitApi.getSourceEvidence(sourceId);
      setSourceEvidence((current) => ({ ...current, [sourceId]: evidence }));
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : 'Không thể truy xuất evidence của nguồn.');
    }
  };

  // Chỉ tính Alignment Gap khi đổi điểm slider
  useEffect(() => {
    const timer = setTimeout(() => {
      procureFitApi
        .alignmentGap({ finance, ops, procurement })
        .then((res) => {
          setResult(res);
          onConflictChange?.(res.conflictCount === 0);
          onConflictCountChange?.(res.conflictCount);
        })
        .catch((err) => console.error('Alignment Gap API error:', err));
    }, 150);
    return () => clearTimeout(timer);
  }, [finance, ops, procurement, onConflictChange, onConflictCountChange]);

  const radarData = {
    labels: DIMS.map((d) => d.label),
    datasets: [
      {
        label: 'Finance',
        data: DIMS.map((d) => finance[d.key]),
        backgroundColor: 'rgba(79, 70, 229, 0.12)',
        borderColor: '#4f46e5',
        borderWidth: 2,
      },
      {
        label: 'Operations',
        data: DIMS.map((d) => ops[d.key]),
        backgroundColor: 'rgba(225, 29, 72, 0.12)',
        borderColor: '#e11d48',
        borderWidth: 2,
      },
      {
        label: 'Procurement',
        data: DIMS.map((d) => procurement[d.key]),
        backgroundColor: 'rgba(5, 150, 105, 0.12)',
        borderColor: '#059669',
        borderWidth: 2,
      },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Chấm điểm Alignment Gap — {selectedCode}
              </h2>
              <p className="text-xs text-slate-500">
                Thang điểm 1–5. Chênh lệch giữa max và min ≥ 2 sẽ bị gắn cờ xung đột.
              </p>
            </div>
            {result && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  result.conflictCount > 0
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {result.conflictCount > 0 ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" /> {result.conflictCount} xung đột (Spread TB: {result.avgSpread})
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Đồng thuận (Spread TB: {result.avgSpread})
                  </>
                )}
              </span>
            )}
            
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <DeptCard title="Finance" color="text-indigo-700" scores={finance} onChange={setFinance} />
            <DeptCard title="Operations" color="text-rose-600" scores={ops} onChange={setOps} />
            <DeptCard title="Procurement" color="text-emerald-700" scores={procurement} onChange={setProcurement} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
          <h3 className="text-sm font-bold text-slate-900 mb-2">Biểu đồ Radar đối chiếu</h3>
          <div className="h-72 relative flex-1">
            <Radar
              data={radarData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } },
              }}
            />
          </div>
        </div>
      </div>

      {result && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Chi tiết độ lệch theo tiêu chí</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Tiêu chí</th>
                  <th className="py-2 px-3 text-center">Trung bình</th>
                  <th className="py-2 px-3 text-center">Spread (Max−Min)</th>
                  <th className="py-2 pl-3 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.details.map((row: any) => {
                  const meta = DIMS.find((d) => d.key === row.dimension);
                  return (
                    <tr key={row.dimension}>
                      <td className="py-2.5 pr-3 font-medium text-slate-800">{meta?.label ?? row.dimension}</td>
                      <td className="py-2.5 px-3 text-center">{row.avg}</td>
                      <td className="py-2.5 px-3 text-center font-semibold">{row.spread}</td>
                      <td className="py-2.5 pl-3 text-right">
                        {row.isConflict ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            Cần họp thống nhất
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Ổn định
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ResearchSection
        scope={swotScope}
        itemId={swotScope === 'PRODUCT' ? selectedItem?.id ?? undefined : undefined}
        itemLabel={
          selectedItem?.code && selectedItem.name
            ? `${selectedItem.code} — ${selectedItem.name}`
            : undefined
        }
        period={period}
        onSourcesChanged={() => void loadSources()}
        onSwotImported={() => void loadSwot()}
      />

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              SWOT — {swotScope === 'COMPANY_WIDE' ? 'Toàn doanh nghiệp' : 'Sản phẩm'}
            </h3>
            <p className="text-xs text-slate-500">
              Phiên bản được lưu riêng theo phạm vi và kỳ forecast đang chọn.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-600">
              Phạm vi
              <select
                className="ml-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                value={swotScope}
                onChange={(event) => setSwotScope(event.target.value as SwotScope)}
              >
                <option value="COMPANY_WIDE">Toàn doanh nghiệp</option>
                <option value="PRODUCT">Theo sản phẩm</option>
              </select>
            </label>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
              Kỳ forecast: {period || 'Chưa chọn'}
            </span>
            <button
              onClick={handleGenerateSwot}
              disabled={generatingSwot || !period || (swotScope === 'PRODUCT' && !selectedItem?.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {generatingSwot ? 'Đang sinh SWOT...' : 'Tạo phiên bản SWOT'}
            </button>
          </div>
        </div>

        {swotScope === 'PRODUCT' && (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {selectedItem?.id
              ? <>Sản phẩm: <strong>{selectedItem.code} — {selectedItem.name}</strong> ({selectedItem.id})</>
              : 'Chọn một sản phẩm hợp lệ trước khi tạo hoặc tải SWOT sản phẩm.'}
          </div>
        )}
        {!period && (
          <p role="status" className="text-xs text-amber-700">Chọn kỳ Spend Forecast ở đầu trang để xem hoặc tạo báo cáo.</p>
        )}
        {swotError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {swotError}
          </p>
        )}
        {loadingSwot && swotAnalyses.length === 0 ? (
          <p className="text-sm text-slate-500">Đang tải báo cáo SWOT...</p>
        ) : swotAnalyses.length === 0 ? (
          !swotError && <p className="text-sm text-slate-500">Chưa có phiên bản SWOT cho phạm vi và kỳ này.</p>
        ) : (
          <div className="space-y-4">
            {swotAnalyses.map((analysis) => (
              <article key={analysis.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <header className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">{analysis.title}</h4>
                    {analysis.scope === 'PRODUCT' && analysis.item && (
                      <p className="mt-1 text-xs text-slate-500">
                        {analysis.item.code} — {analysis.item.name}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-slate-500">
                    {analysis.period} · {new Date(analysis.createdAt).toLocaleString('vi-VN')}
                  </span>
                </header>
                {describeForecastSnapshot(analysis) && (
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                    {describeForecastSnapshot(analysis)}
                  </p>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {SWOT_SECTIONS.map((section) => {
                    const quadrant = section.key.toUpperCase() as SwotQuadrant;
                    const persistedFactors = analysis.factors?.filter(
                      (factor) => factor.quadrant === quadrant,
                    ) ?? [];
                    const factors: Array<SwotFactor & { isLegacyArray: boolean }> =
                      persistedFactors.length > 0
                        ? persistedFactors.map((factor) => ({ ...factor, isLegacyArray: false }))
                        : analysis[section.key].map((content, index) => ({
                            id: '',
                            quadrant,
                            content,
                            sortOrder: index,
                            origin: 'LEGACY_UNATTRIBUTED',
                            isLegacyArray: true,
                          }));
                    return (
                      <section key={section.key} className={`rounded-xl border p-3.5 space-y-2 ${section.tone}`}>
                        <h5 className="text-xs font-bold uppercase tracking-wide">
                          {section.label} ({factors.length})
                        </h5>
                        {factors.length === 0 ? (
                          <p className="text-xs opacity-70">Chưa có nội dung.</p>
                        ) : (
                          <div className="space-y-2">
                            {factors.map((factor, index) => {
                              const evidence = evidenceByFactor[factor.id] ?? factor.evidence ?? [];
                              const expanded = expandedFactorId === factor.id;
                              return (
                                <div key={factor.id || `${section.key}-${index}`} className="rounded-lg bg-white/80 p-2.5">
                                  <p className="text-xs text-slate-800">{factor.content}</p>
                                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="text-slate-500">
                                      {factor.origin === 'LEGACY_UNATTRIBUTED'
                                        ? 'Dữ liệu lịch sử, không suy diễn nguồn gốc'
                                        : factor.origin === 'USER_ENTERED' ? 'Người dùng nhập' : 'Sinh theo quy tắc'}
                                    </span>
                                    {factor.isLegacyArray || !factor.id ? (
                                      <span className="text-slate-500">Chưa có factor record để gắn evidence.</span>
                                    ) : (
                                      <>
                                        <span className={evidence.length > 0 ? 'font-semibold text-indigo-700' : 'text-slate-500'}>
                                          {evidence.length > 0 ? `LINKED (${evidence.length})` : 'NONE'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => void handleToggleFactorEvidence(factor)}
                                          className="font-medium text-indigo-700 hover:underline"
                                        >
                                          {expanded ? 'Đóng evidence' : 'Quản lý evidence'}
                                        </button>
                                      </>
                                    )}
                                  </div>
                                  {expanded && (
                                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                                      <p className="text-[11px] text-slate-500">
                                        LINKED chỉ biểu thị có liên kết nguồn, không phải xác minh nội dung.
                                      </p>
                                      {evidence.map((record) => (
                                        <div key={record.id} className="rounded bg-slate-50 p-2 text-xs">
                                          <strong>{record.source?.title ?? sources.find((source) => source.id === record.sourceId)?.title ?? 'Nguồn đã liên kết'}</strong>
                                          <p className="mt-1 text-slate-700">{record.excerpt}</p>
                                          {record.locator && <p className="text-slate-500">Vị trí: {record.locator}</p>}
                                        </div>
                                      ))}
                                      <div className="grid grid-cols-1 gap-2">
                                        <select
                                          aria-label="Chọn nguồn evidence"
                                          value={sourceByFactor[factor.id] ?? ''}
                                          onChange={(event) => setSourceByFactor((current) => ({
                                            ...current,
                                            [factor.id]: event.target.value,
                                          }))}
                                          className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                                        >
                                          <option value="">Chọn nguồn đã lưu</option>
                                          {sources.map((source) => (
                                            <option key={source.id} value={source.id}>{source.title}</option>
                                          ))}
                                        </select>
                                        <textarea
                                          aria-label="Trích đoạn evidence"
                                          value={excerptByFactor[factor.id] ?? ''}
                                          onChange={(event) => setExcerptByFactor((current) => ({
                                            ...current,
                                            [factor.id]: event.target.value,
                                          }))}
                                          placeholder="Trích đoạn hỗ trợ nhận định"
                                          rows={2}
                                          className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                                        />
                                        <div className="flex gap-2">
                                          <input
                                            aria-label="Locator evidence"
                                            value={locatorByFactor[factor.id] ?? ''}
                                            onChange={(event) => setLocatorByFactor((current) => ({
                                              ...current,
                                              [factor.id]: event.target.value,
                                            }))}
                                            placeholder="Trang / mục / đoạn (không bắt buộc)"
                                            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => void handleLinkEvidence(factor.id)}
                                            disabled={!sourceByFactor[factor.id] || !excerptByFactor[factor.id]?.trim()}
                                            className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                                          >
                                            Liên kết
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
                {analysis.notes && <p className="text-xs text-slate-600">{analysis.notes}</p>}
              </article>
            ))}
          </div>
        )}
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <header>
          <h3 className="text-sm font-bold text-slate-900">Source Management</h3>
          <p className="mt-1 text-xs text-slate-500">
            Lưu metadata nguồn; hệ thống không tự tải website hoặc đánh dấu nguồn đã xác minh.
          </p>
        </header>
        {sourceError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{sourceError}</p>
        )}
        <form onSubmit={(event) => void handleCreateSource(event)} className="grid grid-cols-1 gap-2 md:grid-cols-3">
          <select
            aria-label="Loại nguồn"
            value={sourceType}
            onChange={(event) => setSourceType(event.target.value as SwotSourceType)}
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          >
            <option value="INTERNAL_DOCUMENT">Tài liệu nội bộ</option>
            <option value="MARKET_REPORT">Báo cáo thị trường</option>
            <option value="WEBSITE">Website</option>
            <option value="SUPPLIER_REPORT">Báo cáo nhà cung cấp</option>
            <option value="EXTERNAL_RESEARCH">Nghiên cứu bên ngoài</option>
            <option value="OTHER">Khác</option>
          </select>
          <input
            aria-label="Tên nguồn"
            required
            maxLength={200}
            value={sourceTitle}
            onChange={(event) => setSourceTitle(event.target.value)}
            placeholder="Tên nguồn"
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          />
          <input
            aria-label="Nhà xuất bản"
            maxLength={255}
            value={sourcePublisher}
            onChange={(event) => setSourcePublisher(event.target.value)}
            placeholder="Publisher / đơn vị phát hành"
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          />
          <input
            aria-label="Mã tham chiếu"
            maxLength={120}
            value={sourceReference}
            onChange={(event) => setSourceReference(event.target.value)}
            placeholder="Mã tài liệu / reference"
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          />
          <input
            aria-label="URL nguồn"
            type="url"
            maxLength={2048}
            required={sourceType === 'WEBSITE'}
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
            placeholder={sourceType === 'WEBSITE' ? 'https://...' : 'URL (nếu có)'}
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          />
          <input
            aria-label="Ngày xuất bản"
            type="date"
            value={sourcePublicationDate}
            onChange={(event) => setSourcePublicationDate(event.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={loadingSources}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-50 md:col-span-3 md:justify-self-start"
          >
            <Plus className="h-3.5 w-3.5" /> Lưu metadata nguồn
          </button>
        </form>
        {loadingSources ? (
          <p className="text-xs text-slate-500">Đang tải nguồn...</p>
        ) : sources.length === 0 ? (
          <p className="text-xs text-slate-500">Chưa có nguồn đang hoạt động.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {sources.map((source) => (
              <article key={source.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-slate-900">{source.title}</h4>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {sourceTypeLabel(source.sourceType)}
                      {source.publisher ? ` · ${source.publisher}` : ''}
                      {source.publicationDate ? ` · ${source.publicationDate}` : ''}
                      {source.referenceCode ? ` · ${source.referenceCode}` : ''}
                    </p>
                    {source.url && (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 break-all text-[11px] text-indigo-700 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" /> {source.url}
                      </a>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleSourceEvidence(source.id)}
                      className="text-[11px] font-medium text-indigo-700 hover:underline"
                    >
                      {expandedSourceId === source.id ? 'Đóng liên kết' : 'Xem nhận định đã liên kết'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleArchiveSource(source.id)}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-700"
                    >
                      <Archive className="h-3 w-3" /> Archive
                    </button>
                  </div>
                </div>
                {expandedSourceId === source.id && (
                  <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-2.5">
                    {(sourceEvidence[source.id] ?? []).length === 0 ? (
                      <p className="text-[11px] text-slate-500">Chưa có nhận định SWOT liên kết.</p>
                    ) : (
                      sourceEvidence[source.id].map((record) => (
                        <div key={record.id} className="text-xs">
                          <p className="font-medium text-slate-800">
                            {record.factor?.swotAnalysis?.title ?? 'Nhận định SWOT'}
                          </p>
                          <p className="text-slate-600">{record.factor?.content ?? record.excerpt}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">Trích đoạn: {record.excerpt}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function sourceTypeLabel(sourceType: SwotSourceType): string {
  const labels: Record<SwotSourceType, string> = {
    INTERNAL_DOCUMENT: 'Tài liệu nội bộ',
    MARKET_REPORT: 'Báo cáo thị trường',
    WEBSITE: 'Website',
    SUPPLIER_REPORT: 'Báo cáo nhà cung cấp',
    EXTERNAL_RESEARCH: 'Nghiên cứu bên ngoài',
    OTHER: 'Khác',
  };
  return labels[sourceType];
}

function describeForecastSnapshot(analysis: SwotAnalysis): string | null {
  const snapshot = analysis.metricsSnapshot;
  if (!snapshot) return null;
  const status = snapshot.forecastStatus;
  const recordCount = snapshot.forecastRecordCount;
  const countSuffix = typeof recordCount === 'number'
    ? ` (${recordCount} dòng)`
    : '';
  const descriptions: Record<string, string> = {
    SINGLE_UNLINKED: 'Forecast đúng sản phẩm/kỳ, chưa gắn supplier; số liệu chỉ phản ánh dòng forecast này.',
    COMPLETE: 'Forecast company-wide đủ item và cùng currency; tổng hợp theo các item trong kỳ.',
    MULTIPLE_UNAGGREGATED: 'Có nhiều forecast cho cùng item/kỳ; không tổng hợp định lượng.',
    SUPPLIER_LINKED_UNDEFINED: 'Forecast có supplierId nhưng ý nghĩa phân bổ chưa được xác nhận; không tổng hợp định lượng.',
    MISSING: 'Không có forecast cho kỳ đã chọn.',
    INCOMPLETE: 'Dữ liệu forecast company-wide chưa bao phủ đầy đủ item.',
    MIXED_OR_MISSING_CURRENCY: 'Không thể tổng hợp do currency thiếu hoặc không đồng nhất.',
    INVALID_VALUES: 'Không thể tổng hợp do giá trị forecast không hợp lệ.',
  };
  return typeof status === 'string'
    ? `${descriptions[status] ?? `Trạng thái forecast: ${status}`}${countSuffix}`
    : null;
}

function DeptCard({
  title,
  color,
  scores,
  onChange,
}: {
  title: string;
  color: string;
  scores: DeptScores;
  onChange: (next: DeptScores) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
      <div className={`text-xs font-bold uppercase tracking-wide ${color}`}>{title}</div>
      {DIMS.map((d) => (
        <label key={d.key} className="block space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-600">{d.label}</span>
            <span className="font-bold text-slate-900">{scores[d.key]}</span>
          </div>
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={scores[d.key]}
            onChange={(e) => onChange({ ...scores, [d.key]: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
        </label>
      ))}
    </div>
  );
}