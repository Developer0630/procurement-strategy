import { useCallback, useEffect, useState } from 'react';
import { healthService } from '@/services/healthService';
import type { HealthResponse } from '@/types/health';

interface UseHealthStatusResult {
  data: HealthResponse | null;
  error: string | null;
  loading: boolean;
  lastCheckedAt: string | null;
  refresh: () => void;
}

export function useHealthStatus(pollIntervalMs?: number): UseHealthStatusResult {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [tick, setTick] = useState<number>(0);

  const refresh = useCallback(() => {
    setTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    healthService
      .getHealth(controller.signal)
      .then((res) => {
        setData(res);
        setError(null);
        setLastCheckedAt(new Date().toISOString());
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : 'Unable to reach backend API',
        );
        setData(null);
        setLastCheckedAt(new Date().toISOString());
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [tick]);

  useEffect(() => {
    if (!pollIntervalMs) return;
    const timer = window.setInterval(refresh, pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [pollIntervalMs, refresh]);

  return { data, error, loading, lastCheckedAt, refresh };
}
