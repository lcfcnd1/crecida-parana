#!/usr/bin/env node
/**
 * Mide CPU de las porciones síncronas de cada cron (fixtures reales en tests/fixtures).
 * Ejecutar: npm run build  # opcional; usa tsx/vite no — importa vía vitest runner
 *           npx vitest run tests/cron-cpu-benchmark.test.ts --reporter=verbose
 * O: node --import tsx scripts/benchmark-cron-cpu.mjs  si tsx está instalado
 */
import { spawnSync } from 'node:child_process';

const r = spawnSync(
  'npx',
  ['vitest', 'run', 'tests/cron-cpu-benchmark.test.ts', '--reporter=verbose'],
  { cwd: new URL('..', import.meta.url).pathname, stdio: 'inherit', shell: true },
);
process.exit(r.status ?? 1);