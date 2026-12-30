import type { Env } from './env';

const DISPATCH_URL =
  'https://api.github.com/repos/lcfcnd1/crecida-parana/actions/workflows/ingest.yml/dispatches';

export async function dispatchIngestWorkflow(env: Env): Promise<void> {
  const token = env.GITHUB_DISPATCH_TOKEN;
  if (!token) {
    console.log('GITHUB_DISPATCH_TOKEN ausente; no se dispara workflow');
    return;
  }
  const res = await fetch(DISPATCH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': env.USER_AGENT,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main', inputs: { sources: 'all' } }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    console.log(`workflow dispatch HTTP ${res.status}: ${detail}`);
  }
}