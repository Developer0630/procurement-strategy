import type { ReactNode } from 'react';

interface MetricCardProps {
  label: string;
  value: ReactNode;
  meta?: string;
  icon?: ReactNode;
}

export function MetricCard({ label, value, meta, icon }: MetricCardProps) {
  return (
    <div className="card metric-card">
      <div className="metric-top">
        <span>{label}</span>
        {icon}
      </div>
      <div className="metric-value">{value}</div>
      {meta ? <div className="metric-meta">{meta}</div> : null}
    </div>
  );
}
