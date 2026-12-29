import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePrefecturaAlturasHtml } from '../shared/prefectura';

describe('prefectura parser', () => {
  it('extrae filas del Paraná', () => {
    const html = readFileSync('tests/fixtures/prefectura-sample.html', 'utf8');
    const rows = parsePrefecturaAlturasHtml(html);
    expect(rows).toHaveLength(3);
    expect(rows[0].idExterno).toBe('130');
    expect(rows[0].ultimo).toBe(8.31);
  });
});