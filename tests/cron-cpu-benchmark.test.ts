import { describe, expect, it } from 'vitest';
import { benchCronCpuTasks } from '../shared/cron-cpu-bench';

const CPU_CEILING_MS = 6;

describe('cron CPU benchmark (fixtures locales, sin I/O)', () => {
  it('reporta tiempos y permanece bajo techo holgado', () => {
    const rows = benchCronCpuTasks();
    const table = rows.map((r) => `${r.task.padEnd(52)} ${r.ms.toString().padStart(8)} ms${r.note ? `  (${r.note})` : ''}`);
    // eslint-disable-next-line no-console
    console.log('\n--- CPU benchmark (median of 5, performance.now) ---\n' + table.join('\n') + '\n');

    const measured = rows.filter((r) => r.ms > 0 && !r.task.includes('Σ') && !r.task.includes('URL'));
    for (const row of measured) {
      expect(row.ms, row.task).toBeLessThan(CPU_CEILING_MS);
    }

    const inaTotal = rows.find((r) => r.task.startsWith('Σ'))?.ms ?? 99;
    expect(inaTotal).toBeLessThan(CPU_CEILING_MS);
  });
});