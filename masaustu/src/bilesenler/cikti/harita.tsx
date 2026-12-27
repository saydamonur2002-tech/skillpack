/** MapLibre: yalnız gösterim. Altlık harita kaynağı bağlı değildir; ızgara ve aplikasyonun kendi koordinatları çizilir. */
import { type GeoJSONSource, type LngLatBoundsLike, Map as MapLibre, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import isci from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useMemo, useRef, useState } from 'react';
import { b } from '../../tasarim/tema';
import { geometriler, ozellik } from './geometri';
import type { CiktiOzellikleri as C } from './tur';

setWorkerUrl(new URL(isci, location.href).href);
const izgara = (): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: [
  ...Array.from({ length: 37 }, (_, i) => ozellik({ type: 'LineString', coordinates: [[i * 10 - 180, -85], [i * 10 - 180, 85]] })),
  ...Array.from({ length: 17 }, (_, i) => ozellik({ type: 'LineString', coordinates: [[-180, i * 10 - 80], [180, i * 10 - 80]] })),
] });

const noktalar = (g: any): number[][] => (typeof g[0] === 'number' ? [g] : g.flatMap(noktalar));

export function Harita(c: C) {
  const kutu = useRef<HTMLDivElement>(null);
  const [hata, hataKoy] = useState<string>();
  const { l, dis } = useMemo(() => geometriler(c), [c.alan, c.deger, c.girdi, c.tumu]);
  useEffect(() => {
    if (!l.length) return;
    let m: MapLibre;
    try {
      m = new MapLibre({ container: kutu.current!, attributionControl: false, center: [0, 20], zoom: 1, maxZoom: 16, renderWorldCopies: false, style: { version: 8, sources: {}, layers: [{ id: 'zemin', type: 'background', paint: { 'background-color': b('zemin-derin') } }] } });
    } catch (e) { hataKoy(String((e as Error).message ?? e)); return; }
    m.addControl(new NavigationControl({ showCompass: false }));
    m.on('error', (e) => hataKoy(e.error.message));
    m.on('load', () => {
      m.addSource('izgara', { type: 'geojson', data: izgara() });
      m.addLayer({ id: 'izgara', type: 'line', source: 'izgara', paint: { 'line-color': b('cizgi'), 'line-width': 1 } });
      m.addSource('veri', { type: 'geojson', data: { type: 'FeatureCollection', features: l } });
      m.addLayer({ id: 'alan', type: 'fill', source: 'veri', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': b('seri'), 'fill-opacity': 0.18 } });
      m.addLayer({ id: 'cizgi', type: 'line', source: 'veri', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': b('seri'), 'line-width': 2 } });
      m.addLayer({ id: 'nokta', type: 'circle', source: 'veri', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': b('seri-2'), 'circle-radius': 5, 'circle-stroke-color': b('zemin-derin'), 'circle-stroke-width': 2 } });
      const n = l.flatMap((o) => noktalar((o.geometry as any).coordinates));
      const s: LngLatBoundsLike = [Math.min(...n.map((p) => p[0])), Math.max(-85, Math.min(...n.map((p) => p[1]))), Math.max(...n.map((p) => p[0])), Math.min(85, Math.max(...n.map((p) => p[1])))];
      m.fitBounds(s, { padding: 48, maxZoom: 12, animate: false });
      (m.getSource('veri') as GeoJSONSource) && kutu.current?.setAttribute('data-hazir', String(l.length));
    });
    return () => m.remove();
  }, [l]);
  if (!l.length) return <p className="sessiz">Haritada gösterilecek geçerli koordinat yok.</p>;
  return (
    <div className="alan">
      <div className="harita-kutusu" ref={kutu} role="region" aria-label="Harita" />
      <span className="yardim">Altlık harita bağlı değil: 10°’lik ızgara üzerinde {l.length} şekil gösteriliyor.{dis > 0 && ` ${dis} satırda geçerli koordinat yok.`}</span>
      {hata && <p className="hata-metni">Harita çizilemedi: {hata}</p>}
    </div>
  );
}
