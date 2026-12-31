import React, { useEffect, useState } from 'react';
import {
  ItemCategory,
  masterDataApi,
  ProcurementItem,
  Supplier,
} from '../api/masterData';
import { ImportModal } from '../components/ImportModal';
import { ProcurementItemFormModal } from '../components/ProcurementItemFormModal';
import { SpendForecastManager } from '../components/SpendForecastManager';
import { SupplyRiskManager } from '../components/SupplyRiskManager';

type TabKey = 'categories' | 'suppliers' | 'items' | 'forecasts' | 'risks';
type ImportTabKey = Exclude<TabKey, 'forecasts' | 'risks'>;

const IMPORT_CONFIG: Record<
  ImportTabKey,
  { title: string; columns: string[] }
> = {
  categories: {
    title: 'Import Nhóm hàng hóa',
    columns: ['code', 'name', 'description', 'isActive'],
  },
  suppliers: {
    title: 'Import Nhà cung cấp',
    columns: [
      'code',
      'name',
      'country',
      'isDomestic',
      'qualityScore',
      'onTimeDeliveryRate',
      'avgLeadTimeDays',
      'capacityScore',
    ],
  },
  items: {
    title: 'Import Hàng hóa mua sắm',
    columns: [
      'code',
      'name',
      'categoryCode',
      'unit',
      'isCriticalToProduction',
      'productionImpactScore',
      'primarySupplierCode',
      'status',
    ],
  },
};

export const MasterDataPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('categories');
  const [categories, setCategories] = useState<ItemCategory[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items, setItems] = useState<ProcurementItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProcurementItem | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [catData, supData, itemData] = await Promise.all([
        masterDataApi.getCategories(),
        masterDataApi.getSuppliers(),
        masterDataApi.getItems(),
      ]);
      setCategories(catData);
      setSuppliers(supData);
      setItems(itemData);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Không thể tải dữ liệu Master Data.');
      console.error('Master Data loading failed:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpload = (file: File) => {
    if (activeTab === 'categories') return masterDataApi.importCategories(file);
    if (activeTab === 'suppliers') return masterDataApi.importSuppliers(file);
    if (activeTab === 'items') return masterDataApi.importItems(file);
    return Promise.reject(new Error('Import không được hỗ trợ cho các tab này.'));
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quản lý Dữ liệu Nền (Master Data)</h1>
          <p className="text-sm text-gray-500">
            Dữ liệu đầu vào cho phân tích SWOT, Ma trận Kraljic và đánh giá chiến lược mua hàng.
          </p>
        </div>

        <button
          onClick={() => setImportOpen(true)}
          disabled={activeTab === 'forecasts' || activeTab === 'risks'}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Import CSV / Excel
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        {([
          { key: 'categories', label: `Nhóm hàng (${categories.length})` },
          { key: 'suppliers', label: `Nhà cung cấp (${suppliers.length})` },
          { key: 'items', label: `Hàng hóa (${items.length})` },
          { key: 'forecasts', label: 'Spend Forecast' },
          { key: 'risks', label: 'Supply Risk' },
        ] as { key: TabKey; label: string }[]).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              activeTab === tab.key
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loadError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {loadError}
        </p>
      )}

      {!loading && activeTab === 'items' && (
        <div className="flex justify-end">
          <button
            onClick={() => {
              setEditingItem(null);
              setItemFormOpen(true);
            }}
            disabled={categories.length === 0}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Thêm hàng hóa
          </button>
        </div>
      )}

      {/* Tables */}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Đang tải dữ liệu...</div>
        ) : activeTab === 'categories' ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Mã</th>
                <th className="px-4 py-3">Tên nhóm hàng</th>
                <th className="px-4 py-3">Mô tả</th>
                <th className="px-4 py-3">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-gray-400">
                    Chưa có nhóm hàng nào. Hãy bấm Import CSV / Excel để thêm nhanh.
                  </td>
                </tr>
              ) : (
                categories.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono font-medium">{c.code}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                    <td className="px-4 py-3 text-gray-600">{c.description || '-'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          c.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {c.isActive ? 'Hoạt động' : 'Tạm ngưng'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : activeTab === 'suppliers' ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Mã NCC</th>
                <th className="px-4 py-3">Tên nhà cung cấp</th>
                <th className="px-4 py-3">Quốc gia</th>
                <th className="px-4 py-3">Chất lượng</th>
                <th className="px-4 py-3">Đúng hạn (%)</th>
                <th className="px-4 py-3">Lead time (ngày)</th>
                <th className="px-4 py-3">Năng lực</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {suppliers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                    Chưa có nhà cung cấp nào.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono font-medium">{s.code}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{s.name}</td>
                    <td className="px-4 py-3">{s.country}</td>
                    <td className="px-4 py-3">{s.qualityScore}</td>
                    <td className="px-4 py-3">{s.onTimeDeliveryRate}%</td>
                    <td className="px-4 py-3">{s.avgLeadTimeDays}</td>
                    <td className="px-4 py-3">{s.capacityScore}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : activeTab === 'items' ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Mã hàng</th>
                <th className="px-4 py-3">Tên hàng hóa</th>
                <th className="px-4 py-3">Nhóm hàng</th>
                <th className="px-4 py-3">ĐVT</th>
                <th className="px-4 py-3">Criticality / ảnh hưởng SX</th>
                <th className="px-4 py-3">NCC chính</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                    Chưa có hàng hóa nào.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono font-medium">{item.code}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{item.name}</td>
                    <td className="px-4 py-3">{item.category?.name ?? '-'}</td>
                    <td className="px-4 py-3">{item.unit}</td>
                    <td className="px-4 py-3">
                      <div>{item.isCriticalToProduction ? 'Critical' : 'Không critical'}</div>
                      <div className="text-xs text-gray-500">{item.productionImpactScore}/5</div>
                    </td>
                    <td className="px-4 py-3">{item.primarySupplier?.name ?? '-'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          item.status.toUpperCase() === 'ACTIVE'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setEditingItem(item);
                          setItemFormOpen(true);
                        }}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        Chỉnh sửa
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : activeTab === 'forecasts' ? (
          <div className="p-4">
            <SpendForecastManager items={items} />
          </div>
        ) : (
          <div className="p-4">
            <SupplyRiskManager items={items} />
          </div>
        )}
      </div>

      {activeTab !== 'forecasts' && activeTab !== 'risks' && (
        <ImportModal
          isOpen={importOpen}
          title={IMPORT_CONFIG[activeTab].title}
          sampleColumns={IMPORT_CONFIG[activeTab].columns}
          onClose={() => setImportOpen(false)}
          onUpload={handleUpload}
          onSuccess={loadData}
        />
      )}
      {itemFormOpen && (
        <ProcurementItemFormModal
          item={editingItem}
          categories={categories}
          suppliers={suppliers}
          onClose={() => setItemFormOpen(false)}
          onSaved={loadData}
        />
      )}
    </div>
  );
};