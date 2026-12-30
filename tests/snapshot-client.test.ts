import { describe, expect, it, vi } from 'vitest';
import { classifyHttpStatus, readCachedSnapshot, writeCachedSnapshot } from '../web/src/snapshot-client';
import { SNAPSHOT_VERSION } from '../shared/snapshot';

describe('snapshot-client', () => {
  it('classifyHttpStatus', () => {
    expect(classifyHttpStatus(429)).toBe('quota');
    expect(classifyHttpStatus(503)).toBe('quota');
    expect(classifyHttpStatus(500)).toBe('error');
  });

  it('cache localStorage roundtrip', () => {
    const payload = {
      version: SNAPSHOT_VERSION,
      generatedAt: '2026-12-29T00:00:00.000Z',
      meta: { noOficial: true, aviso: 'x', enlacesOficiales: {}, fuentes: [] },
      estaciones: [],
      pronosticosPorSeriesId: {},
      pronosticosPorNombre: {},
      clima: [],
      represas: [],
      prefectura: [],
      noticias: [],
    };
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
    });
    writeCachedSnapshot(payload);
    expect(readCachedSnapshot()?.generatedAt).toBe(payload.generatedAt);
    vi.unstubAllGlobals();
  });
});