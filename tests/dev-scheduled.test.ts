import { describe, expect, it, vi } from 'vitest';
import { isDevScheduledEnabled } from '../worker/dev-scheduled';
import type { Env } from '../worker/env';

vi.mock('../worker/scheduled', () => ({
  handleScheduled: vi.fn(async () => {}),
}));

import worker from '../worker/index';
import { handleScheduled } from '../worker/scheduled';

const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext;

const baseEnv = {
  DB: {} as D1Database,
  ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
  SITE_NAME: 'Test',
  USER_AGENT: 'test',
} satisfies Env;

describe('isDevScheduledEnabled', () => {
  it('deshabilitado por defecto (producción)', () => {
    expect(isDevScheduledEnabled(baseEnv)).toBe(false);
    expect(isDevScheduledEnabled({ ...baseEnv, ENABLE_DEV_SCHEDULED: '1' })).toBe(false);
  });

  it('habilitado solo con true explícito', () => {
    expect(isDevScheduledEnabled({ ...baseEnv, ENABLE_DEV_SCHEDULED: 'true' })).toBe(true);
  });
});

describe('GET /__scheduled', () => {
  it('404 sin ENABLE_DEV_SCHEDULED', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__scheduled?cron=0%20*%20*%20*%20*'),
      baseEnv,
      ctx,
    );
    expect(res.status).toBe(404);
    expect(handleScheduled).not.toHaveBeenCalled();
  });

  it('200 solo en dev local con flag', async () => {
    vi.mocked(handleScheduled).mockClear();
    const res = await worker.fetch(
      new Request('http://localhost/__scheduled?cron=0%20*%20*%20*%20*'),
      { ...baseEnv, ENABLE_DEV_SCHEDULED: 'true' },
      ctx,
    );
    expect(res.status).toBe(200);
    expect(handleScheduled).toHaveBeenCalledOnce();
  });
});