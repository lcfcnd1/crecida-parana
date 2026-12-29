import maplibregl from 'maplibre-gl';
import { useCallback, useEffect, useRef } from 'react';
import type { EstacionFeature } from '../api';
import { colorNivel } from '../api';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export interface MapViewProps {
  estaciones: EstacionFeature[];
  selectedId: number | null;
  onSelect: (seriesId: number) => void;
  satelliteOn: boolean;
}

function gibsDate(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

export function MapView({ estaciones, selectedId, onSelect, satelliteOn }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const estacionesRef = useRef(estaciones);
  estacionesRef.current = estaciones;

  const pushEstaciones = useCallback((map: maplibregl.Map) => {
    const source = map.getSource('estaciones') as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    const features = estacionesRef.current.map((f) => ({
      ...f,
      properties: {
        ...f.properties,
        color: colorNivel(f.properties.nivel),
      },
    }));
    source.setData({ type: 'FeatureCollection', features });
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [-59.5, -30.5],
      zoom: 5.2,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'bottom-right');
    mapRef.current = map;

    map.on('load', () => {
      map.addSource('estaciones', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'estaciones-circles',
        type: 'circle',
        source: 'estaciones',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 6, 10, 12],
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });
      map.addLayer({
        id: 'estaciones-labels',
        type: 'symbol',
        source: 'estaciones',
        layout: {
          'text-field': ['concat', ['get', 'nombre'], '\n', ['to-string', ['get', 'valor']], ' m'],
          'text-size': 11,
          'text-offset': [0, 1.2],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#1a1c1e',
          'text-halo-color': '#fff',
          'text-halo-width': 1,
        },
        minzoom: 7,
      });

      map.addSource('gibs-viirs', {
        type: 'raster',
        tiles: [
          `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${gibsDate()}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
        ],
        tileSize: 256,
        maxzoom: 9,
        attribution: 'NASA GIBS',
      });
      map.addLayer({
        id: 'gibs-viirs-layer',
        type: 'raster',
        source: 'gibs-viirs',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.65 },
      });

      pushEstaciones(map);

      map.on('click', 'estaciones-circles', (e) => {
        const f = e.features?.[0];
        if (!f?.properties) return;
        onSelect(Number(f.properties.seriesId));
      });
      map.on('mouseenter', 'estaciones-circles', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'estaciones-circles', () => {
        map.getCanvas().style.cursor = '';
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [onSelect, pushEstaciones]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.loaded() && map.getSource('estaciones')) {
      pushEstaciones(map);
    } else {
      map.once('load', () => pushEstaciones(map));
    }
  }, [estaciones, pushEstaciones]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('gibs-viirs-layer')) return;
    map.setLayoutProperty('gibs-viirs-layer', 'visibility', satelliteOn ? 'visible' : 'none');
  }, [satelliteOn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || selectedId == null) return;
    const f = estaciones.find((e) => e.properties.seriesId === selectedId);
    if (f) {
      map.flyTo({ center: f.geometry.coordinates, zoom: 8.5, duration: 800 });
    }
  }, [selectedId, estaciones]);

  return <div id="map" ref={containerRef} role="application" aria-label="Mapa de alturas del Paraná" />;
}