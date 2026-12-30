export async function getParanaEstacionNombres(db: D1Database): Promise<Set<string>> {
  const { results } = await db
    .prepare(`SELECT nombre FROM estaciones_ina WHERE rio IN ('Paraná', 'Parana')`)
    .all();
  const set = new Set<string>();
  for (const row of results ?? []) {
    const nombre = (row as { nombre?: string }).nombre;
    if (nombre) set.add(nombre);
  }
  return set;
}