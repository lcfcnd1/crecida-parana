import { decodeEntities } from './xml-utils';

export interface PrefecturaRow {
  idExterno: string;
  nombre: string;
  rio: string;
  ultimo: number | null;
  variacion: string | null;
  estado: string | null;
  alerta: number | null;
  evacuacion: number | null;
}

/** Parsea filas de la tabla principal de alturas de Prefectura (HTML). */
export function parsePrefecturaAlturasHtml(html: string): PrefecturaRow[] {
  const rows: PrefecturaRow[] = [];
  const tbody = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? html;
  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRe.exec(tbody)) !== null) {
    const tr = trMatch[1];
    const cells: string[] = [];
    const tdRe = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRe.exec(tr)) !== null) {
      const raw = tdMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      cells.push(decodeEntities(raw));
    }
    if (cells.length < 4) continue;
    const linkId = tr.match(/id=(\d+)/i)?.[1];
    const nombre = cells[0];
    const rio = cells[1] ?? '';
    if (!nombre || nombre.toLowerCase().includes('puerto')) continue;
    const ultimo = parseFloat(cells[2]?.replace(',', '.') ?? '');
    const variacion = cells[3] ?? null;
    const estado = cells[4] ?? null;
    const alerta = parseThreshold(cells[5]);
    const evacuacion = parseThreshold(cells[6]);
    const idExterno = linkId ?? normalizeId(nombre);
    if (!idExterno) continue;
    rows.push({
      idExterno,
      nombre,
      rio,
      ultimo: Number.isFinite(ultimo) ? ultimo : null,
      variacion,
      estado,
      alerta,
      evacuacion,
    });
  }
  return rows.filter((r) => /paraná|parana/i.test(r.rio));
}

function parseThreshold(cell?: string): number | null {
  if (!cell) return null;
  const n = parseFloat(cell.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function normalizeId(nombre: string): string {
  return nombre.toLowerCase().replace(/\s+/g, '-').slice(0, 40);
}