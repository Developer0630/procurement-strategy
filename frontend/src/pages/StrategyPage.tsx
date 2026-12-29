import { useEffect, useState } from 'react';
import {
    KraljicItem,
    OptionCriteriaScores,
    StrategyOption,
    StrategyRecommendation,
    SwotAnalysis,
    strategyApi,
} from '../api/strategy';

type TabKey = 'swot' | 'kraljic' | 'options' | 'recommendations';

const QUADRANT_STYLE: Record<string, string> = {
    STRATEGIC: 'bg-red-100 text-red-700 border-red-200',
    LEVERAGE: 'bg-blue-100 text-blue-700 border-blue-200',
    BOTTLENECK: 'bg-amber-100 text-amber-800 border-amber-200',
    NON_CRITICAL: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

export default function StrategyPage() {
    const [tab, setTab] = useState<TabKey>('swot');
    const [period, setPeriod] = useState('2026-Q4');
    const [loading, setLoading] = useState(false);

    const [swots, setSwots] = useState<SwotAnalysis[]>([]);
    const [kraljic, setKraljic] = useState<KraljicItem[]>([]);
    const [options, setOptions] = useState<StrategyOption[]>([]);
    const [recs, setRecs] = useState<StrategyRecommendation[]>([]);

    const [swotTitle, setSwotTitle] = useState('Phân tích SWOT Nguồn cung Q4/2026');
    const [optName, setOptName] = useState('');
    const [optType, setOptType] = useState<StrategyOption['sourcingType']>('MULTI_SOURCE');
    const [scores, setScores] = useState<OptionCriteriaScores>({
        price: 8,
        quality: 8,
        capacity: 7,
        leadTime: 7,
        logisticsCost: 7,
        risk: 8,
    });
    const [weights, setWeights] = useState<OptionCriteriaScores>({
        price: 25,
        quality: 20,
        capacity: 15,
        leadTime: 15,
        logisticsCost: 15,
        risk: 10,
    });
    const [pros, setPros] = useState('');
    const [cons, setCons] = useState('');
    const [riskNotes, setRiskNotes] = useState('');

    const loadAll = async () => {
        setLoading(true);
        try {
            const [s, k, o, r] = await Promise.all([
                strategyApi.getSwot(),
                strategyApi.getKraljic(period),
                strategyApi.getOptions(),
                strategyApi.getRecommendations(),
            ]);
            setSwots(s);
            setKraljic(k);
            setOptions(o);
            setRecs(r);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, [period]);

    const handleGenerateSwot = async () => {
        await strategyApi.generateSwot({ title: swotTitle, period });
        await loadAll();
    };

    const handleClassifyKraljic = async () => {
        await strategyApi.classifyKraljic(period);
        await loadAll();
    };

    const handleCreateOption = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!optName.trim()) return;
        await strategyApi.createOption({
            name: optName.trim(),
            sourcingType: optType,
            criteriaScores: scores,
            weights,
            pros: pros.trim() || undefined,
            cons: cons.trim() || undefined,
            riskNotes: riskNotes.trim() || undefined,
        });
        setOptName('');
        setPros('');
        setCons('');
        setRiskNotes('');
        await loadAll();
    };

    const handleGenerateRecs = async () => {
        await strategyApi.generateRecommendations(period, swots[0]?.id);
        await loadAll();
    };

    const exportRecsCsv = () => {
        const header = ['Mã hàng', 'Tên hàng', 'Nhóm Kraljic', 'Tiêu đề chiến lược', 'Loại', 'Lợi ích kỳ vọng', 'Rủi ro chính', 'Kế hoạch hành động'];
        const rows = recs.map((r) => [
            r.item?.code ?? '',
            r.item?.name ?? '',
            r.quadrant ?? '',
            r.strategyTitle,
            r.strategyType,
            r.expectedBenefits,
            r.keyRisks,
            r.actionPlan ?? '',
        ]);
        const csv = '\uFEFF' + [header, ...rows].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `strategy-recommendations-${period}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const latestSwot = swots[0];

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Phân tích & Đề xuất Chiến lược Mua sắm</h1>
                    <p className="text-sm text-slate-500">SWOT, Ma trận Kraljic, Chấm điểm phương án & Đề xuất hành động</p>
                </div>
                <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-slate-600">Kỳ phân tích:</label>
                    <input
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                        className="border rounded-lg px-3 py-1.5 text-sm w-32"
                    />
                </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-slate-200">
                {([
                    ['swot', '1. SWOT'],
                    ['kraljic', '2. Ma trận Kraljic'],
                    ['options', '3. Phương án & Chấm điểm'],
                    ['recommendations', '4. Đề xuất chiến lược'],
                ] as [TabKey, string][]).map(([key, label]) => (
                    <button
                        key={key}
                        onClick={() => setTab(key)}
                        className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${tab === key
                            ? 'border-blue-600 text-blue-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {loading && <div className="text-sm text-slate-500">Đang tải dữ liệu...</div>}

            {/* TAB 1: SWOT */}
            {tab === 'swot' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap gap-3 items-center bg-white p-4 rounded-xl border">
                        <input
                            value={swotTitle}
                            onChange={(e) => setSwotTitle(e.target.value)}
                            className="border rounded-lg px-3 py-2 text-sm flex-1 min-w-64"
                            placeholder="Tiêu đề phân tích SWOT"
                        />
                        <button
                            onClick={handleGenerateSwot}
                            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
                        >
                            Tạo SWOT tự động
                        </button>
                    </div>

                    {latestSwot ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                                <h3 className="font-semibold text-emerald-800 mb-2">Strengths (Điểm mạnh)</h3>
                                <ul className="list-disc pl-5 text-sm text-emerald-900 space-y-1">
                                    {latestSwot.strengths.map((x, i) => <li key={i}>{x}</li>)}
                                </ul>
                            </div>
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                                <h3 className="font-semibold text-amber-800 mb-2">Weaknesses (Điểm yếu)</h3>
                                <ul className="list-disc pl-5 text-sm text-amber-900 space-y-1">
                                    {latestSwot.weaknesses.map((x, i) => <li key={i}>{x}</li>)}
                                </ul>
                            </div>
                            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                                <h3 className="font-semibold text-blue-800 mb-2">Opportunities (Cơ hội)</h3>
                                <ul className="list-disc pl-5 text-sm text-blue-900 space-y-1">
                                    {latestSwot.opportunities.map((x, i) => <li key={i}>{x}</li>)}
                                </ul>
                            </div>
                            <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                                <h3 className="font-semibold text-red-800 mb-2">Threats (Thách thức)</h3>
                                <ul className="list-disc pl-5 text-sm text-red-900 space-y-1">
                                    {latestSwot.threats.map((x, i) => <li key={i}>{x}</li>)}
                                </ul>
                            </div>
                        </div>
                    ) : (
                        <p className="text-sm text-slate-500">Chưa có bản phân tích SWOT nào. Bấm "Tạo SWOT tự động" để sinh từ dữ liệu Master Data.</p>
                    )}
                </div>
            )}

            {/* TAB 2: KRALJIC */}
            {tab === 'kraljic' && (
                <div className="space-y-4">
                    <div className="flex justify-end">
                        <button
                            onClick={handleClassifyKraljic}
                            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
                        >
                            Chạy phân loại Kraljic ({period})
                        </button>
                    </div>

                    {/* Ma trận Kraljic 2x2 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {([
                            ['BOTTLENECK', 'Nút thắt (Bottleneck)', 'Tác động thấp • Rủi ro cao', 'bg-amber-50 border-amber-200 text-amber-900'],
                            ['STRATEGIC', 'Chiến lược (Strategic)', 'Tác động cao • Rủi ro cao', 'bg-red-50 border-red-200 text-red-900'],
                            ['NON_CRITICAL', 'Không trọng yếu (Non-critical)', 'Tác động thấp • Rủi ro thấp', 'bg-emerald-50 border-emerald-200 text-emerald-900'],
                            ['LEVERAGE', 'Đòn bẩy (Leverage)', 'Tác động cao • Rủi ro thấp', 'bg-blue-50 border-blue-200 text-blue-900'],
                        ] as const).map(([key, title, subtitle, cls]) => {
                            const itemsInQuad = kraljic.filter((k) => k.quadrant === key);
                            return (
                                <div key={key} className={`border rounded-xl p-4 min-h-36 ${cls}`}>
                                    <div className="flex items-center justify-between mb-2">
                                        <div>
                                            <h3 className="font-semibold text-sm">{title}</h3>
                                            <p className="text-xs opacity-80">{subtitle}</p>
                                        </div>
                                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/70">
                                            {itemsInQuad.length}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {itemsInQuad.map((k) => (
                                            <span
                                                key={k.id}
                                                title={`Tác động: ${k.impactScore}/5 | Rủi ro: ${k.riskScore}/5`}
                                                className="text-xs bg-white/80 border border-black/10 rounded-md px-2 py-1"
                                            >
                                                {k.item?.code} — {k.item?.name}
                                            </span>
                                        ))}
                                        {itemsInQuad.length === 0 && (
                                            <span className="text-xs opacity-60 italic">Chưa có mặt hàng</span>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Bảng chi tiết */}
                    <div className="bg-white border rounded-xl overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-slate-600">
                                <tr>
                                    <th className="p-3 text-left">Mã hàng</th>
                                    <th className="p-3 text-left">Tên hàng</th>
                                    <th className="p-3 text-right">Chi tiêu (VND)</th>
                                    <th className="p-3 text-center">Tác động (/5)</th>
                                    <th className="p-3 text-center">Rủi ro (/5)</th>
                                    <th className="p-3 text-center">Nhóm Kraljic</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {kraljic.map((k) => (
                                    <tr key={k.id}>
                                        <td className="p-3 font-medium">{k.item?.code}</td>
                                        <td className="p-3">{k.item?.name}</td>
                                        <td className="p-3 text-right">{Number(k.totalSpend).toLocaleString('vi-VN')}</td>
                                        <td className="p-3 text-center">{k.impactScore}</td>
                                        <td className="p-3 text-center">{k.riskScore}</td>
                                        <td className="p-3 text-center">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${QUADRANT_STYLE[k.quadrant] ?? ''}`}>
                                                {k.quadrant}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                                {kraljic.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="p-6 text-center text-slate-500">Chưa có dữ liệu phân loại cho kỳ {period}.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB 3: OPTIONS */}
            {tab === 'options' && (
                <div className="space-y-4">
                    <form onSubmit={handleCreateOption} className="bg-white border rounded-xl p-4 space-y-3">
                        <h3 className="font-semibold text-slate-800">Thêm phương án sourcing mới</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <input
                                value={optName}
                                onChange={(e) => setOptName(e.target.value)}
                                placeholder="Tên phương án (vd: Đa nguồn Nội địa + Hàn Quốc)"
                                className="border rounded-lg px-3 py-2 text-sm"
                                required
                            />
                            <select
                                value={optType}
                                onChange={(e) => setOptType(e.target.value as StrategyOption['sourcingType'])}
                                className="border rounded-lg px-3 py-2 text-sm"
                            >
                                <option value="SINGLE_SOURCE">Single Source</option>
                                <option value="MULTI_SOURCE">Multi Source</option>
                                <option value="DOMESTIC">Domestic</option>
                                <option value="INTERNATIONAL">International</option>
                                <option value="HYBRID">Hybrid</option>
                            </select>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                            {(Object.keys(scores) as (keyof OptionCriteriaScores)[]).map((k) => (
                                <label key={k} className="text-xs text-slate-600 flex flex-col gap-1">
                                    <span className="capitalize">{k} (0–10)</span>
                                    <input
                                        type="number"
                                        min={0}
                                        max={10}
                                        step={0.5}
                                        value={scores[k]}
                                        onChange={(e) => setScores({ ...scores, [k]: Number(e.target.value) })}
                                        className="border rounded px-2 py-1 text-sm"
                                    />
                                </label>
                            ))}
                        </div>
                        <div className="pt-2 border-t">
                            <p className="text-xs font-medium text-slate-600 mb-2">
                                Trọng số từng tiêu chí (tổng hiện tại: {Object.values(weights).reduce((a, b) => a + b, 0)}%)
                            </p>
                            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                                {(Object.keys(weights) as (keyof OptionCriteriaScores)[]).map((k) => (
                                    <label key={k} className="text-xs text-slate-600 flex flex-col gap-1">
                                        <span className="capitalize">{k} (%)</span>
                                        <input
                                            type="number"
                                            min={0}
                                            max={100}
                                            value={weights[k]}
                                            onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                                            className="border rounded px-2 py-1 text-sm"
                                        />
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2">
                            <input
                                value={pros}
                                onChange={(e) => setPros(e.target.value)}
                                placeholder="Ưu điểm chính"
                                className="border rounded-lg px-3 py-2 text-sm"
                            />
                            <input
                                value={cons}
                                onChange={(e) => setCons(e.target.value)}
                                placeholder="Hạn chế cần cân nhắc"
                                className="border rounded-lg px-3 py-2 text-sm"
                            />
                            <input
                                value={riskNotes}
                                onChange={(e) => setRiskNotes(e.target.value)}
                                placeholder="Ghi chú rủi ro"
                                className="border rounded-lg px-3 py-2 text-sm"
                            />
                        </div>
                        <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">
                            Lưu & Tính điểm trọng số
                        </button>
                    </form>

                    <div className="bg-white border rounded-xl overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-slate-600">
                                <tr>
                                    <th className="p-3 text-left">Phương án</th>
                                    <th className="p-3 text-left">Loại</th>
                                    <th className="p-3 text-center">Giá</th>
                                    <th className="p-3 text-center">Chất lượng</th>
                                    <th className="p-3 text-center">Năng lực</th>
                                    <th className="p-3 text-center">Lead time</th>
                                    <th className="p-3 text-center">Logistics</th>
                                    <th className="p-3 text-center">An toàn rủi ro</th>
                                    <th className="p-3 text-center">Điểm trọng số</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {options.map((o) => (
                                    <tr key={o.id} className={o.isRecommended ? 'bg-emerald-50/50' : ''}>
                                        <td className="p-3 font-medium">{o.name}</td>
                                        <td className="p-3">{o.sourcingType}</td>
                                        <td className="p-3 text-center">{o.criteriaScores.price}</td>
                                        <td className="p-3 text-center">{o.criteriaScores.quality}</td>
                                        <td className="p-3 text-center">{o.criteriaScores.capacity}</td>
                                        <td className="p-3 text-center">{o.criteriaScores.leadTime}</td>
                                        <td className="p-3 text-center">{o.criteriaScores.logisticsCost}</td>
                                        <td className="p-3 text-center">{o.criteriaScores.risk}</td>
                                        <td className="p-3 text-center font-bold text-blue-700">{o.weightedScore}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB 4: RECOMMENDATIONS */}
            {tab === 'recommendations' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap justify-end gap-2">
                        <button
                            onClick={handleGenerateRecs}
                            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
                        >
                            Sinh đề xuất chiến lược
                        </button>
                        <button
                            onClick={exportRecsCsv}
                            disabled={recs.length === 0}
                            className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                        >
                            Xuất CSV báo cáo
                        </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                        {recs.map((r) => (
                            <div key={r.id} className="bg-white border rounded-xl p-4 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="font-semibold text-slate-900">{r.strategyTitle}</h3>
                                    {r.quadrant && (
                                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${QUADRANT_STYLE[r.quadrant] ?? ''}`}>
                                            {r.quadrant}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-slate-600">{r.rationale}</p>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t">
                                    <div><span className="font-semibold text-emerald-700">Lợi ích:</span> {r.expectedBenefits}</div>
                                    <div><span className="font-semibold text-red-700">Rủi ro:</span> {r.keyRisks}</div>
                                    <div><span className="font-semibold text-blue-700">Kế hoạch:</span> {r.actionPlan}</div>
                                </div>
                            </div>
                        ))}
                        {recs.length === 0 && (
                            <p className="text-sm text-slate-500">Chưa có đề xuất nào. Hãy chạy phân loại Kraljic trước rồi bấm "Sinh đề xuất chiến lược".</p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}