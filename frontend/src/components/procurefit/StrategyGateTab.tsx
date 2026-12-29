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
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Kiểm tra tồn kho & Đầu vào Gate</h2>
          <p className="text-xs text-slate-500">{defaultItem.name} ({defaultItem.code})</p>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-slate-600">Tồn kho hiện tại</span>
          <input
            type="number"
            value={currentStock}
            onChange={(e) => setCurrentStock(Number(e.target.value) || 0)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="text-slate-600">Biến động nhu cầu</span>
          <select
            value={demandVolatility}
            onChange={(e) => setDemandVolatility(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="Low">Low (Thấp)</option>
            <option value="Medium">Medium (Trung bình)</option>
            <option value="High">High (Cao)</option>
            <option value="Unknown">Unknown (Chưa rõ)</option>
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={hasAcceptedSourcedOT}
            onChange={(e) => setHasAcceptedSourcedOT(e.target.checked)}
            className="accent-indigo-600"
          />
          Đã duyệt nguồn O/T (Sourcing Options)
        </label>

        {inv && (
          <div className={`rounded-xl border p-3.5 text-xs space-y-1 ${inv.isShort ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
            <div className="font-bold flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              {inv.isShort ? `Thiếu hụt ${inv.gapDays} ngày tồn kho` : 'Tồn kho đủ bao phủ Lead Time'}
            </div>
            <div>Tiêu thụ TB: <strong>{inv.daily} / ngày</strong> • Nhu cầu trong LT: <strong>{inv.ltDemand.toLocaleString('vi-VN')}</strong></div>
            <div>Số ngày tồn kho: <strong>{inv.daysCover} ngày</strong> (LT: {defaultItem.leadTimeDays} ngày)</div>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Decision Gate Score</h2>
            <p className="text-xs text-slate-500">≥ 80%: GO • 50–79%: HOLD • &lt; 50%: ESCALATE</p>
          </div>
          {gate && (
            <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-sm font-bold ${badgeStyle}`}>
              <span>{gate.status}</span>
              <span>•</span>
              <span>{gate.score}%</span>
            </div>
          )}
        </div>

        {gate && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {gate.checks.map((c: any) => (
              <div key={c.label} className="flex items-center justify-between px-4 py-3 text-sm bg-white">
                <div className="flex items-center gap-2">
                  {c.pass ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500" />
                  )}
                  <span className="font-medium text-slate-800">{c.label}</span>
                </div>
                <span className="text-xs font-semibold text-slate-500">Trọng số: {c.weight}%</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}