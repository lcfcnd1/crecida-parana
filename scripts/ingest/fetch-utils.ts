export function describeFetchError(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const parts = [e.message];
  const cause = e.cause;
  if (cause instanceof Error) {
    parts.push(`cause=${cause.message}`);
    const code = (cause as NodeJS.ErrnoException).code;
    if (code) parts.push(`code=${code}`);
  } else if (cause && typeof cause === 'object') {
    const c = cause as { code?: string; message?: string };
    if (c.code) parts.push(`code=${c.code}`);
    if (c.message) parts.push(`cause=${c.message}`);
  }
  if (e.name === 'AbortError') parts.push('timeout');
  return parts.join(' | ');
}

export async function fetchTextWithRetry(
  url: string,
  init: RequestInit,
  opts: { timeoutMs?: number; retries?: number } = {},
): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? 25_000;
  const retries = opts.retries ?? 1;
  let last: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      last = e;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw last;
}