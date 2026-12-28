import React from 'react';
import { Link } from 'react-router-dom';

export const UnauthorizedPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <h1 className="text-4xl font-bold text-slate-800 mb-2">403</h1>
      <p className="text-slate-600 mb-6">
        Bạn không có quyền truy cập chức năng này.
      </p>
      <Link
        to="/"
        className="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-medium hover:bg-blue-700"
      >
        Quay về trang chủ
      </Link>
    </div>
  );
};