export interface SourceRunResult {
  fuente: string;
  ok: boolean;
  mensaje: string;
}

export function emitGithubWarnings(failures: SourceRunResult[]) {
  for (const f of failures) {
    const title = f.fuente.replace(/[^\w.-]+/g, '_').slice(0, 80);
    const msg = f.mensaje.replace(/\r?\n/g, ' ').slice(0, 800);
    console.log(`::warning title=${title}::${msg}`);
  }
}

export function formatSummaryTable(results: SourceRunResult[]): string {
  const lines = ['| Fuente | Estado | Detalle |', '| --- | --- | --- |'];
  for (const r of results) {
    const estado = r.ok ? 'ok' : '**error**';
    const det = r.mensaje.replace(/\|/g, '\\|').slice(0, 120);
    lines.push(`| ${r.fuente} | ${estado} | ${det} |`);
  }
  return lines.join('\n');
}

export async function writeGithubStepSummary(markdown: string) {
  const path = process.env.GITHUB_STEP_SUMMARY;
  if (!path) return;
  const { appendFile } = await import('node:fs/promises');
  await appendFile(path, `${markdown}\n`, 'utf8');
}