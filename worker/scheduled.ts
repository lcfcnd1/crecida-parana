import { cronClimaYRepresas } from './cron/clima-represas';
import { cronIna } from './cron/ina';
import { cronNoticias } from './cron/noticias';
import { cronPrefectura } from './cron/prefectura';
import type { Env } from './env';

export async function handleScheduled(
  event: { cron: string },
  env: Env,
  _ctx: ExecutionContext,
) {
  switch (event.cron) {
    case '0 * * * *':
      await cronIna(env);
      await cronClimaYRepresas(env);
      break;
    case '15,45 * * * *':
      await cronPrefectura(env);
      break;
    case '5,25,45 * * * *':
      await cronNoticias(env);
      break;
    case '10 6 * * *':
      await cronIna(env);
      break;
    default:
      await cronIna(env);
  }
}