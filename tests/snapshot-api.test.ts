import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '../worker/api';
import type { Env } from '../worker/env';
import { SNAPSHOT_VERSION } from '../shared/snapshot';

vi.mock('../worker/snapshot/store', () => ({
  loadSnapshotPayload: vi.fn(async () => ({
    version: SNAPSHOT_VERSION,
    generatedAt: '2026-12-29T12:00:00.000Z',
    meta: { noOficial: true, aviso: 'a', enlacesOficiales: {}, fuentes: [] },
    estaciones: [],
    pronosticosPorSeriesId: {},
    pronosticosPorNombre: {},
    prefectura: [],
    clima: [],
    represas: [],
    noticias: [],
  })),
}));

import { loadSnapshotPayload } from '../worker/snapshot/store';

describe('GET /api/snapshot', () => {
  let app: ReturnType<typeof createApi>;
  const env: Env = {
    DB: {} as D1Database,
    ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
    SITE_NAME: 'T',
    USER_AGENT: 't',
  };

  beforeEach(() => {
    app = createApi();
    vi.mocked(loadSnapshotPayload).mockClear();
  });

  it('una lectura D1 vía loadSnapshotPayload', async () => {
    const res = await app.request('/api/snapshot', {}, env);
    expect(res.status).toBe(200);
    expect(loadSnapshotPayload).toHaveBeenCalledOnce();
    expect(res.headers.get('Cache-Control')).toContain('max-age=600');
  });
});