import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import { procureFitApi } from '../../api/procurefit.api';
import type {
  OptionCriteriaScores,
  StrategyOption,
  StrategyRecommendation,
} from '../../api/strategy';
import {
  filterStrategyRecordsForItem,
  getStrategyRecommendationsForScope,
  isCompleteOptionCriteriaScores,
  isStrategySourcingType,
  LatestRequestSequence,
  OPTION_CRITERIA_KEYS,
  STRATEGY_SOURCING_TYPES,
} from '../../api/strategy-gate-data';

const CRITERIA_LABELS: Record<keyof OptionCriteriaScores, string> = {
  price: 'Giá',
  quality: 'Chất lượng',
  capacity: 'Năng lực',
  leadTime: 'Lead time',
  logisticsCost: 'Chi phí logistics',
  risk: 'Rủi ro',
};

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
  period,
  hasNoAlignmentConflict,
}: {
  defaultItem: {
    id: string;
    code: string;
    name: string;
    unitPrice: number;
    annualQty: number;
    leadTimeDays: number;
  };
  period: string;
  hasNoAlignmentConflict: boolean;
}) {
  const [currentStock, setCurrentStock] = useState(11000);
  const [demandVolatility, setDemandVolatility] = useState('Medium');
  const [hasAcceptedSourcedOT, setHasAcceptedSourcedOT] = useState(true);
  const [inv, setInv] = useState<InventoryCheckResult | null>(null);
  const [gate, setGate] = useState<DecisionGateResult | null>(null);
  const [options, setOptions] = useState<StrategyOption[]>([]);
  const [recommendationData, setRecommendationData] =
    useState<{ itemId: string; period: string; records: StrategyRecommendation[] } | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [recommendationsError, setRecommendationsError] = useState<string | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingRecommendations, setLoadingRecommendations] = useState(true);
  const [generatingScope, setGeneratingScope] = useState<{ key: string } | null>(null);
  const [showOptionForm, setShowOptionForm] = useState(false);
  const [newOptName, setNewOptName] = useState('');
  const [newOptSourcingType, setNewOptSourcingType] =
    useState<StrategyOption['sourcingType'] | ''>('');
  const [newOptScores, setNewOptScores] = useState<Partial<OptionCriteriaScores>>({});
  const [newOptPros, setNewOptPros] = useState('');
  const [newOptCons, setNewOptCons] = useState('');
  const [newOptRiskNotes, setNewOptRiskNotes] = useState('');
  const [savingOpt, setSavingOpt] = useState(false);
  const requestSequence = useRef(new LatestRequestSequence());
  const generationSequence = useRef(0);
  const scopeKey = JSON.stringify([defaultItem.id, period]);
  const currentScopeKey = useRef(scopeKey);
  currentScopeKey.current = scopeKey;
  const recs = getStrategyRecommendationsForScope(
    recommendationData,
    defaultItem.id,
    period,
  );
  const genRecs = generatingScope?.key === scopeKey;

  const loadStrategyData = useCallback(async () => {
    const request = requestSequence.current.begin();
    const requestItemId = defaultItem.id;
    const requestPeriod = period;
    setOptions([]);
    setRecommendationData({
      itemId: requestItemId,
      period: requestPeriod,
      records: [],
    });
    setOptionsError(null);
    setRecommendationsError(null);
    setLoadingOptions(true);
    setLoadingRecommendations(true);

    const [optionsResult, recommendationsResult] = await Promise.allSettled([
      procureFitApi.getOptions(requestItemId),
      procureFitApi.getRecommendations(requestItemId, requestPeriod),
    ]);
    if (!requestSequence.current.isCurrent(request)) return;

    if (optionsResult.status === 'fulfilled') {
      setOptions(filterStrategyRecordsForItem(optionsResult.value, defaultItem.id));
    } else {
      setOptionsError(errorMessage(optionsResult.reason, 'Không thể tải phương án sourcing.'));
    }
    if (recommendationsResult.status === 'fulfilled') {
      setRecommendationData({
        itemId: requestItemId,
        period: requestPeriod,
        records: getStrategyRecommendationsForScope(
          { itemId: requestItemId, period: requestPeriod, records: recommendationsResult.value },
          requestItemId,
          requestPeriod,
        ),
      });
    } else {
      setRecommendationsError(
        errorMessage(recommendationsResult.reason, 'Không thể tải đề xuất chiến lược.'),
      );
    }

    setLoadingOptions(false);
    setLoadingRecommendations(false);
  }, [defaultItem.id, period]);

  const loadStrategyDataRef = useRef(loadStrategyData);
  loadStrategyDataRef.current = loadStrategyData;

  useEffect(() => {
    void loadStrategyData();
    return () => requestSequence.current.invalidate();
  }, [loadStrategyData]);

  const handleCreateOption = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newOptName.trim();
    if (
      !name ||
      !newOptSourcingType ||
      !isCompleteOptionCriteriaScores(newOptScores)
    ) {
      setOptionsError('Nhập tên, loại nguồn cung và đủ 6 tiêu chí (0–10) trước khi lưu.');
      return;
    }

    setSavingOpt(true);
    setOptionsError(null);
    try {
      await procureFitApi.createOption({
        itemId: defaultItem.id,
        name,
        sourcingType: newOptSourcingType,
        criteriaScores: newOptScores,
        ...(newOptPros.trim() ? { pros: newOptPros.trim() } : {}),
        ...(newOptCons.trim() ? { cons: newOptCons.trim() } : {}),
        ...(newOptRiskNotes.trim() ? { riskNotes: newOptRiskNotes.trim() } : {}),
      });
      setNewOptName('');
      setNewOptSourcingType('');
      setNewOptScores({});
      setNewOptPros('');
      setNewOptCons('');
      setNewOptRiskNotes('');
      setShowOptionForm(false);
      await loadStrategyDataRef.current();
    } catch (error) {
      setOptionsError(errorMessage(error, 'Không thể lưu phương án sourcing.'));
    } finally {
      setSavingOpt(false);
    }
  };

  const handleGenerateRecommendations = async () => {
    if (!period) {
      setRecommendationsError('Chọn kỳ Spend Forecast trước khi sinh đề xuất.');
      return;
    }
    const request = ++generationSequence.current;
    const requestScopeKey = scopeKey;
    setGeneratingScope({ key: requestScopeKey });
    setRecommendationsError(null);
    try {
      await procureFitApi.generateRecommendations({
        itemId: defaultItem.id,
        period,
      });
      if (currentScopeKey.current === requestScopeKey) {
        await loadStrategyDataRef.current();
      }
    } catch (error) {
      if (currentScopeKey.current === requestScopeKey) {
        setRecommendationsError(errorMessage(error, 'Không thể tạo đề xuất chiến lược.'));
      }
    } finally {
      if (generationSequence.current === request) setGeneratingScope(null);
    }
  };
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

          {optionsError && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {optionsError}
            </p>
          )}

          {showOptionForm && (
            <form
              onSubmit={handleCreateOption}
              className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2"
            >
              <input
                type="text"
                required
                value={newOptName}
                onChange={(e) => setNewOptName(e.target.value)}
                aria-label="Tên phương án"
                placeholder="Tên phương án"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <select
                required
                value={newOptSourcingType}
                aria-label="Loại nguồn cung"
                onChange={(event) => {
                  const value = event.target.value;
                  setNewOptSourcingType(isStrategySourcingType(value) ? value : '');
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Chọn loại nguồn cung</option>
                {STRATEGY_SOURCING_TYPES.map((type) => (
                  <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>
                ))}
              </select>
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="col-span-2 text-xs font-semibold text-slate-700">
                  Điểm tiêu chí (0–10)
                </legend>
                {OPTION_CRITERIA_KEYS.map((key) => (
                  <label key={key} className="space-y-1 text-xs text-slate-600">
                    <span>{CRITERIA_LABELS[key]}</span>
                    <input
                      type="number"
                      required
                      min={0}
                      max={10}
                      step={1}
                      value={newOptScores[key] ?? ''}
                      onChange={(event) => {
                        const value = event.target.value;
                        setNewOptScores((previous) => ({
                          ...previous,
                          [key]: value === '' ? undefined : Number(value),
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                  </label>
                ))}
              </fieldset>
              <textarea
                rows={2}
                value={newOptPros}
                onChange={(e) => setNewOptPros(e.target.value)}
                aria-label="Ưu điểm"
                placeholder="Ưu điểm (không bắt buộc)"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={newOptCons}
                onChange={(e) => setNewOptCons(e.target.value)}
                aria-label="Nhược điểm"
                placeholder="Nhược điểm (không bắt buộc)"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={newOptRiskNotes}
                onChange={(e) => setNewOptRiskNotes(e.target.value)}
                aria-label="Ghi chú rủi ro"
                placeholder="Ghi chú rủi ro (không bắt buộc)"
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

          {loadingOptions ? (
            <p className="text-xs text-slate-500">Đang tải phương án sourcing...</p>
          ) : options.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có phương án sourcing. Nhấn "+ Thêm phương án" để tạo mới.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {options.slice(0, 8).map((option) => (
                <li key={option.id} className="rounded-xl border border-slate-200 p-3 bg-slate-50/60">
                  <div className="font-semibold text-slate-900">{option.name}</div>
                  <p className="mt-0.5 text-slate-600">
                    {option.sourcingType.replaceAll('_', ' ')} · Điểm {option.weightedScore}
                  </p>
                  {option.pros && <p className="mt-0.5 text-slate-600">Ưu điểm: {option.pros}</p>}
                  {option.cons && <p className="mt-0.5 text-slate-600">Nhược điểm: {option.cons}</p>}
                  {option.riskNotes && <p className="mt-0.5 text-slate-600">Rủi ro: {option.riskNotes}</p>}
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
              type="button"
              onClick={() => void handleGenerateRecommendations()}
              disabled={genRecs || !period}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {genRecs ? 'Đang tạo...' : 'Sinh đề xuất'}
            </button>
          </div>
          {recommendationsError && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {recommendationsError}
            </p>
          )}
          {loadingRecommendations ? (
            <p className="text-xs text-slate-500">Đang tải đề xuất chiến lược...</p>
          ) : recs.length === 0 ? (
            <p className="text-xs text-slate-500">
              {period
                ? `Chưa có đề xuất cho mặt hàng này. Cần có phân loại Kraljic đã lưu cho kỳ ${period}.`
                : 'Chọn kỳ Spend Forecast để tải đề xuất chiến lược.'}
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {recs.slice(0, 8).map((recommendation) => (
                <li key={recommendation.id} className="rounded-xl border border-slate-200 p-3 bg-indigo-50/40">
                  <div className="font-semibold text-indigo-900">
                    {recommendation.strategyTitle}
                  </div>
                  <p className="mt-0.5 text-slate-700">{recommendation.rationale}</p>
                  <p className="mt-0.5 text-slate-600">{recommendation.status}</p>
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
                {options.slice(0, 3).map((option) => (
                  <li key={option.id}>
                    <span className="font-semibold">{option.name}</span>
                    {` — ${option.sourcingType.replaceAll('_', ' ')} · ${option.weightedScore}`}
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
                {recs.slice(0, 3).map((recommendation) => (
                  <li key={recommendation.id}>
                    <span className="font-semibold">{recommendation.strategyTitle}</span>
                    {` — ${recommendation.rationale}`}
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

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}