import React, { useState } from 'react';
import { ImportResult } from '../api/masterData';

interface ImportModalProps {
  isOpen: boolean;
  title: string;
  sampleColumns: string[];
  onClose: () => void;
  onUpload: (file: File) => Promise<ImportResult>;
  onSuccess: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  title,
  sampleColumns,
  onClose,
  onUpload,
  onSuccess,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    setFile(null);
    setResult(null);
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg('Vui lòng chọn file .csv, .xlsx hoặc .xls');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const res = await onUpload(file);
      setResult(res);
      if (res.successCount > 0) onSuccess();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message ?? 'Import thất bại, vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <button
            onClick={handleClose}
            className="rounded px-2 py-1 text-gray-500 hover:bg-gray-100"
          >
            ✕
          </button>
        </div>

        <p className="mb-3 text-sm text-gray-600">
          Cột hỗ trợ:{' '}
          <span className="font-mono text-xs text-gray-800">{sampleColumns.join(', ')}</span>
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full rounded-lg border border-gray-300 p-2 text-sm"
          />

          {errorMsg && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>
          )}

          {result && (
            <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
              <div className="flex gap-4 text-sm font-medium">
                <span>Tổng dòng: {result.totalRows}</span>
                <span className="text-green-700">Thành công: {result.successCount}</span>
                <span className="text-red-700">Lỗi: {result.failedCount}</span>
              </div>

              {result.errors.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded border border-red-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-red-50 text-red-800">
                      <tr>
                        <th className="px-3 py-2">Dòng</th>
                        <th className="px-3 py-2">Trường</th>
                        <th className="px-3 py-2">Lỗi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.errors.map((err, idx) => (
                        <tr key={idx} className="border-t border-red-100">
                          <td className="px-3 py-1.5 font-mono">{err.row}</td>
                          <td className="px-3 py-1.5 font-mono">{err.field ?? '-'}</td>
                          <td className="px-3 py-1.5 text-red-700">{err.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={loading || !file}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Đang xử lý...' : 'Tải lên & Import'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};