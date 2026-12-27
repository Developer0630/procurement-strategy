import { useState } from 'react';
import { Activity, ExternalLink, LayoutGrid, Menu, X } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { envConfig } from '@/config/env';

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={closeSidebar}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            PS
          </div>
          <div className="brand-text">
            <span className="brand-title">{envConfig.appName}</span>
            <span className="brand-subtitle">Logistics Governance</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <div className="nav-section-label">Platform</div>
          <NavLink
            to="/"
            end
            onClick={closeSidebar}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <LayoutGrid size={17} />
            <span>Overview</span>
          </NavLink>

          <NavLink
            to="/status"
            onClick={closeSidebar}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Activity size={17} />
            <span>System Status</span>
          </NavLink>

          <div className="nav-section-label">Documentation</div>
          <a
            href={envConfig.swaggerUrl}
            target="_blank"
            rel="noreferrer"
            className="nav-link"
          >
            <ExternalLink size={17} />
            <span>API Docs (Swagger)</span>
          </a>
        </nav>

        <div className="sidebar-footer">
          Phase 0 Foundation &middot; v{envConfig.appVersion}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <span className="topbar-title">Procurement Strategy Workspace</span>
          </div>

          <div className="topbar-right">
            <span className="badge badge-neutral">Phase 0</span>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
