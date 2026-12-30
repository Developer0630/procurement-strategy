import React, { useEffect, useState } from 'react';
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
import { procureFitApi } from '../../api/procurefit.api';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

type DimKey = 'leverage' | 'supplyRisk' | 'marketOpp' | 'priceVol';
type DeptScores = Record<DimKey, number>;

const DIMS: Array<{ key: DimKey; label: string }> = [
  { key: 'leverage', label: 'Đòn bẩy mua hàng' },
  { key: 'supplyRisk', label: 'Rủi ro nguồn cung' },
  { key: 'marketOpp', label: 'Cơ hội thị trường' },
  { key: 'priceVol', label: 'Biến động giá' },
];

export function SwotAlignmentTab({
  selectedCode,
  onConflictChange,
  onConflictCountChange,
  onPendingSwotChange,
}: {
  selectedCode: string;
  onConflictChange?: (hasNoConflict: boolean) => void;
  onConflictCountChange?: (count: number) => void;
  onPendingSwotChange?: (count: number) => void;
}) {
  const [finance, setFinance] = useState<DeptScores>({ leverage: 4, supplyRisk: 2, marketOpp: 3, priceVol: 5 });
  const [ops, setOps] = useState<DeptScores>({ leverage: 2, supplyRisk: 5, marketOpp: 2, priceVol: 3 });
  const [procurement, setProcurement] = useState<DeptScores>({ leverage: 3, supplyRisk: 4, marketOpp: 4, priceVol: 4 });
  const [result, setResult] = useState<any>(null);
  const [swotItems, setSwotItems] = useState<any[]>([]);
  const [generatingSwot, setGeneratingSwot] = useState(false);
  const [swotStatusFilter, setSwotStatusFilter] = useState<'ALL' | 'SUGGESTED' | 'ACCEPTED' | 'REJECTED'>('ALL');
  const [newSwotType, setNewSwotType] = useState<'STRENGTH' | 'WEAKNESS' | 'OPPORTUNITY' | 'THREAT'>('STRENGTH');
  const [newSwotText, setNewSwotText] = useState('');
  const [savingSwot, setSavingSwot] = useState(false);

  const handleUpdateSwotStatus = (id: string | number, status: 'ACCEPTED' | 'REJECTED') => {
    // Cập nhật lạc quan trên UI trước (hoặc đổi sang gọi API thật nếu procurefit.api.ts đã có)
    setSwotItems((prev) => {
      const next = prev.map((item) =>
        item.id === id ? { ...item, status } : item,
      );
      const pending = next.filter(
        (x: any) => String(x.status ?? 'SUGGESTED').toUpperCase() === 'SUGGESTED',
      ).length;
      onPendingSwotChange?.(pending);
      return next;
    });

    const api = procureFitApi as any;
    if (typeof api.updateSwotStatus === 'function') {
      api.updateSwotStatus(id, status).catch((err: any) => {
        console.error('Update SWOT status error:', err);
        loadSwot();
      });
    }
  };

  const handleAddManualSwot = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newSwotText.trim();
    if (!text) return;

    setSavingSwot(true);
    const payload = {
      itemCode: selectedCode,
      type: newSwotType,
      title: text,
      content: text,
      status: 'ACCEPTED',
    };

    const api = procureFitApi as any;
    if (typeof api.createSwot === 'function') {
      api
        .createSwot(payload)
        .then(() => {
          setNewSwotText('');
          loadSwot();
        })
        .catch((err: any) => console.error('Create SWOT error:', err))
        .finally(() => setSavingSwot(false));
    } else {
      // Fallback local nếu backend/api chưa khai báo hàm createSwot
      setSwotItems((prev) => [{ id: `local-${Date.now()}`, ...payload }, ...prev]);
      setNewSwotText('');
      setSavingSwot(false);
    }
  };
  const loadSwot = () => {
    procureFitApi
      .getSwot()
      .then((raw) => {
        const list = Array.isArray(raw) ? raw : ((raw as any)?.data ?? []);
        setSwotItems(list);
        const pending = list.filter(
          (x: any) => String(x.status ?? 'SUGGESTED').toUpperCase() === 'SUGGESTED',
        ).length;
        onPendingSwotChange?.(pending);
      })
      .catch((err) => console.warn('SWOT API error:', err));
  };
  // Chỉ tải SWOT khi đổi mặt hàng
  useEffect(() => {
    loadSwot();
  }, [selectedCode]);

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
      {/* 4 ô SWOT từ Backend */}
      {/* 4 ô SWOT từ Backend */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Ma trận SWOT — {selectedCode}
            </h3>
            <p className="text-xs text-slate-500">
              Dữ liệu từ <code>/api/v1/strategy/swot</code> ({swotItems.length} thẻ)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={swotStatusFilter}
              onChange={(e) => setSwotStatusFilter(e.target.value as any)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="SUGGESTED">Chờ duyệt (SUGGESTED)</option>
              <option value="ACCEPTED">Đã duyệt (ACCEPTED)</option>
              <option value="REJECTED">Đã từ chối (REJECTED)</option>
            </select>

            <button
              onClick={() => {
                setGeneratingSwot(true);
                procureFitApi
                  .generateSwot({ itemCode: selectedCode })
                  .then(() => loadSwot())
                  .catch((err) => console.error('Generate SWOT error:', err))
                  .finally(() => setGeneratingSwot(false));
              }}
              disabled={generatingSwot}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {generatingSwot ? 'Đang sinh SWOT...' : 'Sinh gợi ý SWOT'}
            </button>
          </div>
        </div>

        {/* Form thêm thẻ SWOT thủ công */}
        <form onSubmit={handleAddManualSwot} className="flex flex-wrap items-center gap-2">
          <select
            value={newSwotType}
            onChange={(e) => setNewSwotType(e.target.value as any)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="STRENGTH">Strength (Điểm mạnh)</option>
            <option value="WEAKNESS">Weakness (Điểm yếu)</option>
            <option value="OPPORTUNITY">Opportunity (Cơ hội)</option>
            <option value="THREAT">Threat (Thách thức)</option>
          </select>
          <input
            type="text"
            value={newSwotText}
            onChange={(e) => setNewSwotText(e.target.value)}
            placeholder="Nhập nội dung thẻ SWOT mới..."
            className="flex-1 min-w-[220px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={savingSwot || !newSwotText.trim()}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {savingSwot ? 'Đang lưu...' : '+ Thêm thẻ'}
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { key: 'STRENGTH', label: 'Strengths (Điểm mạnh)', tone: 'bg-emerald-50/70 border-emerald-200 text-emerald-800' },
            { key: 'WEAKNESS', label: 'Weaknesses (Điểm yếu)', tone: 'bg-amber-50/70 border-amber-200 text-amber-800' },
            { key: 'OPPORTUNITY', label: 'Opportunities (Cơ hội)', tone: 'bg-indigo-50/70 border-indigo-200 text-indigo-800' },
            { key: 'THREAT', label: 'Threats (Thách thức)', tone: 'bg-rose-50/70 border-rose-200 text-rose-800' },
          ].map((q) => {
            const matched = swotItems.filter((item) => {
              const matchType = String(item.type ?? item.category ?? item.quadrant ?? '')
                .toUpperCase()
                .startsWith(q.key.slice(0, 1));
              const status = String(item.status ?? 'SUGGESTED').toUpperCase();
              const matchStatus = swotStatusFilter === 'ALL' || status === swotStatusFilter;
              return matchType && matchStatus;
            });

            return (
              <div key={q.key} className={`rounded-xl border p-3.5 space-y-2 ${q.tone}`}>
                <div className="text-xs font-bold uppercase tracking-wide">
                  {q.label} ({matched.length})
                </div>
                {matched.length === 0 ? (
                  <p className="text-xs opacity-70">Chưa có thẻ phù hợp.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-slate-800">
                    {matched.map((m, idx) => {
                      const status = String(m.status ?? 'SUGGESTED').toUpperCase();
                      const statusStyle =
                        status === 'ACCEPTED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800';

                      return (
                        <li
                          key={m.id ?? idx}
                          className={`bg-white/90 rounded-lg px-2.5 py-2 border border-black/5 space-y-1.5 ${
                            status === 'REJECTED' ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="font-medium leading-snug">
                            {m.title ?? m.content ?? m.description}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${statusStyle}`}>
                              {status}
                            </span>
                            {m.id != null && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSwotStatus(m.id, 'ACCEPTED')}
                                  disabled={status === 'ACCEPTED'}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-40"
                                >
                                  Duyệt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSwotStatus(m.id, 'REJECTED')}
                                  disabled={status === 'REJECTED'}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-40"
                                >
                                  Từ chối
                                </button>
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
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