import { describe, expect, it } from 'vitest';
import { benchCronCpuTasks, buildRealisticSnapshotPayload } from '../shared/cron-cpu-bench';

describe('cron CPU benchmark (fixtures reales)', () => {
  it('reporta tiempos y tamaño de snapshot', () => {
    const payload = buildRealisticSnapshotPayload();
    const bytesBeforeDupNote = 235_000;
    expect(new TextEncoder().encode(payload).byteLength).toBeLessThan(bytesBeforeDupNote);

    const rows = benchCronCpuTasks();
    const table = rows.map((r) => {
      const b = r.bytes !== undefined ? `  ${r.bytes} B` : '';
      return `${r.task.padEnd(54)} ${r.ms.toString().padStart(8)} ms${b}${r.note ? `  (${r.note})` : ''}`;
    });
    // eslint-disable-next-line no-console
    console.log('\n--- CPU benchmark (median, incl. JSON.parse fixtures) ---\n' + table.join('\n') + '\n');

    const snapshotServe = rows.find((r) => r.task.includes('/api/snapshot'));
    expect(snapshotServe?.ms ?? 99).toBeLessThan(2);
  });
});