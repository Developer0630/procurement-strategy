import { ExternalLink, RefreshCw } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { envConfig } from '@/config/env';
import { useHealthStatus } from '@/hooks/useHealthStatus';

export function SystemStatusPage() {
  const { data, error, loading, lastCheckedAt, refresh } = useHealthStatus(15000);

  const isHealthy = data?.status === 'ok' && data.database.status === 'up';

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-heading">System Status &amp; Diagnostics</h1>
          <p className="page-description">
            Live connectivity check against <code className="mono">{envConfig.apiBaseUrl}/health</code> (auto-refreshes every 15s).
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <a
            href={envConfig.swaggerUrl}
            target="_blank"
            rel="noreferrer"
            className="btn"
          >
            <ExternalLink size={14} />
            <span>Open Swagger</span>
          </a>
          <button
            type="button"
            className="btn btn-primary"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw size={14} />
            <span>Run Check</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="alert-box">
          <strong>Health check failed:</strong> {error}
        </div>
      ) : null}

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Service Telemetry</h2>
            <p className="card-subtitle">
              Last checked: {lastCheckedAt ? new Date(lastCheckedAt).toLocaleString() : '—'}
            </p>
          </div>
          <StatusBadge tone={loading ? 'neutral' : isHealthy ? 'success' : 'error'}>
            {loading ? 'Checking' : isHealthy ? 'Healthy' : 'Unavailable'}
          </StatusBadge>
        </div>

        <div className="card-body">
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-label">Service Name</div>
              <div className="kv-value">{data?.service ?? '—'}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Environment</div>
              <div className="kv-value">{data?.environment ?? '—'}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Database Dialect</div>
              <div className="kv-value mono">{data?.database.type ?? '—'}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Database Version</div>
              <div className="kv-value mono">{data?.database.version ?? '—'}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Query Latency</div>
              <div className="kv-value">
                {data ? `${data.database.latencyMs} ms` : '—'}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Backend Uptime</div>
              <div className="kv-value">
                {data ? `${data.uptimeSeconds.toFixed(1)} s` : '—'}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Raw Health Payload</h2>
            <p className="card-subtitle">Exact JSON response from the backend API</p>
          </div>
        </div>
        <div className="card-body">
          <pre className="json-preview">
            {data ? JSON.stringify(data, null, 2) : '// No response payload yet'}
          </pre>
        </div>
      </section>
    </div>
  );
}
