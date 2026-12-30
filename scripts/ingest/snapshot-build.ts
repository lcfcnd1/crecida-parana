import { parseInaAlturas, parseInaPronosticos, type ParsedInaPronostico } from '../../shared/ina';
import { serializeEstacionesFragment } from '../../shared/ina-serialize';
import type { FuenteMetaEntry } from '../../shared/ingest-meta';
import { META_AVISO, OFFICIAL_LINKS } from '../../shared/ingest-meta';
import type {
  AppSnapshotPayload,
  SnapshotClimaCiudad,
  SnapshotRepresa,
  SnapshotNoticia,
} from '../../shared/snapshot';
import { normalizePuertoNombre } from '../../shared/puerto-nombre';
import { SNAPSHOT_MAX_BYTES, SNAPSHOT_NOTICIAS_LIMIT, SNAPSHOT_VERSION } from '../../shared/snapshot';
import { compactPronoTimeseries } from '../../shared/timeseries-compact';
import type { ParsedEstacionRow } from '../../shared/ina-serialize';
import type { InaAlturasGeoJson, InaPronoGeoJson } from '../../shared/ina';

export interface IngestSourceData {
  generatedAt: string;
  estacionesRows: ParsedEstacionRow[];
  pronosticos: ParsedInaPronostico[];
  clima: SnapshotClimaCiudad[];
  represas: SnapshotRepresa[];
  noticias: SnapshotNoticia[];
  fuentes: FuenteMetaEntry[];
}

export function estacionesFromInaAlturas(json: InaAlturasGeoJson, actualizadoEn: string): ParsedEstacionRow[] {
  return parseInaAlturas(json).map((e) => ({
    seriesId: e.seriesId,
    nombre: e.nombre,
    lon: e.lon,
    lat: e.lat,
    valor: e.valor,
    tendencia: e.tendencia,
    aviso: e.aviso,
    alerta: e.alerta,
    evacuacion: e.evacuacion,
    fechaFormat: e.fechaFormat,
    fechaMedicion: e.fecha ?? null,
    timeseriesJson: e.timeseriesJson,
    seccionesUrl: e.seccionesUrl,
    actualizadoEn,
  }));
}

export function pronosticosFromIna(json: InaPronoGeoJson, allowedNombres?: Set<string>): ParsedInaPronostico[] {
  return parseInaPronosticos(json, allowedNombres?.size ? { allowedNombres } : undefined);
}

/** Ensambla snapshot v2 compacto (mismo contrato que el frontend). */
export function buildSnapshotPayload(data: IngestSourceData): AppSnapshotPayload {
  const pronoRows = data.pronosticos.map((p) => ({
    seriesId: p.seriesId,
    estacionNombre: p.estacionNombre,
    fechaEmision: p.fechaEmision,
    tendencia: p.tendencia,
    timeseriesJson: compactPronoTimeseries(p.timeseriesJson),
    ultimoValor: p.ultimoValor,
  }));

  const pronosticosPorSeriesId: Record<string, AppSnapshotPayload['pronosticosPorSeriesId'][string]> = {};
  const pronosticosPorNombre: Record<string, number> = {};
  for (const p of pronoRows) {
    pronosticosPorSeriesId[String(p.seriesId)] = p;
    pronosticosPorNombre[normalizePuertoNombre(p.estacionNombre)] = p.seriesId;
  }

  const estaciones = JSON.parse(serializeEstacionesFragment(data.estacionesRows)) as AppSnapshotPayload['estaciones'];

  return {
    version: SNAPSHOT_VERSION,
    generatedAt: data.generatedAt,
    meta: {
      noOficial: true,
      aviso: META_AVISO,
      enlacesOficiales: OFFICIAL_LINKS,
      fuentes: data.fuentes.map((f) => ({
        fuente: f.fuente,
        estado: f.estado,
        mensaje: f.mensaje ?? undefined,
        actualizado_en: f.actualizado_en,
      })),
    },
    estaciones,
    pronosticosPorSeriesId,
    pronosticosPorNombre,
    clima: data.clima,
    represas: data.represas,
    noticias: data.noticias.slice(0, SNAPSHOT_NOTICIAS_LIMIT),
  };
}

export function buildSnapshotJson(data: IngestSourceData): string {
  return JSON.stringify(buildSnapshotPayload(data));
}

export function assertSnapshotSize(json: string, maxBytes = SNAPSHOT_MAX_BYTES): { bytes: number } {
  const bytes = new TextEncoder().encode(json).byteLength;
  if (bytes > maxBytes) {
    throw new Error(`Snapshot demasiado grande: ${bytes} B (máx ${maxBytes})`);
  }
  return { bytes };
}