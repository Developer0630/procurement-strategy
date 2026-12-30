import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import { procureFitApi } from '../../api/procurefit.api';

export function StrategyGateTab({
  defaultItem,
  hasNoAlignmentConflict,
}: {
  defaultItem: { code: string; name: string; unitPrice: number; annualQty: number; leadTimeDays: number };
  hasNoAlignmentConflict: boolean;
}) {
  const [currentStock, setCurrentStock] = useState(11000);
  const [demandVolatility, setDemandVolatility] = useState('Medium');
  const [hasAcceptedSourcedOT, setHasAcceptedSourcedOT] = useState(true);
  const [inv, setInv] = useState<any>(null);
  const [gate, setGate] = useState<any>(null);
  const [options, setOptions] = useState<any[]>([]);
  const [recs, setRecs] = useState<any[]>([]);
  const [genRecs, setGenRecs] = useState(false);

  const loadStrategyData = () => {
    procureFitApi
      .getOptions()
      .then((raw) => setOptions(Array.isArray(raw) ? raw : ((raw as any)?.data ?? [])))
      .catch((err) => console.warn('Options API error:', err));
    procureFitApi
      .getRecommendations()
      .then((raw) => setRecs(Array.isArray(raw) ? raw : ((raw as any)?.data ?? [])))
      .catch((err) => console.warn('Recommendations API error:', err));
  };

  useEffect(() => {
    loadStrategyData();
  }, [defaultItem.code]);
  useEffect(() => {
    const t = setTimeout(() => {
      procureFitApi
        .inventoryCheck({
          annualQty: defaultItem.annualQty,
          leadTimeGlobalDays: defaultItem.leadTimeDays,
          currentStock,
        })
        .then(setInv)
        .catch((err) => console.error('Inventory API error:', err));

      procureFitApi
        .decisionGate({
          annualQty: defaultItem.annualQty,
          currentStock,
          unitPrice: defaultItem.unitPrice,
          leadTimeGlobalDays: defaultItem.leadTimeDays,
          demandVolatility,
          hasNoAlignmentConflict,
          hasAcceptedSourcedOT,
        })
        .then(setGate)
        .catch((err) => console.error('Decision Gate API error:', err));
    }, 150);
    return () => clearTimeout(t);
  }, [defaultItem, currentStock, demandVolatility, hasNoAlignmentConflict, hasAcceptedSourcedOT]);

  const badgeStyle =
    gate?.status === 'GO'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : gate?.status === 'HOLD'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-rose-50 text-rose-700 border-rose-200';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* ... giữ nguyên 2 card Kiểm tra tồn kho & Decision Gate Score hiện có ... */}
      </div>

      {/* Options & Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Phương án Sourcing (O/T) — {options.length}
          </h3>
          {options.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có phương án sourcing trong DB.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {options.slice(0, 6).map((opt, idx) => (
                <li key={opt.id ?? idx} className="rounded-xl border border-slate-200 p-3 bg-slate-50/60">
                  <div className="font-semibold text-slate-900">
                    {opt.name ?? opt.title ?? opt.strategy ?? `Option ${idx + 1}`}
                  </div>
                  {(opt.description ?? opt.rationale) && (
                    <p className="text-slate-600 mt-0.5">{opt.description ?? opt.rationale}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Đề xuất chiến lược ({recs.length})
            </h3>
            <button
              onClick={() => {
                setGenRecs(true);
                procureFitApi
                  .generateRecommendations({ itemCode: defaultItem.code })
                  .then(() => loadStrategyData())
                  .catch((err) => console.error('Generate recs error:', err))
                  .finally(() => setGenRecs(false));
              }}
              disabled={genRecs}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {genRecs ? 'Đang tạo...' : 'Sinh đề xuất'}
            </button>
          </div>
          {recs.length === 0 ? (
            <p className="text-xs text-slate-500">Nhấn "Sinh đề xuất" để tạo khuyến nghị từ backend.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {recs.slice(0, 6).map((rec, idx) => (
                <li key={rec.id ?? idx} className="rounded-xl border border-slate-200 p-3 bg-indigo-50/40">
                  <div className="font-semibold text-indigo-900">
                    {rec.title ?? rec.recommendedStrategy ?? rec.action ?? `Khuyến nghị ${idx + 1}`}
                  </div>
                  {(rec.summary ?? rec.reason ?? rec.description) && (
                    <p className="text-slate-700 mt-0.5">{rec.summary ?? rec.reason ?? rec.description}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Executive Brief (In / PDF) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Tờ trình tóm tắt 1 trang (Executive Brief)</h3>
            <p className="text-xs text-slate-500">Dùng nút In / PDF ở thanh header để xuất báo cáo</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${badgeStyle}`}>
            {gate ? `${gate.status} • ${gate.score}%` : 'Đang tính'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-slate-500">Mặt hàng mục tiêu</div>
            <div className="font-bold text-slate-900 mt-0.5">{defaultItem.name}</div>
            <div className="text-slate-500">{defaultItem.code} • LT {defaultItem.leadTimeDays} ngày</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-slate-500">Rủi ro tồn kho</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {inv ? (inv.isShort ? `Thiếu ${inv.gapDays} ngày` : 'An toàn') : '—'}
            </div>
            <div className="text-slate-500">Bao phủ: {inv?.daysCover ?? '—'} ngày</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-slate-500">Đồng thuận liên phòng ban</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {hasNoAlignmentConflict ? 'Đã đồng thuận' : 'Còn xung đột (Gap ≥ 2)'}
            </div>
            <div className="text-slate-500">{recs.length} đề xuất • {options.length} phương án</div>
          </div>
        </div>
      </div>
    </div>
  );
}