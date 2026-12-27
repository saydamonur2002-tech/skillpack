/** Aplikasyon verisindeki koordinatları GeoJSON'a çevirir. Eksik koordinat tamamlanmaz; dışarıda kalan satır sayılır. */
import { tabloyaCevir } from './tabloBicimi';
import type { CiktiOzellikleri as C } from './tur';

type Ozellik = GeoJSON.Feature;
export const ozellik = (geometry: GeoJSON.Geometry): Ozellik => ({ type: 'Feature', properties: {}, geometry });
export function geometriler({ alan, deger, girdi, tumu }: Pick<C, 'alan' | 'deger' | 'girdi' | 'tumu'>): { l: Ozellik[]; dis: number } {
  if (alan === '*') return typeof tumu.latitude === 'number' && typeof tumu.longitude === 'number' ? { l: [ozellik({ type: 'Point', coordinates: [tumu.longitude, tumu.latitude] })], dis: 0 } : { l: [], dis: 0 };
  if (deger?.type && deger.coordinates) return { l: [ozellik(deger)], dis: 0 };
  const t = tabloyaCevir(deger);
  const cift = Object.keys(girdi).filter((a) => /^(lat\w*|enlem\w*|y)_column$/.test(a)).map((a) => [t.sutunlar.indexOf(girdi[a.replace(/^lat/, 'lon').replace(/^enlem/, 'boylam').replace(/^y_/, 'x_')]), t.sutunlar.indexOf(girdi[a])]).filter(([x, y]) => x >= 0 && y >= 0);
  let dis = 0;
  const uyar = ([x, y]: number[]) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 90;
  const nokta = (r: unknown[], [x, y]: number[]) => (r[x] === '' || r[y] === '' ? [NaN, NaN] : [Number(r[x]), Number(r[y])]);
  const l = t.satirlar.flatMap((r) => {
    const n = cift.map((c) => nokta(r, c));
    if (!n.length || !n.every(uyar)) { dis += 1; return []; }
    return [...n.map((p) => ozellik({ type: 'Point', coordinates: p })), ...(n.length === 2 ? [ozellik({ type: 'LineString', coordinates: n })] : [])];
  });
  for (const z of Array.isArray(girdi.zones) ? girdi.zones : []) {
    const h = (z.vertices ?? []).map((v: unknown[]) => v.map(Number));
    if (h.length > 2 && h.every(uyar)) l.push(ozellik({ type: 'Polygon', coordinates: [[...h, h[0]]] }));
  }
  return { l, dis };
}
