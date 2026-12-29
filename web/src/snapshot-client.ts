import type { AppSnapshotPayload } from '../../shared/snapshot';

export const SNAPSHOT_STORAGE_KEY = 'crecida-parana:snapshot:v1';
export const SNAPSHOT_REFRESH_MS = 10 * 60 * 1000;
export const SNAPSHOT_URL = '/api/snapshot';

export type SnapshotLoadKind = 'ok' | 'cached' | 'quota' | 'offline' | 'error';

export interface SnapshotLoadResult {
  kind: SnapshotLoadKind;
  data: AppSnapshotPayload | null;
  message?: string;
  stale?: boolean;
}

export function classifyHttpStatus(status: number): SnapshotLoadKind {
  if (status === 429) return 'quota';
  if (status === 503 || status === 502 || status === 1027) return 'quota';
  return 'error';
}

export function readCachedSnapshot(): AppSnapshotPayload | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppSnapshotPayload;
  } catch {
    return null;
  }
}

export function writeCachedSnapshot(payload: AppSnapshotPayload) {
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* quota exceeded en localStorage — ignorar */
  }
}

export async function fetchSnapshotFromNetwork(): Promise<SnapshotLoadResult> {
  try {
    const res = await fetch(SNAPSHOT_URL, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      const kind = classifyHttpStatus(res.status);
      const cached = readCachedSnapshot();
      if (cached) {
        return {
          kind: 'cached',
          data: cached,
          stale: true,
          message:
            kind === 'quota'
              ? 'Límite del plan gratuito alcanzado. Mostrando la última actualización guardada en este dispositivo.'
              : 'No se pudo actualizar. Mostrando datos guardados.',
        };
      }
      let message = 'No pudimos cargar los datos.';
      if (kind === 'quota') {
        message =
          'El servicio alcanzó un límite del plan gratuito de Cloudflare. Reintentá más tarde o consultá las fuentes oficiales.';
      }
      try {
        const body = (await res.json()) as { message?: string };
        if (body.message) message = body.message;
      } catch {
        /* ignore */
      }
      return { kind, data: null, message };
    }
    const data = (await res.json()) as AppSnapshotPayload;
    writeCachedSnapshot(data);
    return { kind: 'ok', data };
  } catch {
    const cached = readCachedSnapshot();
    if (cached) {
      return {
        kind: 'cached',
        data: cached,
        stale: true,
        message: 'Sin conexión. Mostrando la última actualización guardada.',
      };
    }
    return { kind: 'offline', data: null, message: 'Sin conexión y sin datos guardados en este dispositivo.' };
  }
}