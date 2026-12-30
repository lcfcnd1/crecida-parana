import { cronClimaYRepresas } from './cron/clima-represas';
import { cronInaAlturas, cronInaProno } from './cron/ina';
import { cronNoticias } from './cron/noticias';
import type { Env } from './env';

export async function handleScheduled(
  event: { cron: string },
  env: Env,
  _ctx: ExecutionContext,
) {
  switch (event.cron) {
    case '0 * * * *':
      await cronInaAlturas(env);
      break;
    case '15 * * * *':
      await cronInaProno(env);
      break;
    case '30 * * * *':
      await cronClimaYRepresas(env);
      break;
    case '5,25,45 * * * *':
      await cronNoticias(env);
      break;
    default:
      await cronInaAlturas(env);
  }
}