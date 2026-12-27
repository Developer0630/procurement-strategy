import { Database, Layers, RefreshCw, Server, Shield } from 'lucide-react';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useHealthStatus } from '@/hooks/useHealthStatus';

interface ModuleRow {
  module: string;
  phase: string;
  responsibility: string;
  status: 'Active' | 'Scaffolded' | 'Planned';
}

const ARCHITECTURE_MODULES: ModuleRow[] = [
  {
    module: 'Health Module',
    phase: 'Phase 0',
    responsibility: 'Liveness, readiness, and live database probe',
    status: 'Active',
  },
  {
    module: 'Database Module',
    phase: 'Phase 0',
    responsibility: 'TypeORM portable setup (MySQL 8.4 / PostgreSQL 17), migrations',
    status: 'Active',
  },
  {
    module: 'Users Module',
    phase: 'Phase 0',
    responsibility: 'Structural entity & repository skeleton',
    status: 'Scaffolded',
  },
  {
    module: 'Auth Module',
    phase: 'Phase 1',
    responsibility: 'Authentication, session management, and RBAC',
    status: 'Scaffolded',
  },
  {
    module: 'Business Strategy Modules',
    phase: 'Phase 2+',
    responsibility: 'Domain analysis & decision support workflows',
    status: 'Planned',
  },
];

function getBadgeTone(status: ModuleRow['status']) {
  if (status === 'Active') return 'success';
  if (status === 'Scaffolded') return 'neutral';
  return 'warning';
}

export function OverviewPage() {
  const { data, error, loading, refresh } = useHealthStatus();

  const apiTone = loading ? 'neutral' : error ? 'error' : data?.status === 'ok' ? 'success' : 'error';
  const apiLabel = loading ? 'Checking...' : error ? 'Unreachable' : data?.status === 'ok' ? 'Operational' : 'Degraded';

  const dbTypeLabel = data?.database.type === 'postgres' ? 'PostgreSQL' : data?.database.type === 'mysql' ? 'MySQL' : '—';

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-heading">Platform Foundation Overview</h1>
          <p className="page-description">
            Modular monolith architecture ready for Logistics Procurement Strategy modules.
          </p>
        </div>

        <button
          type="button"
          className="btn"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw size={14} />
          <span>Refresh status</span>
        </button>
      </div>

      {error ? (
        <div className="alert-box">
          <strong>Backend API unreachable:</strong> {error}. Verify the backend container or local server is running.
        </div>
      ) : null}

      <section className="metric-grid" aria-label="System summary metrics">
        <MetricCard
          label="API Service"
          value={<StatusBadge tone={apiTone}>{apiLabel}</StatusBadge>}
          meta={data ? `v${data.version} · ${data.environment}` : 'GET /api/v1/health'}
          icon={<Server size={16} />}
        />

        <MetricCard
          label="Database Engine"
          value={dbTypeLabel}
          meta={
            data?.database.status === 'up'
              ? `${data.database.latencyMs} ms latency · ${data.database.version ?? 'Connected'}`
              : 'No active connection'
          }
          icon={<Database size={16} />}
        />

        <MetricCard
          label="Architecture"
          value="Monolith"
          meta="NestJS + React + TypeORM"
          icon={<Layers size={16} />}
        />

        <MetricCard
          label="Authentication"
          value={<StatusBadge tone="neutral">Phase 1</StatusBadge>}
          meta="Structural module reserved"
          icon={<Shield size={16} />}
        />
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Module Readiness</h2>
            <p className="card-subtitle">
              Current implementation scope for Phase 0 foundation
            </p>
          </div>
          <span className="badge badge-neutral">Synchronize: OFF</span>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Module</th>
                <th>Target Phase</th>
                <th>Responsibility</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {ARCHITECTURE_MODULES.map((row) => (
                <tr key={row.module}>
                  <td className="cell-primary">{row.module}</td>
                  <td>{row.phase}</td>
                  <td>{row.responsibility}</td>
                  <td>
                    <StatusBadge tone={getBadgeTone(row.status)}>
                      {row.status}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
