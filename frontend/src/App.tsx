import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { RoleCode } from './types/auth';
import { UsersPage } from './pages/UsersPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { MasterDataPage } from './pages/MasterDataPage';

import ProcureFitPage from './pages/ProcureFitPage';
import { CompanyProfilePage } from './pages/CompanyProfilePage';

const DashboardPlaceholder: React.FC = () => {
  const { user, logout, hasRole } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="font-semibold text-slate-800">
            Logistics Procurement DSS
          </h1>
          <p className="text-xs text-slate-500">
            {user?.fullName} ({user?.roles.join(', ')})
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm">
          <Link to="/strategy" className="text-blue-600 hover:underline">
            Chiến lược
          </Link>
          <Link to="/company-profile" className="text-blue-600 hover:underline">
            Hồ sơ doanh nghiệp
          </Link>
          

          {hasRole(RoleCode.SYSTEM_ADMIN) && (
            <>
              <Link to="/admin/users" className="text-blue-600 hover:underline">
                Quản lý người dùng
              </Link>
              <Link
                to="/admin/audit-logs"
                className="text-blue-600 hover:underline"
              >
                Audit Logs
              </Link>
              <Link to="/master-data" className="text-blue-600 hover:underline">
                Master Data
              </Link>
            </>
          )}
          <Link to="/change-password" className="text-slate-700 hover:underline">
            Đổi mật khẩu
          </Link>
          <button
            onClick={logout}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-100"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-lg font-medium text-slate-800">
            Xin chào, {user?.fullName}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Xác thực JWT và phân quyền RBAC trên Frontend đã hoạt động.
          </p>
        </div>
      </main>
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Routes yêu cầu đăng nhập */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<DashboardPlaceholder />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
            <Route path="/strategy" element={<ProcureFitPage />} />
            <Route path="/company-profile" element={<CompanyProfilePage />} />
            
          </Route>

          {/* Routes chỉ dành cho SYSTEM_ADMIN */}
          <Route
            element={<ProtectedRoute allowedRoles={[RoleCode.SYSTEM_ADMIN]} />}
          >
            <Route path="/admin/users" element={<UsersPage />} />
            <Route path="/admin/audit-logs" element={<AuditLogsPage />} />
            <Route path="/master-data" element={<MasterDataPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;