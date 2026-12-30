import React, { useEffect, useMemo, useState } from 'react';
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
import { procureFitApi } from '../api/procurefit.api';
import { Link } from 'react-router-dom';
import { SwotAlignmentTab } from '../components/procurefit/SwotAlignmentTab';
import { TcoSimulatorTab } from '../components/procurefit/TcoSimulatorTab';
import { StrategyGateTab } from '../components/procurefit/StrategyGateTab';
ChartJS.register(LinearScale, PointElement, ArcElement, Tooltip, Legend);

type TabKey = 'dashboard' | 'items' | 'swot' | 'tco' | 'strategy';

const DEMO_ITEMS = [
    {
        code: 'RM-PP-001',
        name: 'PP Resin (Hạt nhựa nguyên sinh)',
        unit: 'kg',
        unitPrice: 28000,
        annualQty: 178571,
        supplierCount: 1,
        leadTimeDays: 30,
        supplyRisk: 'High',
        criticality: 'High',
    },
    {
        code: 'RM-MB-004',
        name: 'Hạt màu Masterbatch tiêu chuẩn',
        unit: 'kg',
        unitPrice: 65000,
        annualQty: 26000,
        supplierCount: 4,
        leadTimeDays: 10,
        supplyRisk: 'Low',
        criticality: 'High',
    },
    {
        code: 'PT-MLD-009',
        name: 'Linh kiện khuôn ép chính xác',
        unit: 'bộ',
        unitPrice: 45000000,
        annualQty: 14,
        supplierCount: 1,
        leadTimeDays: 45,
        supplyRisk: 'High',
        criticality: 'Medium',
    },
    {
        code: 'PK-CTN-012',
        name: 'Thùng carton 5 lớp đóng gói',
        unit: 'cái',
        unitPrice: 18500,
        annualQty: 32000,
        supplierCount: 5,
        leadTimeDays: 5,
        supplyRisk: 'Low',
        criticality: 'Low',
    },
];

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
const fmtVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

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
    const [items, setItems] = useState(DEMO_ITEMS);
    const [dataSource, setDataSource] = useState<'api' | 'demo'>('demo');
    const [loadingItems, setLoadingItems] = useState(true);
    const [selectedCode, setSelectedCode] = useState(DEMO_ITEMS[0].code);
    const [kraljicData, setKraljicData] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [hasNoConflict, setHasNoConflict] = useState(false);
    const [pendingSwotCount, setPendingSwotCount] = useState(0);
    const [conflictCount, setConflictCount] = useState(0);
    const selectedItem = items.find((i) => i.code === selectedCode) ?? items[0];
    const [itemSearch, setItemSearch] = useState('');
    const [itemRiskFilter, setItemRiskFilter] = useState<'ALL' | 'High' | 'Medium' | 'Low'>('ALL');

    const filteredItems = useMemo(() => {
        const q = itemSearch.trim().toLowerCase();
        return items.filter((i) => {
            const matchText =
                !q ||
                i.code.toLowerCase().includes(q) ||
                i.name.toLowerCase().includes(q);
            const matchRisk =
                itemRiskFilter === 'ALL' ||
                String(i.supplyRisk ?? '').toLowerCase() === itemRiskFilter.toLowerCase();
            return matchText && matchRisk;
        });
    }, [items, itemSearch, itemRiskFilter]);

    const handleExportCsv = () => {
        const headers = ['Code', 'Name', 'Unit', 'UnitPrice', 'AnnualQty', 'AnnualSpend', 'SupplierCount', 'LeadTimeDays', 'SupplyRisk', 'KraljicCategory'];
        const rows = filteredItems.map((i) => {
            const k = kraljicData.find((x) => x.code === i.code);
            return [
                i.code,
                `"${String(i.name).replace(/"/g, '""')}"`,
                i.unit,
                i.unitPrice,
                i.annualQty,
                Math.round(i.unitPrice * i.annualQty),
                i.supplierCount,
                i.leadTimeDays,
                i.supplyRisk,
                k?.category ?? '',
            ].join(',');
        });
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
            .getMasterItems()
            .then((realItems) => {
                if (realItems.length > 0) {
                    setItems(realItems);
                    setSelectedCode(realItems[0].code);
                    setDataSource('api');
                }
            })
            .catch((err) => {
                console.warn('Không tải được Master Data, dùng DEMO_ITEMS:', err);
                setDataSource('demo');
            })
            .finally(() => setLoadingItems(false));
    }, []);
    useEffect(() => {
        if (!items.length) return;
        setLoading(true);
        procureFitApi
            .kraljicRelative(items)
            .then((res: any) => {
                const list = Array.isArray(res) ? res : (res?.items ?? res?.data ?? []);
                setKraljicData(list);
            })
            .catch((err: any) => console.error('Kraljic API error:', err))
            .finally(() => setLoading(false));
    }, [items]);

    const totalSpend = useMemo(
        () => kraljicData.reduce((s, i) => s + (i.spend || 0), 0),
        [kraljicData],
    );
    const highRiskCount = useMemo(
        () =>
            kraljicData.filter(
                (i) => i.category === 'Strategic' || i.category === 'Bottleneck',
            ).length,
        [kraljicData],
    );

    const maxSpend = Math.max(...kraljicData.map((i) => i.spend || 0), 1);

    const bubbleData = {
        datasets: [
            {
                label: 'Mặt hàng',
                data: kraljicData.map((i) => ({
                    x: i.supplyRisk,
                    y: i.profitImpact,
                    r: Math.max(9, Math.min(26, 9 + Math.sqrt((i.spend || 0) / maxSpend) * 18)),
                    code: i.code,
                    name: i.name,
                    category: i.category,
                    spend: i.spend,
                })),
                backgroundColor: kraljicData.map((i) => `${CAT_COLORS[i.category]}cc`),
                borderColor: kraljicData.map((i) => CAT_COLORS[i.category]),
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
        kraljicData.forEach((i) => {
            b[i.category] = (b[i.category] || 0) + (i.spend || 0);
        });
        return b;
    }, [kraljicData]);

    const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
        { key: 'dashboard', label: 'Tổng quan & Kraljic', icon: <LayoutDashboard className="w-4 h-4" /> },
        { key: 'items', label: 'Danh mục hàng hóa', icon: <Package className="w-4 h-4" /> },
        { key: 'swot', label: 'SWOT & Alignment Gap', icon: <Layers className="w-4 h-4" /> },
        { key: 'tco', label: 'TCO & Switching Cost', icon: <Calculator className="w-4 h-4" /> },
        { key: 'strategy', label: 'Đề xuất chiến lược', icon: <Compass className="w-4 h-4" /> },
    ];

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
                            ABC Plastics • Ngành nhựa • Việt Nam • Đang chọn: <strong>{selectedCode}</strong>
                        </p>
                        <span
                            className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${dataSource === 'api'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                        >
                            {loadingItems ? 'Đang tải...' : dataSource === 'api' ? 'Dữ liệu thật (DB)' : 'Dữ liệu Demo'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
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
                {activeTab === 'dashboard' && (
                    <>
                        {/* 5 KPI Cards */}
                        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                            <KpiCard label="Tổng mặt hàng" val={items.length} sub="Danh mục active" />
                            <KpiCard
                                label="Tổng chi tiêu / năm"
                                val={`${(totalSpend / 1e9).toFixed(2)} tỷ`}
                                sub="VNĐ ước tính"
                                color="text-indigo-700"
                            />
                            <KpiCard
                                label="Rủi ro cao"
                                val={highRiskCount}
                                sub="Strategic & Bottleneck"
                                color="text-rose-600"
                            />
                            <KpiCard label="Thẻ SWOT chờ duyệt" val={pendingSwotCount} sub="Suggested" color="text-amber-600" />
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
                                    ) : (
                                        <Bubble data={bubbleData} options={bubbleOptions} plugins={[kraljicQuadrantPlugin]} />
                                    )}
                                </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
                                <h2 className="text-base font-bold text-slate-900">Phân bổ chi tiêu năm</h2>
                                <p className="text-xs text-slate-500 mb-3">Tỷ trọng theo nhóm Kraljic</p>
                                <div className="h-56 relative">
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
                                </div>
                                <div className="mt-4 space-y-1.5 text-xs">
                                    {Object.entries(buckets).map(([k, v]) => {
                                        const pct = totalSpend > 0 ? ((v / totalSpend) * 100).toFixed(1) : '0.0';
                                        return (
                                            <div key={k} className="flex justify-between">
                                                <span className="text-slate-600">{k}</span>
                                                <span className="font-semibold text-slate-800">
                                                    {fmtM(v)} ({pct}%)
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
                                        {kraljicData.map((i) => (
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
                                                <td className="py-2.5 px-3 text-right font-medium">{fmtVnd(i.spend)}</td>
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
                                        ))}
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
                                        <th className="py-2 px-3 text-right">Chi tiêu / năm</th>
                                        <th className="py-2 px-3 text-center">NCC / LT</th>
                                        <th className="py-2 pl-3 text-right">Hành động</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredItems.map((i) => {
                                        const k = kraljicData.find((x) => x.code === i.code);
                                        const spend = i.unitPrice * i.annualQty;
                                        return (
                                            <tr key={i.code} className={i.code === selectedCode ? 'bg-indigo-50/40' : 'hover:bg-slate-50'}>
                                                <td className="py-2.5 pr-3">
                                                    <div className="font-semibold text-slate-900">{i.name}</div>
                                                    <div className="text-xs text-slate-500">{i.code}</div>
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
                                                <td className="py-2.5 px-3 text-right">{fmtVnd(i.unitPrice)}</td>
                                                <td className="py-2.5 px-3 text-right">{i.annualQty.toLocaleString('vi-VN')} {i.unit}</td>
                                                <td className="py-2.5 px-3 text-right font-medium">{fmtM(spend)}</td>
                                                <td className="py-2.5 px-3 text-center text-xs">{i.supplierCount} NCC • {i.leadTimeDays}d</td>
                                                <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                                                    <button
                                                        onClick={() => { setSelectedCode(i.code); setActiveTab('swot'); }}
                                                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
                                                    >
                                                        SWOT
                                                    </button>
                                                    <button
                                                        onClick={() => { setSelectedCode(i.code); setActiveTab('tco'); }}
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
                        onConflictChange={setHasNoConflict}
                        onConflictCountChange={setConflictCount}
                        onPendingSwotChange={setPendingSwotCount}
                    />
                )}
                {activeTab === 'tco' && <TcoSimulatorTab defaultItem={selectedItem} />}
                {activeTab === 'strategy' && (
                    <StrategyGateTab
                        defaultItem={selectedItem}
                        hasNoAlignmentConflict={hasNoConflict}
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

function PlaceholderCard({ title, desc }: { title: string; desc: string }) {
    return (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm">
            <h2 className="font-bold text-slate-900">{title}</h2>
            <p className="text-slate-500 mt-1">{desc}</p>
        </div>
    );
}