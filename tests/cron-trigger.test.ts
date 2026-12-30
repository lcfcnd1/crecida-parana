import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../worker/env';

vi.mock('../worker/scheduled', () => ({
  runCronTaskById: vi.fn(async () => {}),
  handleScheduled: vi.fn(async () => {}),
}));

import worker from '../worker/index';
import { runCronTaskById } from '../worker/scheduled';

const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext;

const SECRET = 'test-secret-token-value-32chars!';

type MockDb = D1Database & {
  _cronState: Map<string, string>;
  _fuentes: Map<string, { estado: string; mensaje: string | null; actualizado_en: string }>;
};

function createMockDb(): MockDb {
  const cronState = new Map<string, string>();
  const fuentes = new Map<string, { estado: string; mensaje: string | null; actualizado_en: string }>();
  fuentes.set('ina', { estado: 'ok', mensaje: '8 estaciones', actualizado_en: '2026-12-30T00:00:00.000Z' });

  const db = {
    _cronState: cronState,
    _fuentes: fuentes,
    prepare(sql: string) {
      const norm = sql.replace(/\s+/g, ' ').trim().toLowerCase();
      return {
        bind: (...args: unknown[]) => ({
          first: async () => {
            if (norm.includes('from cron_state')) {
              const clave = args[0] as string;
              const valor = cronState.get(clave);
              return valor !== undefined ? { valor } : null;
            }
            return null;
          },
          run: async () => {
            if (norm.includes('insert into cron_state')) {
              cronState.set(args[0] as string, args[1] as string);
            }
            return { meta: { changes: 1 } };
          },
          all: async () => {
            if (norm.includes('from fuente_meta')) {
              const keys = args as string[];
              const results = keys
                .filter((k) => fuentes.has(k))
                .sort()
                .map((k) => ({ fuente: k, ...fuentes.get(k)! }));
              return { results };
            }
            return { results: [] };
          },
        }),
        first: async () => null,
        run: async () => ({ meta: { changes: 1 } }),
        all: async () => ({ results: [] }),
      };
    },
  };
  return db as unknown as MockDb;
}

function envWithSecret(db: D1Database, token = SECRET): Env {
  return {
    DB: db,
    ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
    SITE_NAME: 'T',
    USER_AGENT: 't',
    CRON_TRIGGER_TOKEN: token,
  };
}

describe('POST /__cron/:tarea', () => {
  let db: MockDb;

  beforeEach(() => {
    db = createMockDb();
    vi.mocked(runCronTaskById).mockClear();
    vi.mocked(runCronTaskById).mockResolvedValue(undefined);
  });

  it('404 sin secreto configurado', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__cron/ina-alturas', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}` },
      }),
      {
        DB: db,
        ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
        SITE_NAME: 'T',
        USER_AGENT: 't',
      },
      ctx,
    );
    expect(res.status).toBe(404);
    expect(runCronTaskById).not.toHaveBeenCalled();
  });

  it('404 con token inválido', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__cron/ina-alturas', {
        method: 'POST',
        headers: { Authorization: 'Bearer wrong-token' },
      }),
      envWithSecret(db),
      ctx,
    );
    expect(res.status).toBe(404);
    expect(runCronTaskById).not.toHaveBeenCalled();
  });

  it('405 con GET aunque el token sea válido', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__cron/ina-alturas', {
        method: 'GET',
        headers: { Authorization: `Bearer ${SECRET}` },
      }),
      envWithSecret(db),
      ctx,
    );
    expect(res.status).toBe(405);
    expect(runCronTaskById).not.toHaveBeenCalled();
  });

  it('429 si la misma tarea se disparó hace menos de 60 s', async () => {
    db._cronState.set('manual_trigger_ms:ina-alturas', String(Date.now() - 5_000));
    const res = await worker.fetch(
      new Request('http://localhost/__cron/ina-alturas', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}` },
      }),
      envWithSecret(db),
      ctx,
    );
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe('rate_limited');
    expect(runCronTaskById).not.toHaveBeenCalled();
  });

  it('ejecuta la tarea con token válido y devuelve JSON', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__cron/ina-alturas', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}` },
      }),
      envWithSecret(db),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(runCronTaskById).toHaveBeenCalledWith('ina-alturas', expect.anything());
    const body = (await res.json()) as {
      task: string;
      ok: boolean;
      cron: string;
      fuentes: { fuente: string; estado: string }[];
    };
    expect(body.task).toBe('ina-alturas');
    expect(body.ok).toBe(true);
    expect(body.cron).toBe('0 * * * *');
    expect(body.fuentes.some((f) => f.fuente === 'ina' && f.estado === 'ok')).toBe(true);
  });
});