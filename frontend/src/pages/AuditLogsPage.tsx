import { useEffect, useState, useCallback } from 'react';
import { getAuditLogs, type AuditLogItem } from '../api/audit-logs.api';

const ACTION_OPTIONS = [
  '',
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'CHANGE_PASSWORD',
  'CREATE_USER',
  'UPDATE_USER',
  'LOCK_USER',
  'ACTIVATE_USER',
  'RESET_PASSWORD',
];

function getActionBadgeClass(action: string): string {
  if (action.includes('FAILED') || action.includes('LOCK')) {
    return 'bg-red-100 text-red-700 border-red-200';
  }
  if (action.includes('CREATE') || action.includes('ACTIVATE')) {
    return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  }
  if (action.includes('UPDATE') || action.includes('PASSWORD')) {
    return 'bg-amber-100 text-amber-700 border-amber-200';
  }
  if (action === 'LOGIN' || action === 'LOGOUT') {
    return 'bg-blue-100 text-blue-700 border-blue-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function formatDetails(details: AuditLogItem['details']): string {
  if (!details) return '{}';
  if (typeof details === 'string') {
    try {
      return JSON.stringify(JSON.parse(details), null, 2);
    } catch {
      return details;
    }
  }
  return JSON.stringify(details, null, 2);
}

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 15;

  const [actionFilter, setActionFilter] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [userIdFilter, setUserIdFilter] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAuditLogs({
        page,
        limit,
        action: actionFilter || undefined,
        entityType: entityTypeFilter.trim() || undefined,
        userId: userIdFilter.trim() || undefined,
      });
      setLogs(res.data);
      setTotal(res.total);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không tải được danh sách audit logs';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [page, limit, actionFilter, entityTypeFilter, userIdFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const handleResetFilters = () => {
    setActionFilter('');
    setEntityTypeFilter('');
    setUserIdFilter('');
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Audit Logs</h1>
          <p className="text-sm text-slate-600">
            Nhật ký hoạt động hệ thống ({total} bản ghi)
          </p>
        </div>
        <button
          type="button"
          onClick={fetchLogs}
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Làm mới
        </button>
      </div>

      {/* Bộ lọc */}
      <div className="mb-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Hành động (Action)
          </label>
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">Tất cả</option>
            {ACTION_OPTIONS.filter(Boolean).map((action) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Đối tượng (Entity Type)
          </label>
          <input
            type="text"
            placeholder="VD: USER"
            value={entityTypeFilter}
            onChange={(e) => {
              setEntityTypeFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            User ID
          </label>
          <input
            type="text"
            placeholder="Nhập UUID người dùng..."
            value={userIdFilter}
            onChange={(e) => {
              setUserIdFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={handleResetFilters}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Xóa bộ lọc
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Bảng dữ liệu */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Hành động</th>
                <th className="px-4 py-3">Người thực hiện</th>
                <th className="px-4 py-3">Đối tượng</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Không có bản ghi nào phù hợp.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${getActionBadgeClass(
                          log.action,
                        )}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {log.user?.email ? (
                        <div>
                          <div className="font-medium text-slate-900">
                            {log.user.fullName || log.user.email}
                          </div>
                          <div className="text-xs text-slate-500">{log.user.email}</div>
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-slate-500">
                          {log.userId || 'System / Anonymous'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div className="font-medium">{log.entityType || '-'}</div>
                      {log.entityId && (
                        <div className="font-mono text-xs text-slate-500">
                          {log.entityId}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                      {log.ipAddress || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="rounded-md px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                      >
                        Xem JSON
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <span>
            Trang {page} / {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      {/* Modal xem chi tiết JSON */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Chi tiết Audit Log
              </h2>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Đóng
              </button>
            </div>

            <div className="mb-4 grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-2">
              <div>
                <span className="font-semibold">Action:</span> {selectedLog.action}
              </div>
              <div>
                <span className="font-semibold">Thời gian:</span>{' '}
                {new Date(selectedLog.createdAt).toLocaleString('vi-VN')}
              </div>
              <div>
                <span className="font-semibold">IP:</span>{' '}
                {selectedLog.ipAddress || '-'}
              </div>
              <div className="truncate">
                <span className="font-semibold">User Agent:</span>{' '}
                {selectedLog.userAgent || '-'}
              </div>
            </div>

            <pre className="max-h-80 overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">
              {formatDetails(selectedLog.details)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default AuditLogsPage;