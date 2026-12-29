import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSnapshotPayload } from '../../shared/snapshot';
import {
  SNAPSHOT_REFRESH_MS,
  fetchSnapshotFromNetwork,
  type SnapshotLoadResult,
} from './snapshot-client';

export function useAppSnapshot() {
  const [result, setResult] = useState<SnapshotLoadResult>({ kind: 'ok', data: null });
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    const next = await fetchSnapshotFromNetwork();
    setResult(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();

    const schedule = () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        if (document.visibilityState === 'visible') void load();
      }, SNAPSHOT_REFRESH_MS);
    };

    const onVis = () => {
      if (document.visibilityState === 'visible') void load();
    };

    schedule();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [load]);

  return {
    loading,
    snapshot: result.data as AppSnapshotPayload | null,
    banner: result.message,
    stale: result.stale ?? false,
    kind: result.kind,
    reload: load,
  };
}