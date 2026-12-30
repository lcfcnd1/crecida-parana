/** Identificadores para `POST /__cron/:tarea` (misma lógica que los Cron Triggers). */
export const CRON_TASK_IDS = ['ina-alturas', 'ina-pronostico', 'clima-represas', 'noticias'] as const;

export type CronTaskId = (typeof CRON_TASK_IDS)[number];

export const CRON_EXPRESSION_BY_TASK: Record<CronTaskId, string> = {
  'ina-alturas': '0 * * * *',
  'ina-pronostico': '15 * * * *',
  'clima-represas': '30 * * * *',
  noticias: '5,25,45 * * * *',
};

export const CRON_TASK_BY_EXPRESSION: Record<string, CronTaskId> = {
  '0 * * * *': 'ina-alturas',
  '15 * * * *': 'ina-pronostico',
  '30 * * * *': 'clima-represas',
  '5,25,45 * * * *': 'noticias',
};

/** Claves en `fuente_meta` relevantes por tarea (mensaje de estado en la respuesta). */
export const FUENTE_KEYS_BY_TASK: Record<CronTaskId, string[]> = {
  'ina-alturas': ['ina'],
  'ina-pronostico': ['ina-pronostico'],
  'clima-represas': ['open-meteo', 'yacyreta'],
  noticias: ['noticias'],
};

export function isCronTaskId(value: string): value is CronTaskId {
  return (CRON_TASK_IDS as readonly string[]).includes(value);
}