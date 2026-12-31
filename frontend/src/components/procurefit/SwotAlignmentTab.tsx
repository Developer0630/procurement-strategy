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
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { procureFitApi, type SwotAnalysis } from '../../api/procurefit.api';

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
  onConflictChange,
  onConflictCountChange,
}: {
  selectedCode: string;
  onConflictChange?: (hasNoConflict: boolean) => void;
  onConflictCountChange?: (count: number) => void;
}) {
  const [finance, setFinance] = useState<DeptScores>({ leverage: 4, supplyRisk: 2, marketOpp: 3, priceVol: 5 });
  const [ops, setOps] = useState<DeptScores>({ leverage: 2, supplyRisk: 5, marketOpp: 2, priceVol: 3 });
  const [procurement, setProcurement] = useState<DeptScores>({ leverage: 3, supplyRisk: 4, marketOpp: 4, priceVol: 4 });
  const [result, setResult] = useState<any>(null);
  const [swotAnalyses, setSwotAnalyses] = useState<SwotAnalysis[]>([]);
  const [swotError, setSwotError] = useState<string | null>(null);
  const [loadingSwot, setLoadingSwot] = useState(true);
  const [generatingSwot, setGeneratingSwot] = useState(false);
  const generatingSwotRef = useRef(false);

  const loadSwot = useCallback(async () => {
    setLoadingSwot(true);
    try {
      setSwotAnalyses(await procureFitApi.getSwot());
      setSwotError(null);
    } catch (error) {
      setSwotError(error instanceof Error ? error.message : 'Không thể tải SWOT đã lưu.');
      console.warn('SWOT API error:', error);
    } finally {
      setLoadingSwot(false);
    }
  }, []);

  const handleGenerateSwot = async () => {
    if (generatingSwotRef.current) return;

    generatingSwotRef.current = true;
    setGeneratingSwot(true);
    setSwotError(null);
    try {
      await procureFitApi.generateSwot();
      await loadSwot();
    } catch (error) {
      setSwotError(error instanceof Error ? error.message : 'Không thể tạo SWOT.');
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
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Ma trận SWOT — Toàn doanh nghiệp
            </h3>
            <p className="text-xs text-slate-500">
              Báo cáo đã lưu từ <code>/api/v1/strategy/swot</code> ({swotAnalyses.length})
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Trạng thái từng gợi ý chưa được lưu trong backend.
            </p>
          </div>

          <button
            onClick={handleGenerateSwot}
            disabled={generatingSwot}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {generatingSwot ? 'Đang sinh SWOT...' : 'Sinh gợi ý SWOT'}
          </button>
        </div>

        {swotError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {swotError}
          </p>
        )}
        {loadingSwot && swotAnalyses.length === 0 ? (
          <p className="text-sm text-slate-500">Đang tải báo cáo SWOT...</p>
        ) : swotAnalyses.length === 0 ? (
          !swotError && <p className="text-sm text-slate-500">Chưa có báo cáo SWOT doanh nghiệp đã lưu.</p>
        ) : (
          <div className="space-y-4">
            {swotAnalyses.map((analysis) => (
              <article key={analysis.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <header className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">{analysis.title}</h4>
                  <span className="text-xs text-slate-500">{analysis.period}</span>
                </header>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {SWOT_SECTIONS.map((section) => {
                    const points = analysis[section.key];
                    return (
                      <section key={section.key} className={`rounded-xl border p-3.5 space-y-2 ${section.tone}`}>
                        <h5 className="text-xs font-bold uppercase tracking-wide">
                          {section.label} ({points.length})
                        </h5>
                        {points.length === 0 ? (
                          <p className="text-xs opacity-70">Chưa có nội dung.</p>
                        ) : (
                          <ul className="list-disc space-y-1 pl-4 text-xs text-slate-800">
                            {points.map((point, index) => <li key={`${section.key}-${index}`}>{point}</li>)}
                          </ul>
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
    </div>
  );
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