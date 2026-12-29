export function isD1QuotaError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('free tier daily row read') ||
    m.includes('free tier daily row write') ||
    m.includes('exceeded d1')
  );
}

export function workerLimitResponse(kind: 'd1' | 'worker' | 'unknown', detail?: string): Response {
  const body = {
    error: kind,
    message:
      kind === 'd1'
        ? 'Límite diario de D1 alcanzado. Los datos pueden estar desactualizados hasta medianoche UTC.'
        : kind === 'worker'
          ? 'Límite diario de requests del Worker alcanzado (plan gratuito). Reintentá más tarde.'
          : 'Servicio temporalmente no disponible.',
    detail,
  };
  return Response.json(body, {
    status: kind === 'worker' ? 429 : 503,
    headers: {
      'Cache-Control': 'no-store',
      'Retry-After': '3600',
    },
  });
}

export async function d1Call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (isD1QuotaError(msg)) throw new D1QuotaError(msg);
    throw e;
  }
}

export class D1QuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'D1QuotaError';
  }
}