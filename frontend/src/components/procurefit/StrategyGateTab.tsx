import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import { procureFitApi } from '../../api/procurefit.api';

interface InventoryCheckResult {
  daily: number;
  ltDemand: number;
  daysCover: number;
  gapDays: number;
  isShort: boolean;
}

interface DecisionGateCheck {
  label: string;
  weight: number;
  pass: boolean;
}

interface DecisionGateResult {
  score: number;
  status: 'GO' | 'HOLD' | 'ESCALATE';
  checks: DecisionGateCheck[];
}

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
  const [inv, setInv] = useState<InventoryCheckResult | null>(null);
  const [gate, setGate] = useState<DecisionGateResult | null>(null);
  const [options, setOptions] = useState<any[]>([]);
  const [recs, setRecs] = useState<any[]>([]);
  const [genRecs, setGenRecs] = useState(false);
  const [showOptionForm, setShowOptionForm] = useState(false);
  const [newOptName, setNewOptName] = useState('');
  const [newOptDesc, setNewOptDesc] = useState('');
  const [savingOpt, setSavingOpt] = useState(false);

  const handleCreateOption = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newOptName.trim();
    if (!title) return;

    setSavingOpt(true);
    const payload = {
      itemCode: defaultItem.code,
      name: title,
      title,
      description: newOptDesc.trim(),
      rationale: newOptDesc.trim(),
      status: 'ACCEPTED',
    };

    const api = procureFitApi as any;
    if (typeof api.createOption === 'function') {
      api
        .createOption(payload)
        .then(() => {
          setNewOptName('');
          setNewOptDesc('');
          setShowOptionForm(false);
          loadStrategyData();
        })
        .catch((err: any) => console.error('Create option error:', err))
        .finally(() => setSavingOpt(false));
    } else {
      // Fallback local nếu procurefit.api.ts chưa khai báo createOption
      setOptions((prev) => [{ id: `local-${Date.now()}`, ...payload }, ...prev]);
      setNewOptName('');
      setNewOptDesc('');
      setShowOptionForm(false);
      setSavingOpt(false);
    }
  };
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
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Kiểm tra tồn kho</h3>
              <p className="mt-1 text-xs text-slate-500">
                So sánh tồn kho hiện tại với nhu cầu trong thời gian giao hàng.
              </p>
            </div>
            {inv && (
              inv.isShort
                ? <XCircle className="h-5 w-5 shrink-0 text-rose-600" aria-label="Thiếu tồn kho" />
                : <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Đủ tồn kho" />
            )}
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700">Tồn kho hiện tại</span>
            <input
              type="number"
              min={0}
              step={1}
              value={currentStock}
              onChange={(event) => setCurrentStock(Math.max(0, Number(event.target.value) || 0))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </label>

          {inv ? (
            <div className="rounded-xl bg-slate-50 p-3 text-xs">
              <div className="font-semibold text-slate-800">
                {inv.isShort ? `Thiếu ${inv.gapDays} ngày` : 'Đủ bao phủ thời gian giao hàng'}
              </div>
              <div className="mt-1 text-slate-600">
                Bao phủ {inv.daysCover} ngày · Nhu cầu lead time {inv.ltDemand.toLocaleString('vi-VN')} đơn vị
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Đang tính mức bao phủ tồn kho...</p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Decision Gate</h3>
              <p className="mt-1 text-xs text-slate-500">
                Điểm tổng hợp từ các điều kiện đầu vào bên dưới.
              </p>
            </div>
            <ShieldAlert className="h-5 w-5 shrink-0 text-indigo-600" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">Biến động nhu cầu</span>
              <select
                value={demandVolatility}
                onChange={(event) => setDemandVolatility(event.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="Low">Thấp</option>
                <option value="Medium">Trung bình</option>
                <option value="High">Cao</option>
                <option value="Unknown">Chưa xác định</option>
              </select>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={hasAcceptedSourcedOT}
                onChange={(event) => setHasAcceptedSourcedOT(event.target.checked)}
                className="rounded border-slate-300"
              />
              <span>
                Có phương án sourcing O/T đã được chấp nhận
                <span className="mt-1 block text-[11px] text-slate-500">
                  Đầu vào thủ công cho phép tính, không phải bản ghi phê duyệt.
                </span>
              </span>
            </label>
          </div>

          {gate ? (
            <>
              <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${badgeStyle}`}>
                <span>{gate.status}</span>
                <span>{gate.score}%</span>
              </div>
              <ul className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {gate.checks.map((check) => (
                  <li key={check.label} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-slate-700">{check.label}</span>
                    <span className={check.pass ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-500'}>
                      {check.pass ? 'Đạt' : 'Chưa đạt'} · {check.weight}%
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-xs text-slate-500">Đang tính điểm Decision Gate...</p>
          )}
        </section>
      </div>

      {/* Options & Recommendations */}
      {/* Options & Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 print:hidden">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Phương án Sourcing (O/T) — {options.length}
            </h3>
            <button
              type="button"
              onClick={() => setShowOptionForm((v) => !v)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800"
            >
              {showOptionForm ? 'Đóng form' : '+ Thêm phương án'}
            </button>
          </div>

          {showOptionForm && (
            <form
              onSubmit={handleCreateOption}
              className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2"
            >
              <input
                type="text"
                value={newOptName}
                onChange={(e) => setNewOptName(e.target.value)}
                placeholder="Tên phương án (vd: Dual Sourcing 70/30 với NCC nội địa)"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <textarea
                rows={2}
                value={newOptDesc}
                onChange={(e) => setNewOptDesc(e.target.value)}
                placeholder="Mô tả / lý do lựa chọn, tác động chi phí & rủi ro..."
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowOptionForm(false)}
                  className="px-2.5 py-1 rounded-lg text-xs text-slate-600 hover:bg-slate-200/70"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingOpt || !newOptName.trim()}
                  className="px-3 py-1 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingOpt ? 'Đang lưu...' : 'Lưu phương án'}
                </button>
              </div>
            </form>
          )}

          {options.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có phương án sourcing. Nhấn "+ Thêm phương án" để tạo mới.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {options.slice(0, 8).map((opt, idx) => (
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
              {recs.slice(0, 8).map((rec, idx) => (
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

      {/* Executive Brief (Chuẩn in 1 trang / PDF) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 print:border-slate-300 print:shadow-none print:rounded-none">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
              Executive Brief • Tờ trình phê duyệt chiến lược
            </div>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">
              {defaultItem.name} ({defaultItem.code})
            </h3>
            <p className="text-xs text-slate-500">
              Ngày lập: {new Date().toLocaleDateString('vi-VN')} • Dùng nút In / PDF ở header để xuất báo cáo
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${badgeStyle}`}>
            {gate ? `${gate.status} • ${gate.score}%` : 'Đang tính'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-slate-500">Quy mô & Lead Time</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {defaultItem.annualQty.toLocaleString('vi-VN')} / năm
            </div>
            <div className="text-slate-500">
              Đơn giá {defaultItem.unitPrice.toLocaleString('vi-VN')} đ • LT {defaultItem.leadTimeDays} ngày
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-slate-500">An toàn tồn kho</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {inv ? (inv.isShort ? `Thiếu ${inv.gapDays} ngày` : 'Đủ bao phủ LT') : '—'}
            </div>
            <div className="text-slate-500">
              Tồn hiện tại: {currentStock.toLocaleString('vi-VN')} ({inv?.daysCover ?? '—'} ngày)
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-slate-500">Đồng thuận liên phòng ban</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {hasNoAlignmentConflict ? 'Đã đồng thuận' : 'Còn xung đột (Gap ≥ 2)'}
            </div>
            <div className="text-slate-500">
              {options.length} phương án • {recs.length} đề xuất
            </div>
          </div>
        </div>

        {/* Tóm tắt phương án & khuyến nghị hàng đầu */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <div className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
              Phương án Sourcing trọng tâm
            </div>
            {options.length === 0 ? (
              <p className="text-slate-400">Chưa có phương án nào được ghi nhận.</p>
            ) : (
              <ul className="list-disc pl-4 space-y-1 text-slate-700">
                {options.slice(0, 3).map((opt, idx) => (
                  <li key={opt.id ?? idx}>
                    <span className="font-semibold">
                      {opt.name ?? opt.title ?? opt.strategy ?? `Option ${idx + 1}`}
                    </span>
                    {(opt.description ?? opt.rationale) ? ` — ${opt.description ?? opt.rationale}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-1.5">
            <div className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
              Khuyến nghị hành động
            </div>
            {recs.length === 0 ? (
              <p className="text-slate-400">Chưa có khuyến nghị nào được sinh.</p>
            ) : (
              <ul className="list-disc pl-4 space-y-1 text-slate-700">
                {recs.slice(0, 3).map((rec, idx) => (
                  <li key={rec.id ?? idx}>
                    <span className="font-semibold">
                      {rec.title ?? rec.recommendedStrategy ?? rec.action ?? `Khuyến nghị ${idx + 1}`}
                    </span>
                    {(rec.summary ?? rec.reason ?? rec.description) ? ` — ${rec.summary ?? rec.reason ?? rec.description}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Khung ký duyệt (chỉ nổi rõ khi in PDF) */}
        <div className="grid grid-cols-3 gap-4 pt-6 border-t border-dashed border-slate-200 text-center text-xs text-slate-600">
          <div>
            <div className="font-semibold text-slate-800">Procurement Lead</div>
            <div className="h-10" />
            <div className="text-[11px] text-slate-400">(Ký & ghi rõ họ tên)</div>
          </div>
          <div>
            <div className="font-semibold text-slate-800">Finance Controller</div>
            <div className="h-10" />
            <div className="text-[11px] text-slate-400">(Ký & ghi rõ họ tên)</div>
          </div>
          <div>
            <div className="font-semibold text-slate-800">Giám đốc phê duyệt</div>
            <div className="h-10" />
            <div className="text-[11px] text-slate-400">(Ký & ghi rõ họ tên)</div>
          </div>
        </div>
      </div>
    </div>
  );
}