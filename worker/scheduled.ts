import { CRON_TASK_BY_EXPRESSION, type CronTaskId, isCronTaskId } from '../shared/cron-tasks';
import { cronClimaYRepresas } from './cron/clima-represas';
import { cronInaAlturas, cronInaProno } from './cron/ina';
import { cronNoticias } from './cron/noticias';
import type { Env } from './env';

const TASK_RUNNERS: Record<CronTaskId, (env: Env) => Promise<void>> = {
  'ina-alturas': cronInaAlturas,
  'ina-pronostico': cronInaProno,
  'clima-represas': cronClimaYRepresas,
  noticias: cronNoticias,
};

export async function runCronTaskById(taskId: CronTaskId, env: Env): Promise<void> {
  await TASK_RUNNERS[taskId](env);
}

export async function handleScheduled(
  event: { cron: string },
  env: Env,
  _ctx: ExecutionContext,
) {
  const taskId = CRON_TASK_BY_EXPRESSION[event.cron];
  if (taskId) {
    await runCronTaskById(taskId, env);
    return;
  }
  if (isCronTaskId(event.cron)) {
    await runCronTaskById(event.cron, env);
    return;
  }
  await cronInaAlturas(env);
}