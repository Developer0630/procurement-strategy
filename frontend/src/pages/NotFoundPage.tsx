import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="card" style={{ maxWidth: 520, margin: '48px auto' }}>
      <div className="card-body" style={{ textAlign: 'center', padding: 36 }}>
        <p
          className="mono"
          style={{
            fontSize: 13,
            color: 'var(--color-text-muted)',
            margin: '0 0 8px',
          }}
        >
          404
        </p>
        <h1 className="page-heading" style={{ marginBottom: 8 }}>
          Page Not Found
        </h1>
        <p className="page-description" style={{ marginBottom: 24 }}>
          The route you requested is not available in this workspace.
        </p>
        <Link to="/" className="btn btn-primary">
          Return to Overview
        </Link>
      </div>
    </div>
  );
}
