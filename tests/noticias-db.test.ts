import { describe, expect, it } from 'vitest';
import {
  NOTICIAS_MAX_ROWS,
  NOTICIAS_RETENTION_DAYS,
  noticiaOrdenEn,
  noticiasCutoffIso,
} from '../shared/noticias-db';

describe('noticias-db', () => {
  it('normaliza fechas RSS a ISO ordenable', () => {
    const iso = noticiaOrdenEn('Tue, 29 Dec 2026 19:52:50 -0300', '2026-01-01T00:00:00.000Z');
    expect(iso).toMatch(/^2026-12-29T/);
  });

  it('usa fallback si la fecha no parsea', () => {
    expect(noticiaOrdenEn('no-es-fecha', '2026-06-01T12:00:00.000Z')).toBe('2026-06-01T12:00:00.000Z');
  });

  it('cutoff de retención', () => {
    const cutoff = noticiasCutoffIso(new Date('2026-12-29T12:00:00.000Z'), NOTICIAS_RETENTION_DAYS);
    expect(cutoff).toBe('2026-12-08T12:00:00.000Z');
  });

  it('constantes razonables', () => {
    expect(NOTICIAS_RETENTION_DAYS).toBe(21);
    expect(NOTICIAS_MAX_ROWS).toBe(450);
  });
});