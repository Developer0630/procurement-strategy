import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    LayoutDashboard,
    Package,
    Layers,
    Calculator,
    Compass,
    ArrowRight,
    Download,
    Printer,
} from 'lucide-react';
import {
    Chart as ChartJS,
    LinearScale,
    PointElement,
    ArcElement,
    Tooltip,
    Legend,
    type ChartOptions,
} from 'chart.js';
import { Bubble, Doughnut } from 'react-chartjs-2';
import {
    procureFitApi,
    type KraljicRelativeResult,
    type ProcureFitItem,
    type KraljicRelativeItem,
} from '../api/procurefit.api';
import {
    getCurrentKraljicCategory,
    getForecastPeriods,
    mapProcureFitItems,
    matchesProcureFitItemSearch,
    type ProcureFitMasterData,
} from '../api/procurefit-data';
import { Link } from 'react-router-dom';
import { SwotAlignmentTab } from '../components/procurefit/SwotAlignmentTab';
import { TcoSimulatorTab } from '../components/procurefit/TcoSimulatorTab';
import { StrategyGateTab } from '../components/procurefit/StrategyGateTab';
import { TowsDecisionTab } from '../components/procurefit/TowsDecisionTab';
import { companyProfileApi } from '../api/company-profile.api';
import {
    CompanyProfileHeaderStatus,
    type CompanyProfileHeaderState,
} from '../components/procurefit/CompanyProfileHeaderStatus';
ChartJS.register(LinearScale, PointElement, ArcElement, Tooltip, Legend);

type TabKey = 'dashboard' | 'items' | 'swot' | 'tco' | 'strategy' | 'tows-decision';

const CAT_COLORS: Record<string, string> = {
    Strategic: '#e11d48',
    Leverage: '#4f46e5',
    Bottleneck: '#d97706',
    'Non-critical': '#059669',
};

const CAT_BADGE: Record<string, string> = {
    Strategic: 'bg-rose-50 text-rose-700 border-rose-200',
    Leverage: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Bottleneck: 'bg-amber-50 text-amber-700 border-amber-200',
    'Non-critical': 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const fmtM = (n: number) =>
    `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
const fmtAmount = (n: number, currency: string | null) =>
    `${Math.round(n).toLocaleString('vi-VN')}${currency ? ` ${currency}` : ''}`;
const fmtNullableNumber = (n: number | null) =>
    n === null ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

function itemDataStatus(item: ProcureFitItem, period: string): string {
    if (!period) return 'Chưa chọn kỳ phân tích.';
    return item.dataIssues.length > 0
        ? item.dataIssues.map((issue) => issue.message).join(' ')
        : 'Đủ dữ liệu phân tích.';
}

type OperationalItem = ProcureFitItem & {
    code: string;
    name: string;
    unitPrice: number;
    annualQty: number;
    leadTimeDays: number;
};

function hasOperationalInputs(item: ProcureFitItem | undefined): item is OperationalItem {
    return item !== undefined &&
        typeof item.code === 'string' &&
        item.code.trim() !== '' &&
        typeof item.name === 'string' &&
        item.name.trim() !== '' &&
        item.unitPrice !== null &&
        item.annualQty !== null &&
        item.leadTimeDays !== null;
}

const kraljicQuadrantPlugin = {
    id: 'kraljicQuadrant',
    beforeDatasetsDraw(chart: any) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales?.x || !scales?.y) return;

        const xMid = scales.x.getPixelForValue(55);
        const yMid = scales.y.getPixelForValue(55);
        const { left, right, top, bottom } = chartArea;

        ctx.save();

        // Tô nền nhẹ 4 góc (X = Supply Risk, Y = Profit Impact)
        const fills = [
            { x: left, y: top, w: xMid - left, h: yMid - top, color: 'rgba(79, 70, 229, 0.05)' },     // Leverage (trên trái)
            { x: xMid, y: top, w: right - xMid, h: yMid - top, color: 'rgba(225, 29, 72, 0.06)' },    // Strategic (trên phải)
            { x: left, y: yMid, w: xMid - left, h: bottom - yMid, color: 'rgba(5, 150, 105, 0.05)' }, // Non-critical (dưới trái)
            { x: xMid, y: yMid, w: right - xMid, h: bottom - yMid, color: 'rgba(217, 119, 6, 0.06)' },// Bottleneck (dưới phải)
        ];
        fills.forEach((f) => {
            ctx.fillStyle = f.color;
            ctx.fillRect(f.x, f.y, f.w, f.h);
        });

        // Đường kẻ nét đứt tại ngưỡng 55 / 55
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);

        ctx.beginPath();
        ctx.moveTo(xMid, top);
        ctx.lineTo(xMid, bottom);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(left, yMid);
        ctx.lineTo(right, yMid);
        ctx.stroke();

        // Nhãn 4 vùng trực tiếp trên chart
        ctx.setLineDash([]);
        ctx.font = 'bold 11px sans-serif';

        ctx.fillStyle = '#4338ca';
        ctx.textAlign = 'left';
        ctx.fillText('LEVERAGE', left + 8, top + 16);

        ctx.fillStyle = '#be123c';
        ctx.textAlign = 'right';
        ctx.fillText('STRATEGIC', right - 8, top + 16);

        ctx.fillStyle = '#047857';
        ctx.textAlign = 'left';
        ctx.fillText('NON-CRITICAL', left + 8, bottom - 8);

        ctx.fillStyle = '#b45309';
        ctx.textAlign = 'right';
        ctx.fillText('BOTTLENECK', right - 8, bottom - 8);

        ctx.restore();
    },
};

export default function ProcureFitPage() {
    const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
    const [masterData, setMasterData] = useState<ProcureFitMasterData | null>(null);
    const [dataLoadError, setDataLoadError] = useState<string | null>(null);
    const [loadingItems, setLoadingItems] = useState(true);
    const [analysisPeriod, setAnalysisPeriod] = useState('');
    const [selectedCode, setSelectedCode] = useState('');
    const [companyProfileState, setCompanyProfileState] = useState<CompanyProfileHeaderState>({
        status: 'loading',
    });
    const [kraljicData, setKraljicData] = useState<KraljicRelativeResult[]>([]);
    const [kraljicDataKey, setKraljicDataKey] = useState<string | null>(null);
    const [kraljicError, setKraljicError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [hasNoConflict, setHasNoConflict] = useState(false);
    const [conflictCount, setConflictCount] = useState(0);
    const forecasts = masterData?.forecasts ?? [];
    const items = useMemo(
        () =>
            masterData
                ? mapProcureFitItems(
                    masterData.items,
                    masterData.forecasts,
                    masterData.riskAssessments,
                    analysisPeriod || null,
                )
                : [],
        [masterData, analysisPeriod],
    );
    const availablePeriods = useMemo(() => getForecastPeriods(forecasts), [forecasts]);
    const analysisKey = JSON.stringify([
        analysisPeriod,
        items.map((item) => item.analysisInput),
    ]);
    const selectedItem = items.find((i) => i.code === selectedCode) ?? items[0];
    const currencies = new Set(
        items.map((item) => item.currency).filter((currency): currency is string => currency !== null),
    );
    const currencyMismatch = currencies.size > 1;
    const analysisCurrency = currencies.size === 1 ? [...currencies][0] : null;
    const incompleteItems = items.filter((item) => item.analysisInput === null);
    const canClassify =
        masterData !== null &&
        analysisPeriod !== '' &&
        items.length > 0 &&
        incompleteItems.length === 0 &&
        !currencyMismatch;
    const analysisBlockMessage = !masterData
        ? 'Master Data chưa được tải.'
        : !analysisPeriod
            ? availablePeriods.length === 0
                ? 'Chưa có kỳ Spend Forecast để phân tích.'
                : 'Hãy chọn kỳ Spend Forecast để bắt đầu phân tích.'
            : items.length === 0
                ? 'Danh mục hàng hóa không có dữ liệu.'
                : currencyMismatch
                    ? 'Forecast của kỳ này dùng nhiều tiền tệ. Hãy chuẩn hóa tiền tệ trước khi so sánh spend.'
                    : incompleteItems.length > 0
                        ? `${incompleteItems.length} mặt hàng thiếu hoặc có dữ liệu phân tích không hợp lệ. Xem chi tiết ở danh mục hàng hóa.`
                        : null;
    const kraljicReady =
        canClassify &&
        !loading &&
        kraljicError === null &&
        kraljicData.length === items.length &&
        kraljicDataKey === analysisKey;
    const [itemSearch, setItemSearch] = useState('');
    const [itemRiskFilter, setItemRiskFilter] = useState<'ALL' | 'High' | 'Medium' | 'Low'>('ALL');

    const loadCompanyProfile = useCallback(async () => {
        setCompanyProfileState({ status: 'loading' });
        try {
            const profile = await companyProfileApi.get();
            setCompanyProfileState(
                profile ? { status: 'configured', profile } : { status: 'unconfigured' },
            );
        } catch (error: unknown) {
            console.error('Company Profile loading failed:', error);
            setCompanyProfileState({ status: 'error' });
        }
    }, []);

    useEffect(() => {
        void loadCompanyProfile();
    }, [loadCompanyProfile]);

    const filteredItems = useMemo(() => {
        return items.filter((i) => {
            const matchText = matchesProcureFitItemSearch(i, itemSearch);
            const matchRisk =
                itemRiskFilter === 'ALL' ||
                i.supplyRisk?.toLowerCase() === itemRiskFilter.toLowerCase();
            return matchText && matchRisk;
        });
    }, [items, itemSearch, itemRiskFilter]);

    const handleExportCsv = () => {
        const rows = filteredItems.map((i) => {
            return [
                i.code ?? '',
                `"${String(i.name ?? '').replace(/"/g, '""')}"`,
                i.unit ?? '',
                i.unitPrice ?? '',
                i.annualQty ?? '',
                i.logisticsCost ?? '',
                i.forecastTotalSpend ?? '',
                i.currency ?? '',
                i.supplierCount ?? '',
                i.leadTimeDays ?? '',
                i.supplyRisk ?? '',
                i.dataIssues.join('; '),
                getCurrentKraljicCategory(kraljicData, i.code, analysisKey, kraljicDataKey),
            ].join(',');
        });
        const headers = [
            'Code', 'Name', 'Unit', 'UnitPrice', 'AnnualQty', 'LogisticsCost',
            'ForecastTotalSpend', 'Currency', 'SupplierCount', 'LeadTimeDays',
            'SupplyRisk', 'DataIssues', 'KraljicCategory',
        ];
        const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `procurefit-items-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };
    useEffect(() => {
        procureFitApi
            .loadMasterData()
            .then((data) => {
                setMasterData(data);
                setDataLoadError(null);
            })
            .catch((error: unknown) => {
                setMasterData(null);
                setDataLoadError(
                    error instanceof Error ? error.message : 'Không thể tải dữ liệu Master Data.',
                );
                console.error('ProcureFit Master Data loading failed:', error);
            })
            .finally(() => setLoadingItems(false));
    }, []);

    useEffect(() => {
        if (!items.some((item) => item.code === selectedCode)) {
            const firstValidCode = items.find((item) => item.code !== null)?.code ?? '';
            if (selectedCode !== firstValidCode) setSelectedCode(firstValidCode);
        }
    }, [items, selectedCode]);

    useEffect(() => {
        if (analysisPeriod && !availablePeriods.includes(analysisPeriod)) {
            setAnalysisPeriod('');
        }
    }, [analysisPeriod, availablePeriods]);

    useEffect(() => {
        if (!canClassify) {
            setKraljicData([]);
            setKraljicDataKey(null);
            setKraljicError(null);
            setLoading(false);
            return;
        }

        const inputs: KraljicRelativeItem[] = items.flatMap(
            (item) => item.analysisInput ?? [],
        );
        if (inputs.length !== items.length) return;
        let cancelled = false;
        setLoading(true);
        setKraljicDataKey(null);
        setKraljicError(null);
        procureFitApi
            .kraljicRelative(inputs)
            .then((result) => {
                if (!cancelled) {
                    setKraljicData(result);
                    setKraljicDataKey(analysisKey);
                }
            })
            .catch((error: unknown) => {
                if (!cancelled) {
                    setKraljicData([]);
                    setKraljicDataKey(null);
                    setKraljicError(
                        error instanceof Error ? error.message : 'Không thể phân loại Kraljic.',
                    );
                    console.error('Kraljic API error:', error);
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [analysisKey, canClassify, items]);

    const totalSpend = useMemo(
        () => kraljicReady ? kraljicData.reduce((sum, item) => sum + item.spend, 0) : null,
        [kraljicData, kraljicReady],
    );
    const forecastTotalSpend = useMemo(
        () =>
            kraljicReady
                ? items.reduce((sum, item) => sum + (item.forecastTotalSpend ?? 0), 0)
                : null,
        [items, kraljicReady],
    );
    const highRiskCount = useMemo(
        () => kraljicReady
            ? kraljicData.filter(
                (item) => item.category === 'Strategic' || item.category === 'Bottleneck',
            ).length
            : null,
        [kraljicData, kraljicReady],
    );

    const maxSpend = Math.max(...kraljicData.map((item) => item.spend), 1);

    const bubbleData = {
        datasets: [
            {
                label: 'Mặt hàng',
                data: kraljicData.map((item) => ({
                    x: item.supplyRisk,
                    y: item.profitImpact,
                    r: Math.max(9, Math.min(26, 9 + Math.sqrt(item.spend / maxSpend) * 18)),
                    code: item.code,
                    name: item.name,
                    category: item.category,
                    spend: item.spend,
                })),
                backgroundColor: kraljicData.map((item) => `${CAT_COLORS[item.category]}cc`),
                borderColor: kraljicData.map((item) => CAT_COLORS[item.category]),
                borderWidth: 2,
            },
        ],
    };

    const bubbleOptions: ChartOptions<'bubble'> = {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_, els) => {
            if (els.length) {
                const d = bubbleData.datasets[0].data[els[0].index];
                setSelectedCode(d.code);
                setActiveTab('swot');
            }
        },
        scales: {
            x: { min: 0, max: 105, title: { display: true, text: 'Supply Risk (0–100)' } },
            y: { min: 0, max: 105, title: { display: true, text: 'Profit Impact (0–100)' } },
        },
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (ctx) => {
                        const p: any = ctx.raw;
                        return `${p.name} (${p.category}) — Risk: ${p.x}, Impact: ${p.y}, ${fmtM(p.spend)}`;
                    },
                },
            },
        },
    };

    const buckets = useMemo(() => {
        const b: Record<string, number> = {
            Strategic: 0,
            Leverage: 0,
            Bottleneck: 0,
            'Non-critical': 0,
        };
        kraljicData.forEach((item) => {
            b[item.category] = (b[item.category] || 0) + item.spend;
        });
        return b;
    }, [kraljicData]);

    const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
        { key: 'dashboard', label: 'Tổng quan & Kraljic', icon: <LayoutDashboard className="w-4 h-4" /> },
        { key: 'items', label: 'Danh mục hàng hóa', icon: <Package className="w-4 h-4" /> },
        { key: 'swot', label: 'SWOT & Alignment Gap', icon: <Layers className="w-4 h-4" /> },
        { key: 'tco', label: 'TCO & Switching Cost', icon: <Calculator className="w-4 h-4" /> },
        { key: 'strategy', label: 'Đề xuất chiến lược', icon: <Compass className="w-4 h-4" /> },
        { key: 'tows-decision', label: 'TOWS & AI Quyết định', icon: <ArrowRight className="w-4 h-4" /> },
    ];
    const dataSourceLabel = loadingItems
        ? 'Đang tải Master Data...'
        : dataLoadError
            ? 'Lỗi tải dữ liệu'
            : masterData
                ? 'Dữ liệu thật (Master Data API)'
                : 'Chưa có dữ liệu';

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 print:bg-white">
            {/* Header */}
            <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-lg font-bold tracking-tight text-slate-900">
                            ProcureFit AI
                        </h1>
                        <p className="text-xs text-slate-500">
                            <CompanyProfileHeaderStatus
                                state={companyProfileState}
                                onRetry={() => void loadCompanyProfile()}
                            />
                            {selectedCode && <> • Đang chọn: <strong>{selectedCode}</strong></>}
                        </p>
                        <span
                            className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${masterData
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : dataLoadError
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                        >
                            {dataSourceLabel}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Link
                            to="/company-profile"
                            className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                            Hồ sơ doanh nghiệp
                        </Link>
                        <button
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white"
                        >
                            <Printer className="w-3.5 h-3.5" /> In / PDF
                        </button>
                    </div>
                </div>

                {/* 5 Tabs */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-2.5 overflow-x-auto">
                    <nav className="flex items-center gap-1.5 min-w-max">
                        {tabs.map((t) => (
                            <button
                                key={t.key}
                                onClick={() => setActiveTab(t.key)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition ${activeTab === t.key
                                    ? 'bg-indigo-600 text-white shadow-sm'
                                    : 'text-slate-600 hover:bg-slate-100'
                                    }`}
                            >
                                {t.icon} {t.label}
                            </button>
                        ))}
                    </nav>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
                {dataLoadError && (
                    <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                        {dataLoadError}
                    </p>
                )}
                {(activeTab === 'dashboard' ||
                    activeTab === 'items' ||
                    activeTab === 'tco' ||
                    activeTab === 'strategy') && (
                    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">Kỳ phân tích Kraljic</h2>
                            <p className="text-xs text-slate-500">
                                Chỉ dùng forecast thuộc kỳ được chọn; không gộp nhiều kỳ.
                            </p>
                        </div>
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                            <span>Kỳ Spend Forecast</span>
                            <select
                                value={analysisPeriod}
                                onChange={(event) => setAnalysisPeriod(event.target.value)}
                                disabled={loadingItems || availablePeriods.length === 0}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:bg-slate-100"
                            >
                                <option value="">Chọn kỳ...</option>
                                {availablePeriods.map((period) => (
                                    <option key={period} value={period}>{period}</option>
                                ))}
                            </select>
                        </label>
                    </section>
                )}
                {activeTab === 'dashboard' && (
                    <>
                        {/* 5 KPI Cards */}
                        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                            <KpiCard label="Tổng mặt hàng" val={items.length} sub="Danh mục từ Master Data" />
                            <KpiCard
                                label="Spend Kraljic"
                                val={totalSpend === null ? '—' : fmtAmount(totalSpend, analysisCurrency)}
                                sub={analysisPeriod ? `${analysisPeriod}; chưa gồm logistics` : 'Chưa chọn kỳ'}
                                color="text-indigo-700"
                            />
                            <KpiCard
                                label="Forecast tổng"
                                val={forecastTotalSpend === null ? '—' : fmtAmount(forecastTotalSpend, analysisCurrency)}
                                sub={analysisPeriod ? `${analysisPeriod}; gồm logistics` : 'Chưa chọn kỳ'}
                                color="text-blue-700"
                            />
                            <KpiCard
                                label="Rủi ro cao"
                                val={highRiskCount ?? '—'}
                                sub="Strategic & Bottleneck"
                                color="text-rose-600"
                            />
                            <KpiCard label="Điểm lệch phòng ban" val={conflictCount} sub="Gap ≥ 2 cần họp" color="text-rose-600" />
                        </div>

                        {/* Kraljic Bubble + Spend Doughnut */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                            <div className="bg-white border border-slate-200 rounded-2xl p-5 lg:col-span-2">
                                <div className="flex items-center justify-between mb-3">
                                    <div>
                                        <h2 className="text-base font-bold text-slate-900">
                                            Ma trận Kraljic (Tương đối theo danh mục)
                                        </h2>
                                        <p className="text-xs text-slate-500">
                                            Dữ liệu từ API <code>/api/v1/strategy/kraljic/relative</code> • Nhấn vào điểm để mở SWOT
                                        </p>
                                    </div>
                                    <span className="text-[11px] font-medium px-2 py-1 rounded-md bg-slate-100 text-slate-600">
                                        Ngưỡng: ≥ 55
                                    </span>
                                </div>
                                <div className="h-80 relative">
                                    {loading ? (
                                        <div className="h-full flex items-center justify-center text-sm text-slate-400">
                                            Đang tính ma trận...
                                        </div>
                                    ) : kraljicError ? (
                                        <div role="alert" className="flex h-full items-center justify-center text-sm text-rose-700">
                                            {kraljicError}
                                        </div>
                                    ) : !kraljicReady ? (
                                        <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-600">
                                            {analysisBlockMessage}
                                        </div>
                                    ) : (
                                        <Bubble data={bubbleData} options={bubbleOptions} plugins={[kraljicQuadrantPlugin]} />
                                    )}
                                </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
                                <h2 className="text-base font-bold text-slate-900">Phân bổ chi tiêu năm</h2>
                                <p className="text-xs text-slate-500 mb-3">
                                    Spend Kraljic theo nhóm • không gồm logistics
                                </p>
                                <div className="h-56 relative">
                                    {kraljicReady ? (
                                        <Doughnut
                                            data={{
                                                labels: Object.keys(buckets),
                                                datasets: [
                                                    {
                                                        data: Object.values(buckets),
                                                        backgroundColor: ['#e11d48', '#4f46e5', '#d97706', '#059669'],
                                                        borderWidth: 0,
                                                    },
                                                ],
                                            }}
                                            options={{ responsive: true, maintainAspectRatio: false, cutout: '66%' }}
                                        />
                                    ) : (
                                        <div className="flex h-full items-center justify-center text-center text-sm text-slate-500">
                                            {analysisBlockMessage}
                                        </div>
                                    )}
                                </div>
                                <div className="mt-4 space-y-1.5 text-xs">
                                    {Object.entries(buckets).map(([k, v]) => {
                                        const pct = totalSpend !== null && totalSpend > 0
                                            ? `${((v / totalSpend) * 100).toFixed(1)}%`
                                            : '—';
                                        return (
                                            <div key={k} className="flex justify-between">
                                                <span className="text-slate-600">{k}</span>
                                                <span className="font-semibold text-slate-800">
                                                    {kraljicReady ? `${fmtM(v)} (${pct})` : '—'}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Summary Table */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-5">
                            <div className="flex items-center justify-between mb-3">
                                <h2 className="text-base font-bold text-slate-900">Tóm tắt danh mục & Cảnh báo ưu tiên</h2>
                                <button
                                    onClick={() => setActiveTab('items')}
                                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
                                >
                                    Quản lý danh mục <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-200 text-slate-500 text-xs">
                                            <th className="py-2 pr-3 font-semibold">Mặt hàng</th>
                                            <th className="py-2 px-3 font-semibold">Nhóm Kraljic</th>
                                            <th className="py-2 px-3 font-semibold text-right">Chi tiêu/năm</th>
                                            <th className="py-2 px-3 font-semibold text-center">Impact / Risk</th>
                                            <th className="py-2 px-3 font-semibold text-center">NCC / LT</th>
                                            <th className="py-2 pl-3 font-semibold text-right">Hành động</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {kraljicReady ? kraljicData.map((i) => (
                                            <tr key={i.code} className="hover:bg-slate-50">
                                                <td className="py-2.5 pr-3">
                                                    <div className="font-semibold text-slate-900">{i.name}</div>
                                                    <div className="text-xs text-slate-500">{i.code}</div>
                                                </td>
                                                <td className="py-2.5 px-3">
                                                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border ${CAT_BADGE[i.category]}`}>
                                                        {i.category}
                                                    </span>
                                                </td>
                                                <td className="py-2.5 px-3 text-right font-medium">{fmtAmount(i.spend, analysisCurrency)}</td>
                                                <td className="py-2.5 px-3 text-center text-xs">
                                                    <span className="font-semibold text-indigo-700">{i.profitImpact}</span> /{' '}
                                                    <span className="font-semibold text-rose-600">{i.supplyRisk}</span>
                                                </td>
                                                <td className="py-2.5 px-3 text-center text-xs">
                                                    {i.supplierCount} NCC • {i.leadTimeDays}d
                                                </td>
                                                <td className="py-2.5 pl-3 text-right">
                                                    <button
                                                        onClick={() => {
                                                            setSelectedCode(i.code);
                                                            setActiveTab('strategy');
                                                        }}
                                                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                                    >
                                                        Phân tích
                                                    </button>
                                                </td>
                                            </tr>
                                        )) : (
                                            <tr>
                                                <td colSpan={6} className="py-6 text-center text-sm text-slate-500">
                                                    {analysisBlockMessage ?? (kraljicError ? 'Không thể tải kết quả phân loại.' : 'Đang chờ kết quả Kraljic.')}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}

                {activeTab === 'items' && (
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base font-bold text-slate-900">
                                    Danh mục hàng hóa đang phân tích ({filteredItems.length}/{items.length})
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Tìm kiếm, lọc theo rủi ro nguồn cung, xuất CSV hoặc nhảy thẳng vào phân tích.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    onClick={handleExportCsv}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                >
                                    <Download className="w-3.5 h-3.5" /> Xuất CSV
                                </button>
                                <Link
                                    to="/master-data"
                                    className="text-xs font-medium px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                >
                                    Mở Master Data (CRUD & Import)
                                </Link>
                            </div>
                        </div>

                        {/* Thanh tìm kiếm & lọc */}
                        <div className="flex flex-wrap items-center gap-2.5">
                            <input
                                type="text"
                                value={itemSearch}
                                onChange={(e) => setItemSearch(e.target.value)}
                                placeholder="Tìm theo mã hoặc tên mặt hàng..."
                                className="flex-1 min-w-[220px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                            />
                            <select
                                value={itemRiskFilter}
                                onChange={(e) => setItemRiskFilter(e.target.value as any)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-700"
                            >
                                <option value="ALL">Tất cả mức rủi ro</option>
                                <option value="High">Rủi ro cao (High)</option>
                                <option value="Medium">Trung bình (Medium)</option>
                                <option value="Low">Thấp (Low)</option>
                            </select>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                                        <th className="py-2 pr-3">Mã / Tên</th>
                                        <th className="py-2 px-3">Nhóm Kraljic</th>
                                        <th className="py-2 px-3 text-right">Đơn giá</th>
                                        <th className="py-2 px-3 text-right">SL / năm</th>
                                        <th className="py-2 px-3 text-right">Logistics</th>
                                        <th className="py-2 px-3 text-right">Forecast tổng (gồm logistics)</th>
                                        <th className="py-2 px-3 text-center">NCC / LT</th>
                                        <th className="py-2 px-3">Trạng thái phân tích</th>
                                        <th className="py-2 pl-3 text-right">Hành động</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredItems.length === 0 ? (
                                        <tr>
                                            <td colSpan={9} className="py-6 text-center text-sm text-slate-500">
                                                {loadingItems
                                                    ? 'Đang tải danh mục...'
                                                    : dataLoadError
                                                        ? 'Không thể hiển thị danh mục khi API tải thất bại.'
                                                        : items.length === 0
                                                            ? 'Master Data chưa có mặt hàng.'
                                                            : 'Không có mặt hàng khớp bộ lọc.'}
                                            </td>
                                        </tr>
                                    ) : filteredItems.map((i, index) => {
                                        const k = kraljicReady
                                            ? kraljicData.find((x) => x.code === i.code)
                                            : undefined;
                                        return (
                                            <tr key={i.id ?? i.code ?? index} className={i.code === selectedCode ? 'bg-indigo-50/40' : 'hover:bg-slate-50'}>
                                                <td className="py-2.5 pr-3">
                                                    <div className="font-semibold text-slate-900">{i.name ?? 'Thiếu tên hàng hóa'}</div>
                                                    <div className="text-xs text-slate-500">{i.code ?? 'Thiếu mã hàng hóa'}</div>
                                                </td>
                                                <td className="py-2.5 px-3">
                                                    {k?.category ? (
                                                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border ${CAT_BADGE[k.category]}`}>
                                                            {k.category}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-3 text-right">
                                                    {i.unitPrice === null ? '—' : fmtAmount(i.unitPrice, i.currency)}
                                                </td>
                                                <td className="py-2.5 px-3 text-right">
                                                    {i.annualQty === null
                                                        ? '—'
                                                        : `${fmtNullableNumber(i.annualQty)}${i.unit ? ` ${i.unit}` : ''}`}
                                                </td>
                                                <td className="py-2.5 px-3 text-right">
                                                    {i.logisticsCost === null ? '—' : fmtAmount(i.logisticsCost, i.currency)}
                                                </td>
                                                <td className="py-2.5 px-3 text-right font-medium">
                                                    {i.forecastTotalSpend === null ? '—' : fmtAmount(i.forecastTotalSpend, i.currency)}
                                                </td>
                                                <td className="py-2.5 px-3 text-center text-xs">
                                                    {i.supplierCount === null ? '—' : `${i.supplierCount} NCC`}
                                                    {' • '}
                                                    {i.leadTimeDays === null ? '—' : `${i.leadTimeDays}d`}
                                                </td>
                                                <td className="py-2.5 px-3 text-xs">
                                                    <span
                                                        title={itemDataStatus(i, analysisPeriod)}
                                                        className={i.analysisInput ? 'text-emerald-700' : 'text-amber-700'}
                                                    >
                                                        {i.analysisInput ? 'Đủ dữ liệu' : i.dataIssues.some((issue) => issue.kind === 'invalid') ? 'Dữ liệu không hợp lệ' : 'Thiếu dữ liệu'}
                                                    </span>
                                                    {!i.analysisInput && (
                                                        <ul className="mt-1 list-disc pl-4 text-slate-600">
                                                            {(!analysisPeriod
                                                                ? ['Chưa chọn kỳ phân tích.']
                                                                : i.dataIssues.map((issue) => issue.message)
                                                            ).map((message) => <li key={message}>{message}</li>)}
                                                        </ul>
                                                    )}
                                                </td>
                                                <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                                                    <button
                                                        onClick={() => { if (i.code !== null) { setSelectedCode(i.code); setActiveTab('swot'); } }}
                                                        disabled={i.code === null}
                                                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
                                                    >
                                                        SWOT
                                                    </button>
                                                    <button
                                                        onClick={() => { if (i.code !== null) { setSelectedCode(i.code); setActiveTab('tco'); } }}
                                                        disabled={i.code === null}
                                                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700"
                                                    >
                                                        Mô phỏng TCO
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                {activeTab === 'swot' && (
                    <SwotAlignmentTab
                        selectedCode={selectedCode}
                        selectedItem={selectedItem}
                        period={analysisPeriod}
                        onConflictChange={setHasNoConflict}
                        onConflictCountChange={setConflictCount}
                    />
                )}
                {activeTab === 'tco' && (
                    selectedItem ? (
                        <TcoSimulatorTab
                            item={selectedItem}
                            period={analysisPeriod}
                        />
                    ) : (
                        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                            Chưa có sản phẩm để mở TCO.
                        </p>
                    )
                )}
                {activeTab === 'strategy' && (
                    selectedItem &&
                    selectedItem.id !== null &&
                    hasOperationalInputs(selectedItem) ? (
                        <StrategyGateTab
                            key={selectedItem.id}
                            defaultItem={{
                                id: selectedItem.id,
                                code: selectedItem.code,
                                name: selectedItem.name,
                                unitPrice: selectedItem.unitPrice,
                                annualQty: selectedItem.annualQty,
                                leadTimeDays: selectedItem.leadTimeDays,
                            }}
                            period={analysisPeriod}
                            hasNoAlignmentConflict={hasNoConflict}
                        />
                    ) : (
                        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                            {!analysisPeriod
                                ? 'Chọn kỳ Spend Forecast để tải đầu vào chiến lược.'
                                : 'Phân tích chiến lược cần đơn giá, số lượng năm và lead time hợp lệ cho mặt hàng đang chọn.'}
                        </p>
                    )
                )}
                {activeTab === 'tows-decision' && (
                    <TowsDecisionTab
                        selectedItemId={selectedItem?.id ?? null}
                        period={analysisPeriod}
                    />
                )}
            </main>
        </div>
    );
}

function KpiCard({
    label,
    val,
    sub,
    color = 'text-slate-900',
}: {
    label: string;
    val: string | number;
    sub: string;
    color?: string;
}) {
    return (
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="text-xs font-medium text-slate-500">{label}</div>
            <div className={`text-2xl font-bold mt-1 ${color}`}>{val}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
        </div>
    );
}
