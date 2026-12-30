import { describe, expect, it, vi, afterEach } from 'vitest';
import { dispatchIngestWorkflow } from '../worker/github-dispatch';
import type { Env } from '../worker/env';

describe('dispatchIngestWorkflow', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('no hace fetch sin GITHUB_DISPATCH_TOKEN', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await dispatchIngestWorkflow({
      USER_AGENT: 'test',
    } as Env);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('POST a workflow dispatch con headers GitHub', async () => {
    const fetch = vi.fn(async () => new Response('', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    await dispatchIngestWorkflow({
      GITHUB_DISPATCH_TOKEN: 'ghp_test',
      USER_AGENT: 'crecida-parana-test',
    } as Env);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/actions/workflows/ingest.yml/dispatches');
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer ghp_test');
    expect(headers['X-GitHub-Api-Version']).toBe('2022-11-28');
    expect(JSON.parse(init.body as string)).toEqual({ ref: 'main', inputs: { sources: 'all' } });
  });
});