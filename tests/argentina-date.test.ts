import { describe, expect, it } from 'vitest';
import { argentinaDateYmd, inaReporteDiarioPdfUrl } from '../shared/argentina-date';

describe('fecha Argentina para PDF INA', () => {
  it('UTC después de medianoche BA usa el día civil de Argentina', () => {
    const instant = new Date('2026-01-02T02:30:00.000Z');
    expect(argentinaDateYmd(instant)).toBe('2026-01-01');
    expect(inaReporteDiarioPdfUrl(instant)).toContain('reporte_diario_2026-01-01.pdf');
  });
});