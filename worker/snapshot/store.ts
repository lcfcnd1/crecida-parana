import { SNAPSHOT_ROW_ID, type AppSnapshotPayload } from '../../shared/snapshot';
import { buildSnapshotFromDb } from './build';

export async function persistSnapshot(db: D1Database, payload: AppSnapshotPayload): Promise<number> {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json).byteLength;
  await db
    .prepare(
      `INSERT INTO app_snapshot (id, payload_json, actualizado_en, bytes)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         payload_json = excluded.payload_json,
         actualizado_en = excluded.actualizado_en,
         bytes = excluded.bytes`,
    )
    .bind(SNAPSHOT_ROW_ID, json, payload.generatedAt, bytes)
    .run();
  return bytes;
}

export async function loadSnapshotPayload(db: D1Database): Promise<AppSnapshotPayload | null> {
  const row = await db
    .prepare('SELECT payload_json FROM app_snapshot WHERE id = ?')
    .bind(SNAPSHOT_ROW_ID)
    .first<{ payload_json: string }>();
  if (!row?.payload_json) return null;
  return JSON.parse(row.payload_json) as AppSnapshotPayload;
}

export async function refreshAppSnapshot(db: D1Database): Promise<{ bytes: number }> {
  const payload = await buildSnapshotFromDb(db);
  const bytes = await persistSnapshot(db, payload);
  return { bytes };
}