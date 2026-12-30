import { SNAPSHOT_ROW_ID, type AppSnapshotPayload } from '../../shared/snapshot';
import { assembleSnapshot } from './fragments';

export async function loadSnapshotBody(
  db: D1Database,
): Promise<{ payloadJson: string; bytes: number; actualizadoEn: string } | null> {
  const row = await db
    .prepare('SELECT payload_json, bytes, actualizado_en FROM app_snapshot WHERE id = ?')
    .bind(SNAPSHOT_ROW_ID)
    .first<{ payload_json: string; bytes: number; actualizado_en: string }>();
  if (!row?.payload_json) return null;
  return {
    payloadJson: row.payload_json,
    bytes: row.bytes ?? new TextEncoder().encode(row.payload_json).byteLength,
    actualizadoEn: row.actualizado_en,
  };
}

export async function loadSnapshotPayload(db: D1Database): Promise<AppSnapshotPayload | null> {
  const row = await db
    .prepare('SELECT payload_json FROM app_snapshot WHERE id = ?')
    .bind(SNAPSHOT_ROW_ID)
    .first<{ payload_json: string }>();
  if (!row?.payload_json) return null;
  return JSON.parse(row.payload_json) as AppSnapshotPayload;
}

/** Prefer assembleSnapshot() tras actualizar fragmentos. */
export async function refreshAppSnapshot(db: D1Database): Promise<{ bytes: number }> {
  return assembleSnapshot(db);
}

export async function persistSnapshot(db: D1Database, payload: AppSnapshotPayload): Promise<number> {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json).byteLength;
  await db
    .prepare(
      `INSERT INTO app_snapshot (id, payload_json, actualizado_en, bytes)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, actualizado_en = excluded.actualizado_en, bytes = excluded.bytes`,
    )
    .bind(SNAPSHOT_ROW_ID, json, payload.generatedAt, bytes)
    .run();
  return bytes;
}