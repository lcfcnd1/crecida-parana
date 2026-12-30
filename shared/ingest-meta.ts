import { OFFICIAL_LINKS } from './constants';

export const META_AVISO =
  'Este sitio no es una fuente oficial. Los datos provienen del INA y otros proveedores públicos. ' +
  'Alturas complementarias en la página de Prefectura Naval (link oficial abajo). ' +
  'Ante emergencias, seguí Defensa Civil y los organismos oficiales.';

export interface FuenteMetaEntry {
  fuente: string;
  estado: 'ok' | 'error' | 'parcial';
  mensaje: string | null;
  actualizado_en: string;
}

export function emptyFuenteMeta(): FuenteMetaEntry[] {
  return [];
}

export { OFFICIAL_LINKS };