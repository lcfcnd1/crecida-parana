import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseYacyretaResumen } from '../shared/yacyreta';

describe('yacyreta RSS', () => {
  it('extrae resumen ejecutivo', () => {
    const xml = readFileSync('tests/fixtures/yacyreta.xml', 'utf8');
    const r = parseYacyretaResumen(xml);
    expect(r).not.toBeNull();
    expect(r!.titulo.toLowerCase()).toContain('cota');
  });
});