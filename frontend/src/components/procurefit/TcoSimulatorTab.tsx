import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { procureFitApi } from '../../api/procurefit.api';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const fmtB = (n: number) => `${(n / 1e9).toFixed(2)} tỷ`;
const fmtM = (n: number) => `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;

export function TcoSimulatorTab({
  defaultItem,
}: {
  defaultItem: { code: string; name: string; unitPrice: number; annualQty: number; leadTimeDays: number };
}) {
  const [form, setForm] = useState({
    annualQty: defaultItem.annualQty,
    unitPrice: defaultItem.unitPrice,
    localDeltaPct: 4,
    localSharePct: 30,
    holdRatePct: 18,
    leadTimeGlobalDays: defaultItem.leadTimeDays,
    leadTimeLocalDays: 7,
    safetyStockADays: 20,
    safetyStockBDays: 12,
    adminPerSupplier: 35_000_000,
    probA: 0.25,
    daysA: 10,
    probB: 0.08,
    daysB: 4,
    downtimePerDay: 85_000_000,
    swQa: 60_000_000,
    swTrial: 40_000_000,
    swAudit: 25_000_000,
  });
  const [res, setRes] = useState<any>(null);
  const [showAdvanced, setShowAdvanced] = useState(true);

  const totalSwitchingCost = form.swQa + form.swTrial + form.swAudit;

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      annualQty: defaultItem.annualQty,
      unitPrice: defaultItem.unitPrice,
      leadTimeGlobalDays: defaultItem.leadTimeDays,
    }));
  }, [defaultItem]);

  useEffect(() => {
    const t = setTimeout(() => {
      procureFitApi
        .simulateTco(form)
        .then(setRes)
        .catch((err) => console.error('TCO API error:', err));
    }, 180);
    return () => clearTimeout(t);
  }, [form]);

  const setNum = (k: keyof typeof form, v: string) =>
    setForm((prev) => ({ ...prev, [k]: Number(v) || 0 }));

  const chartData = res
    ? {
        labels: ['Kịch bản A (Single Global)', 'Kịch bản B (Dual/Hybrid)'],
        datasets: [
          { label: 'Mua hàng', data: [res.scenarioA.purchaseA, res.scenarioB.purchaseB], backgroundColor: '#4f46e5' },
          { label: 'Tồn kho', data: [res.scenarioA.holdingA, res.scenarioB.holdingB], backgroundColor: '#0ea5e9' },
          { label: 'Quản trị NCC', data: [res.scenarioA.adminA, res.scenarioB.adminB], backgroundColor: '#f59e0b' },
          { label: 'Rủi ro gián đoạn', data: [res.scenarioA.riskA, res.scenarioB.riskB], backgroundColor: '#e11d48' },
        ],
      }
    : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Tham số mô phỏng TCO</h2>
            <p className="text-xs text-slate-500">{defaultItem.name} ({defaultItem.code})</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <NumField label="Sản lượng / năm" val={form.annualQty} onChange={(v) => setNum('annualQty', v)} />
            <NumField label="Đơn giá (đ)" val={form.unitPrice} onChange={(v) => setNum('unitPrice', v)} />
            <NumField label="Tỷ trọng Local (%)" val={form.localSharePct} onChange={(v) => setNum('localSharePct', v)} />
            <NumField label="Chênh giá Local (%)" val={form.localDeltaPct} onChange={(v) => setNum('localDeltaPct', v)} />
            <NumField label="LT Global (ngày)" val={form.leadTimeGlobalDays} onChange={(v) => setNum('leadTimeGlobalDays', v)} />
            <NumField label="LT Local (ngày)" val={form.leadTimeLocalDays} onChange={(v) => setNum('leadTimeLocalDays', v)} />
            <NumField label="Xác suất đứt hàng A" val={form.probA} step="0.01" onChange={(v) => setNum('probA', v)} />
            <NumField label="Xác suất đứt hàng B" val={form.probB} step="0.01" onChange={(v) => setNum('probB', v)} />
            <NumField label="Downtime/ngày (đ)" val={form.downtimePerDay} onChange={(v) => setNum('downtimePerDay', v)} />
            <NumField label="Chi phí giữ hàng (%)" val={form.holdRatePct} onChange={(v) => setNum('holdRatePct', v)} />
          </div>

          {/* Tham số nâng cao & Switching Cost */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-700"
            >
              <span>Tham số nâng cao & Switching Cost</span>
              <span className="text-indigo-600 font-semibold normal-case">
                {showAdvanced ? 'Thu gọn' : 'Mở rộng'}
              </span>
            </button>

            {showAdvanced && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <NumField
                    label="Safety Stock A (ngày)"
                    val={form.safetyStockADays}
                    onChange={(v) => setNum('safetyStockADays', v)}
                  />
                  <NumField
                    label="Safety Stock B (ngày)"
                    val={form.safetyStockBDays}
                    onChange={(v) => setNum('safetyStockBDays', v)}
                  />
                  <NumField
                    label="Gián đoạn A (ngày)"
                    val={form.daysA}
                    onChange={(v) => setNum('daysA', v)}
                  />
                  <NumField
                    label="Gián đoạn B (ngày)"
                    val={form.daysB}
                    onChange={(v) => setNum('daysB', v)}
                  />
                </div>

                <NumField
                  label="Chi phí Admin / NCC / năm (đ)"
                  val={form.adminPerSupplier}
                  step="1000000"
                  onChange={(v) => setNum('adminPerSupplier', v)}
                />

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Switching Cost</span>
                    <span className="font-bold text-indigo-700">{fmtM(totalSwitchingCost)}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <NumField
                      label="QA (đ)"
                      val={form.swQa}
                      step="5000000"
                      onChange={(v) => setNum('swQa', v)}
                    />
                    <NumField
                      label="Trial (đ)"
                      val={form.swTrial}
                      step="5000000"
                      onChange={(v) => setNum('swTrial', v)}
                    />
                    <NumField
                      label="Audit (đ)"
                      val={form.swAudit}
                      step="5000000"
                      onChange={(v) => setNum('swAudit', v)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 lg:col-span-2 flex flex-col gap-4">
          {res && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <MiniStat label="TCO Kịch bản A" val={fmtB(res.scenarioA.tcoA)} />
              <MiniStat label="TCO Kịch bản B" val={fmtB(res.scenarioB.tcoB)} color="text-indigo-700" />
              <MiniStat
                label="Chênh lệch (B − A)"
                val={`${res.netDelta <= 0 ? '' : '+'}${fmtM(res.netDelta)}`}
                color={res.netDelta <= 0 ? 'text-emerald-600' : 'text-rose-600'}
              />
              <MiniStat
                label="Switching Cost / Hoàn vốn"
                val={res.paybackMonths ? `${fmtM(res.switchingCost)} • ${res.paybackMonths} th` : `${fmtM(res.switchingCost)} • N/A`}
              />
            </div>
          )}

          <div className="h-72 relative">
            {chartData && (
              <Bar
                data={chartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: { x: { stacked: true }, y: { stacked: true } },
                }}
              />
            )}
          </div>

          {res && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap gap-x-6 gap-y-1">
              <span>Chênh lệch TCO: <strong>{res.premiumPct}%</strong></span>
              <span>
                Hòa vốn chênh giá Local:{' '}
                <strong>{res.beLocalPremiumPct !== null ? `${res.beLocalPremiumPct}%` : '—'}</strong>
              </span>
              <span>
                Hòa vốn chi phí downtime/ngày:{' '}
                <strong>{res.beDowntimeDay !== null ? `${res.beDowntimeDay.toLocaleString('vi-VN')} đ` : '—'}</strong>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NumField({
  label,
  val,
  step = '1',
  onChange,
}: {
  label: string;
  val: number;
  step?: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-slate-600">{label}</span>
      <input
        type="number"
        step={step}
        value={val}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
      />
    </label>
  );
}

function MiniStat({ label, val, color = 'text-slate-900' }: { label: string; val: string; color?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`text-sm font-bold mt-0.5 ${color}`}>{val}</div>
    </div>
  );
}