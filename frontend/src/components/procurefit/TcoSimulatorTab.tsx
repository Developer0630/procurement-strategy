import { useEffect, useRef, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  procureFitApi,
  type TcoSimulationAvailableResponse,
  type TcoSimulationRequest,
} from '../../api/procurefit.api';
import type { ProcureFitItem } from '../../api/procurefit-data';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const DEFAULT_ASSUMPTIONS = {
  localDeltaPct: 4,
  localSharePct: 30,
  holdRatePct: 18,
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
};

type TcoAssumptions = typeof DEFAULT_ASSUMPTIONS;
type AssumptionKey = keyof TcoAssumptions;

type TcoSimulatorTabProps = {
  item: ProcureFitItem;
  period: string;
};

type KeyedResult = {
  key: string;
  result: TcoSimulationAvailableResponse;
};

type KeyedError = {
  key: string;
  message: string;
};

type KeyedLeadTimeAssumption = {
  itemKey: string;
  value: number | null;
  sourceValue: number | null;
};

const formatCurrency = (value: number) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 2,
      }).format(value)
    : 'Không khả dụng';

const formatNumber = (value: number) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(value)
    : 'Không khả dụng';

function getInputIssues(
  item: ProcureFitItem,
  period: string,
  leadTimeGlobalDays: number | null,
): string[] {
  const issues: string[] = [];
  if (!item.id) issues.push('Không có ProcurementItem ID hợp lệ.');
  if (!period.trim()) issues.push('Hãy chọn kỳ Spend Forecast.');
  else if (!/^\d{4}$/.test(period)) {
    issues.push(
      `Không thể tính TCO cho kỳ ${period}: annualQuantity chỉ được dùng với forecast năm dạng YYYY; không tự quy đổi tháng/quý.`,
    );
  }
  if (!item.code?.trim()) issues.push('Thiếu mã sản phẩm hợp lệ.');
  if (!item.name?.trim()) issues.push('Thiếu tên sản phẩm hợp lệ.');
  if (!item.currency?.trim()) {
    issues.push('Spend Forecast chưa có currency hợp lệ.');
  } else if (item.currency.trim().toUpperCase() !== 'VND') {
    issues.push(
      `Không thể tính TCO cho currency ${item.currency.trim().toUpperCase()}; hiện chỉ hỗ trợ VND và không tự quy đổi.`,
    );
  }
  if (item.unitPrice === null || !Number.isFinite(item.unitPrice) || item.unitPrice <= 0) {
    const sourceIssue = item.dataIssues.find((issue) =>
      /spend forecast|đơn giá/i.test(issue.message),
    );
    issues.push(sourceIssue?.message ?? 'Unit price của forecast phải lớn hơn 0.');
  }
  if (item.annualQty === null || !Number.isFinite(item.annualQty) || item.annualQty <= 0) {
    const sourceIssue = item.dataIssues.find((issue) =>
      /spend forecast|số lượng năm/i.test(issue.message),
    );
    issues.push(sourceIssue?.message ?? 'Annual quantity của forecast phải lớn hơn 0.');
  }
  if (
    leadTimeGlobalDays === null ||
    !Number.isFinite(leadTimeGlobalDays) ||
    leadTimeGlobalDays < 0
  ) {
    issues.push('Cần nhập LT Global assumption hợp lệ (số ngày không âm).');
  }
  return [...new Set(issues)];
}

function getApiErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.startsWith('API ')) return error.message;
  return 'Không thể tính TCO lúc này. Vui lòng thử lại.';
}

export function TcoSimulatorTab({ item, period }: TcoSimulatorTabProps) {
  const sourceLeadTime =
    item.leadTimeDays !== null &&
    Number.isFinite(item.leadTimeDays) &&
    item.leadTimeDays > 0
      ? item.leadTimeDays
      : null;
  const leadTimeItemKey = JSON.stringify([
    item.id ?? [item.code, item.name],
    sourceLeadTime,
  ]);
  const [keyedLeadTimeAssumption, setKeyedLeadTimeAssumption] =
    useState<KeyedLeadTimeAssumption>(() => ({
      itemKey: leadTimeItemKey,
      value: sourceLeadTime,
      sourceValue: sourceLeadTime,
    }));
  const [assumptions, setAssumptions] = useState<TcoAssumptions>({ ...DEFAULT_ASSUMPTIONS });
  const [keyedResult, setKeyedResult] = useState<KeyedResult | null>(null);
  const [keyedError, setKeyedError] = useState<KeyedError | null>(null);
  const requestVersion = useRef(0);

  const currentLeadTimeAssumption =
    keyedLeadTimeAssumption.itemKey === leadTimeItemKey
      ? keyedLeadTimeAssumption
      : {
          itemKey: leadTimeItemKey,
          value: sourceLeadTime,
          sourceValue: sourceLeadTime,
        };
  const leadTimeGlobalDays = currentLeadTimeAssumption.value;
  const issues = getInputIssues(item, period, leadTimeGlobalDays);
  const issueMessage = issues.join(' ');
  const request: TcoSimulationRequest | null =
    issues.length === 0 && item.id && item.unitPrice !== null &&
    item.annualQty !== null && leadTimeGlobalDays !== null
      ? {
          itemId: item.id,
          period,
          unitPrice: item.unitPrice,
          annualQty: item.annualQty,
          leadTimeGlobalDays,
          ...assumptions,
        }
      : null;
  const requestKey = JSON.stringify([
    item.id,
    item.code,
    item.name,
    item.unit,
    item.currency,
    period,
    item.unitPrice,
    item.annualQty,
    item.leadTimeDays,
    leadTimeGlobalDays,
    assumptions,
  ]);

  useEffect(() => {
    const currentVersion = ++requestVersion.current;
    setKeyedError(null);

    if (!request) {
      setKeyedResult(null);
      return;
    }

    const timeout = window.setTimeout(() => {
      procureFitApi.simulateTco(request).then((result) => {
        if (requestVersion.current !== currentVersion) return;
        if (result.status === 'unavailable') {
          setKeyedResult(null);
          setKeyedError({ key: requestKey, message: result.reason });
          return;
        }
        if (result.itemId !== request.itemId || result.period !== request.period) {
          setKeyedResult(null);
          setKeyedError({
            key: requestKey,
            message: 'TCO API đã trả về kết quả không khớp sản phẩm hoặc kỳ forecast đang chọn.',
          });
          return;
        }
        if (
          result.unitPrice !== request.unitPrice ||
          result.annualQty !== request.annualQty ||
          result.currency !== item.currency?.trim().toUpperCase()
        ) {
          setKeyedResult(null);
          setKeyedError({
            key: requestKey,
            message: 'Spend Forecast đã thay đổi trong lúc tính TCO. Hãy tải lại Master Data trước khi xem kết quả.',
          });
          return;
        }
        setKeyedResult({ key: requestKey, result });
      }).catch((error: unknown) => {
        if (requestVersion.current === currentVersion) {
          setKeyedResult(null);
          setKeyedError({ key: requestKey, message: getApiErrorMessage(error) });
        }
      });
    }, 180);

    return () => window.clearTimeout(timeout);
  }, [requestKey, issueMessage]);

  const result = keyedResult?.key === requestKey ? keyedResult.result : null;
  const error = keyedError?.key === requestKey ? keyedError.message : null;
  const totalSwitchingCost =
    assumptions.swQa + assumptions.swTrial + assumptions.swAudit;

  const setNum = (key: AssumptionKey, value: string) => {
    const parsed = Number(value);
    setAssumptions((previous) => ({
      ...previous,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };
  const setGlobalLeadTime = (value: string) => {
    const parsed = value.trim() === '' ? null : Number(value);
    setKeyedLeadTimeAssumption({
      itemKey: leadTimeItemKey,
      sourceValue: sourceLeadTime,
      value: parsed !== null && Number.isFinite(parsed) ? parsed : null,
    });
  };

  const chartData = result
    ? {
        labels: ['Kịch bản A (Single Global)', 'Kịch bản B (Dual/Hybrid)'],
        datasets: [
          {
            label: 'Mua hàng',
            data: [result.scenarioA.purchaseA, result.scenarioB.purchaseB],
            backgroundColor: '#4f46e5',
          },
          {
            label: 'Tồn kho',
            data: [result.scenarioA.holdingA, result.scenarioB.holdingB],
            backgroundColor: '#0ea5e9',
          },
          {
            label: 'Quản trị NCC',
            data: [result.scenarioA.adminA, result.scenarioB.adminB],
            backgroundColor: '#f59e0b',
          },
          {
            label: 'Rủi ro gián đoạn kỳ vọng',
            data: [result.scenarioA.riskA, result.scenarioB.riskB],
            backgroundColor: '#e11d48',
          },
        ],
      }
    : null;

  const itemLabel = `${item.name ?? 'Tên chưa hợp lệ'} (${item.code ?? 'Mã chưa hợp lệ'})`;
  const unitPrice = item.unitPrice;
  const annualQty = item.annualQty;
  const dailyDemand = annualQty !== null ? annualQty / 365 : null;
  const alpha = assumptions.localSharePct / 100;
  const averageLeadTimeB =
    leadTimeGlobalDays === null
      ? null
      : (1 - alpha) * leadTimeGlobalDays + alpha * assumptions.leadTimeLocalDays;
  const localDelta = assumptions.localDeltaPct / 100;
  const holdRate = assumptions.holdRatePct / 100;
  const localPrice = unitPrice !== null ? unitPrice * (1 + localDelta) : null;
  const expectedDisruptionDaysA = assumptions.probA * assumptions.daysA;
  const expectedDisruptionDaysB = assumptions.probB * assumptions.daysB;

  const isDefault = (key: AssumptionKey) =>
    assumptions[key] === DEFAULT_ASSUMPTIONS[key];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Dữ liệu đầu vào TCO</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <InputSummary label="Sản phẩm" value={itemLabel} />
          <InputSummary label="ProcurementItem ID" value={item.id ?? 'Không hợp lệ'} />
          <InputSummary label="Kỳ forecast" value={period || 'Chưa chọn'} />
          <InputSummary label="Đơn vị tính" value={item.unit?.trim() || 'Chưa khai báo'} />
          <InputSummary
            label="Annual quantity (giá trị Master Data, không quy đổi)"
            value={annualQty === null ? 'Thiếu/không hợp lệ' : `${formatNumber(annualQty)} ${item.unit ?? ''}`}
          />
          <InputSummary
            label="Unit price (Master Data)"
            value={unitPrice === null ? 'Thiếu/không hợp lệ' : formatCurrency(unitPrice)}
          />
          <InputSummary label="Currency forecast" value={item.currency ?? 'Chưa khai báo'} />
          <InputSummary
            label="Primary supplier lead time (Master Data; chưa xác minh là Global)"
            value={item.leadTimeDays === null ? 'Chưa có dữ liệu' : `${formatNumber(item.leadTimeDays)} ngày`}
          />
        </dl>
        <p className="text-xs text-amber-800">
          Công thức dùng Q/365 và trường annualQuantity nguyên trạng; màn hình không annualize dữ liệu theo tháng/quý.
          Unit price được dùng làm purchase price. Schema hiện tại không xác nhận unit price đã bao gồm landed cost;
          logisticsCost không được cộng riêng để tránh cộng trùng.
        </p>
        {issues.length > 0 && (
          <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <strong>Chưa thể mô phỏng TCO:</strong>
            <ul className="mt-1 list-disc pl-5">
              {issues.map((issue) => <li key={issue}>{issue}</li>)}
            </ul>
          </div>
        )}
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Giả định kịch bản</h2>
            <p className="text-xs text-slate-600">
              Các giá trị có nhãn “Mặc định” là giả định có thể chỉnh sửa, không phải báo giá hay dữ liệu đã xác minh.
              Thay đổi giả định sẽ tính lại các thành phần TCO tương ứng.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <NumField label="Tỷ trọng Local (%)" fieldKey="localSharePct" value={assumptions.localSharePct} isDefault={isDefault('localSharePct')} onChange={setNum} />
            <NumField label="Chênh giá Local (%)" fieldKey="localDeltaPct" value={assumptions.localDeltaPct} isDefault={isDefault('localDeltaPct')} onChange={setNum} />
            <LeadTimeAssumptionField
              value={leadTimeGlobalDays}
              sourceValue={currentLeadTimeAssumption.sourceValue}
              onChange={setGlobalLeadTime}
            />
            <NumField label="LT Local (ngày)" fieldKey="leadTimeLocalDays" value={assumptions.leadTimeLocalDays} isDefault={isDefault('leadTimeLocalDays')} onChange={setNum} />
            <NumField label="Chi phí giữ hàng (%)" fieldKey="holdRatePct" value={assumptions.holdRatePct} isDefault={isDefault('holdRatePct')} onChange={setNum} />
            <NumField label="Xác suất đứt hàng A" fieldKey="probA" value={assumptions.probA} step="0.01" isDefault={isDefault('probA')} onChange={setNum} />
            <NumField label="Xác suất đứt hàng B" fieldKey="probB" value={assumptions.probB} step="0.01" isDefault={isDefault('probB')} onChange={setNum} />
            <NumField label="Downtime A (ngày)" fieldKey="daysA" value={assumptions.daysA} isDefault={isDefault('daysA')} onChange={setNum} />
            <NumField label="Downtime B (ngày)" fieldKey="daysB" value={assumptions.daysB} isDefault={isDefault('daysB')} onChange={setNum} />
            <NumField label="Downtime cost / ngày" fieldKey="downtimePerDay" value={assumptions.downtimePerDay} isDefault={isDefault('downtimePerDay')} onChange={setNum} />
            <NumField label="Safety Stock A (ngày)" fieldKey="safetyStockADays" value={assumptions.safetyStockADays} isDefault={isDefault('safetyStockADays')} onChange={setNum} />
            <NumField label="Safety Stock B (ngày)" fieldKey="safetyStockBDays" value={assumptions.safetyStockBDays} isDefault={isDefault('safetyStockBDays')} onChange={setNum} />
            <NumField label="Admin / NCC / năm" fieldKey="adminPerSupplier" value={assumptions.adminPerSupplier} isDefault={isDefault('adminPerSupplier')} onChange={setNum} />
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-2">
            <h3 className="text-sm font-semibold">Switching Cost một lần</h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <NumField label="QA" fieldKey="swQa" value={assumptions.swQa} isDefault={isDefault('swQa')} onChange={setNum} />
              <NumField label="Trial" fieldKey="swTrial" value={assumptions.swTrial} isDefault={isDefault('swTrial')} onChange={setNum} />
              <NumField label="Audit" fieldKey="swAudit" value={assumptions.swAudit} isDefault={isDefault('swAudit')} onChange={setNum} />
            </div>
            <p className="text-sm font-semibold text-indigo-700">
              Tổng switching cost: {formatCurrency(totalSwitchingCost)}
            </p>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Kết quả và kiểm chứng công thức</h2>
          {result ? (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <MiniStat testId="tco-scenario-a" label="TCO A / năm" value={formatCurrency(result.scenarioA.tcoA)} />
                <MiniStat testId="tco-scenario-b" label="TCO B / năm" value={formatCurrency(result.scenarioB.tcoB)} />
                <MiniStat testId="tco-net-delta" label="Net Delta (B − A)" value={formatCurrency(result.netDelta)} />
                <MiniStat label="Premium %" value={result.premiumPct === null ? 'Không khả dụng (TCO A = 0)' : `${result.premiumPct}%`} />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b text-slate-600">
                      <th className="p-2">Thành phần</th>
                      <th className="p-2">Công thức áp dụng</th>
                      <th className="p-2 text-right">A</th>
                      <th className="p-2 text-right">B</th>
                    </tr>
                  </thead>
                  <tbody>
                    <FormulaRow label="Purchase" formula={`Q × pGlobal; B = Q×(1−α)×pGlobal + Q×α×pLocal; α=${formatNumber(alpha)}, pLocal=${localPrice === null ? '—' : formatCurrency(localPrice)}`} valueA={result.scenarioA.purchaseA} valueB={result.scenarioB.purchaseB} />
                    <FormulaRow label="Holding" formula={`A = (LTglobal+SS_A)×(Q/365)×pGlobal×holdRate; B = (avgLT+SS_B)×(Q/365)×avgPrice×holdRate; Q=${formatNumber(annualQty ?? 0)}, D=${formatNumber(dailyDemand ?? 0)}, avgLT_B=${averageLeadTimeB === null ? '—' : formatNumber(averageLeadTimeB)}, avgPrice_B=${formatCurrency(result.scenarioB.purchaseB / (annualQty ?? 1))}, holdRate=${formatNumber(holdRate)}`} valueA={result.scenarioA.holdingA} valueB={result.scenarioB.holdingB} />
                    <FormulaRow label="Admin" formula={`A = adminPerSupplier; B = 2×adminPerSupplier; input=${formatCurrency(assumptions.adminPerSupplier)}`} valueA={result.scenarioA.adminA} valueB={result.scenarioB.adminB} />
                    <FormulaRow label="Expected disruption" formula={`prob×days×downtimePerDay; A=${formatNumber(assumptions.probA)}×${formatNumber(assumptions.daysA)}, B=${formatNumber(assumptions.probB)}×${formatNumber(assumptions.daysB)}`} valueA={result.scenarioA.riskA} valueB={result.scenarioB.riskB} />
                    <FormulaRow label="Annual TCO" formula="Purchase + Holding + Admin + Expected disruption" valueA={result.scenarioA.tcoA} valueB={result.scenarioB.tcoB} />
                    <tr className="border-t font-semibold">
                      <td className="p-2">Net Delta (B − A)</td>
                      <td className="p-2">TCO B − TCO A</td>
                      <td className="p-2 text-right">—</td>
                      <td className="p-2 text-right">{formatCurrency(result.netDelta)}</td>
                    </tr>
                    <tr className="border-b border-slate-100 align-top">
                      <td className="p-2">Switching Cost (một lần)</td>
                      <td className="p-2 text-slate-600">swQa + swTrial + swAudit</td>
                      <td className="p-2 text-right">—</td>
                      <td className="p-2 text-right">{formatCurrency(result.switchingCost)}</td>
                    </tr>
                    <tr className="border-b border-slate-100 align-top">
                      <td className="p-2">Premium %</td>
                      <td className="p-2 text-slate-600">netDelta / tcoA × 100</td>
                      <td className="p-2 text-right">—</td>
                      <td className="p-2 text-right">{result.premiumPct === null ? 'Không khả dụng' : `${result.premiumPct}%`}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <h3 className="font-bold text-slate-800">Payback và break-even — công thức và đầu vào</h3>
                <FormulaExplanation
                  label="Payback"
                  formula={`switchingCost / abs(netDelta) × 12 = ${formatCurrency(result.switchingCost)} / abs(${formatCurrency(result.netDelta)}) × 12; điều kiện netDelta < 0`}
                  output={result.paybackMonths === null
                    ? 'Không khả dụng vì B không có TCO thấp hơn A.'
                    : `${result.paybackMonths} tháng`}
                />
                <FormulaExplanation
                  label="Break-even local premium"
                  formula={`(((holdingA−holdingB)+(adminA−adminB)+(riskA−riskB))/(Q×α))/pGlobal×100; đầu vào: holding ${formatCurrency(result.scenarioA.holdingA)}−${formatCurrency(result.scenarioB.holdingB)}, admin ${formatCurrency(result.scenarioA.adminA)}−${formatCurrency(result.scenarioB.adminB)}, risk ${formatCurrency(result.scenarioA.riskA)}−${formatCurrency(result.scenarioB.riskB)}, Q=${formatNumber(annualQty ?? 0)}, α=${formatNumber(alpha)}, pGlobal=${formatCurrency(unitPrice ?? 0)}`}
                  output={result.beLocalPremiumPct === null
                    ? 'Không khả dụng vì Q×α = 0.'
                    : `${result.beLocalPremiumPct}%`}
                />
                <FormulaExplanation
                  label="Break-even downtime cost/ngày"
                  formula={`((purchaseB−purchaseA)+(holdingB−holdingA)+(adminB−adminA))/((probA×daysA)−(probB×daysB)); đầu vào: purchase ${formatCurrency(result.scenarioB.purchaseB)}−${formatCurrency(result.scenarioA.purchaseA)}, holding ${formatCurrency(result.scenarioB.holdingB)}−${formatCurrency(result.scenarioA.holdingA)}, admin ${formatCurrency(result.scenarioB.adminB)}−${formatCurrency(result.scenarioA.adminA)}, outage reduction (${formatNumber(assumptions.probA)}×${formatNumber(assumptions.daysA)})−(${formatNumber(assumptions.probB)}×${formatNumber(assumptions.daysB)})`}
                  output={result.beDowntimeDay === null
                    ? 'Không khả dụng vì outage reduction = 0.'
                    : formatCurrency(result.beDowntimeDay)}
                />
              </section>

              <div role="status" className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-slate-800">
                <strong>Kết luận theo dữ liệu và giả định hiện tại:</strong>{' '}
                {result.netDelta < 0
                  ? `Kịch bản B có TCO thấp hơn A ${formatCurrency(Math.abs(result.netDelta))} mỗi năm`
                  : result.netDelta > 0
                    ? `Kịch bản B có chi phí TCO tăng thêm ${formatCurrency(result.netDelta)} mỗi năm so với A`
                    : 'Kịch bản A và B có TCO năm bằng nhau'}
                {result.premiumPct === null
                  ? '; phần trăm chênh lệch không khả dụng vì TCO A bằng 0.'
                  : ` (${result.premiumPct > 0 ? '+' : ''}${result.premiumPct}% so với TCO A).`}
                {' '}Switching Cost một lần là {formatCurrency(result.switchingCost)}
                {result.paybackMonths === null
                  ? '; không có payback theo công thức khi B không tiết kiệm so với A.'
                  : `; payback theo chênh lệch TCO là ${result.paybackMonths} tháng.`}
                {' '}Ngày gián đoạn kỳ vọng theo giả định: A {formatNumber(expectedDisruptionDaysA)}, B {formatNumber(expectedDisruptionDaysB)}, thay đổi B−A {formatNumber(expectedDisruptionDaysB - expectedDisruptionDaysA)} ngày/năm. Chi phí gián đoạn kỳ vọng thay đổi {formatCurrency(result.scenarioB.riskB - result.scenarioA.riskA)}.
                {' '}Đây là so sánh kịch bản, không phải khuyến nghị chuyển nguồn hay ngưỡng phê duyệt.
              </div>

              {chartData && (
                <div className="h-72 relative">
                  <Bar data={chartData} options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: { x: { stacked: true }, y: { stacked: true } },
                  }} />
                </div>
              )}
            </>
          ) : (
            <p role="status" className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              {issues.length > 0
                ? 'Kết quả sẽ hiển thị sau khi đầu vào Master Data hợp lệ.'
                : error ?? 'Đang tính TCO cho đúng sản phẩm và kỳ forecast đã chọn…'}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function InputSummary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="break-words font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function LeadTimeAssumptionField({
  value,
  sourceValue,
  onChange,
}: {
  value: number | null;
  sourceValue: number | null;
  onChange: (value: string) => void;
}) {
  const status = value === null
    ? 'Chưa có giả định hợp lệ; cần nhập giá trị.'
    : value === sourceValue && sourceValue !== null
      ? 'Giả định mặc định từ primary supplier; chưa xác minh supplier là Global.'
      : 'Giả định đã chỉnh sửa/nhập thủ công.';

  return (
    <label className="block space-y-1">
      <span className="block text-slate-600">LT Global (ngày) — scenario assumption</span>
      <span className="block text-[10px] text-slate-500">{status}</span>
      <input
        type="number"
        min="0"
        step="1"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
      />
    </label>
  );
}

function FormulaExplanation({
  label,
  formula,
  output,
}: {
  label: string;
  formula: string;
  output: string;
}) {
  return (
    <p>
      <strong>{label}:</strong> <code>{formula}</code> — <strong>Kết quả:</strong> {output}
    </p>
  );
}

function NumField({
  label,
  fieldKey,
  value,
  step = '1',
  isDefault,
  onChange,
}: {
  label: string;
  fieldKey: AssumptionKey;
  value: number;
  step?: string;
  isDefault: boolean;
  onChange: (key: AssumptionKey, value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="block text-slate-600">{label}</span>
      <span className="block text-[10px] text-slate-500">
        {isDefault ? 'Giả định mặc định' : 'Đã chỉnh sửa'}
      </span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(event) => onChange(fieldKey, event.target.value)}
        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
      />
    </label>
  );
}

function FormulaRow({
  label,
  formula,
  valueA,
  valueB,
}: {
  label: string;
  formula: string;
  valueA: number;
  valueB: number;
}) {
  return (
    <tr className="border-b border-slate-100 align-top">
      <td className="p-2 font-medium">{label}</td>
      <td className="p-2 text-slate-600">{formula}</td>
      <td className="p-2 text-right">{formatCurrency(valueA)}</td>
      <td className="p-2 text-right">{formatCurrency(valueB)}</td>
    </tr>
  );
}

function MiniStat({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId?: string;
}) {
  return (
    <div data-testid={testId} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-bold text-slate-900">{value}</div>
    </div>
  );
}
