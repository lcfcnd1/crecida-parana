import type { Env } from './env';
import { dispatchIngestWorkflow } from './github-dispatch';

export async function handleScheduled(
  _controller: ScheduledController,
  env: Env,
  _ctx: ExecutionContext,
): Promise<void> {
  await dispatchIngestWorkflow(env);
}