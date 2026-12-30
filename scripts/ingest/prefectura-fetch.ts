import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PREFECTURA_ALTURAS } from '../../shared/constants';
import { describeFetchError, fetchTextWithRetry } from './fetch-utils';

const execFileAsync = promisify(execFile);

async function fetchPrefecturaViaCurl(userAgent: string): Promise<string> {
  const { stdout } = await execFileAsync(
    'curl',
    ['-fsSL', '--max-time', '25', '-A', userAgent, '-H', 'Accept: text/html', PREFECTURA_ALTURAS],
    { maxBuffer: 12 * 1024 * 1024 },
  );
  return stdout;
}

export async function fetchPrefecturaHtml(userAgent: string): Promise<string> {
  try {
    return await fetchTextWithRetry(
      PREFECTURA_ALTURAS,
      {
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'es-AR,es;q=0.9',
        },
      },
      { timeoutMs: 25_000, retries: 1 },
    );
  } catch (nodeErr) {
    try {
      return await fetchPrefecturaViaCurl(userAgent);
    } catch (curlErr) {
      throw new Error(`node fetch: ${describeFetchError(nodeErr)}; curl: ${describeFetchError(curlErr)}`);
    }
  }
}