/** Alan şeması → olası görünümler (ilki varsayılan). Görünümler yalnız gösterir; veri üretmez. */
import { dosyaListesiMi, kayitListesiMi, kodDili, kodlama, matrisMi, ortakTabloMu, skalerMi, tipi } from './girdi.ts';
import type { Sema } from './turler.ts';

const SAYISAL = (s: Sema) => ['integer', 'number'].includes(tipi(s) ?? '');
const ARALIK_ADI = /(interval|cue|event|segment|slot|shift|busy|booking|frame)/;

export function zamanAraligiMi(alan: string, s: Sema): boolean {
  if (!kayitListesiMi(s)) return false;
  const p = s.items.properties;
  if (SAYISAL(p.start_ms ?? {}) && SAYISAL(p.end_ms ?? {})) return true;
  const bitis = p.end ?? p.stop;
  return ARALIK_ADI.test(alan) && SAYISAL(p.start ?? {}) && SAYISAL(bitis ?? {});
}
export const cografiMi = (s: Sema) => [s, ...(s.oneOf ?? []), ...(s.anyOf ?? [])].some((x: Sema) =>
  x?.properties?.coordinates && ['Point', 'LineString', 'Polygon', 'MultiPoint'].some((g) => JSON.stringify(x.properties.type ?? {}).includes(`"${g}"`)));
const kutuMu = (s: Sema) => kayitListesiMi(s) && ['x', 'y', 'width', 'height'].every((a) => SAYISAL(s.items.properties[a] ?? {}));
const grafikMi = (s: Sema) => kayitListesiMi(s) && Object.values<Sema>(s.items.properties).some(SAYISAL);

export function gorunumler(alan: string, s: Sema, kardes: Record<string, Sema> = {}): string[] {
  const t = tipi(s);
  if (cografiMi(s)) return ['harita', 'json'];
  if (t === 'string') {
    if (alan === 'svg') return ['svg', 'kod'];
    if (alan === 'd') return ['svg_yolu', 'metin'];
    if (alan === 'html') return ['belge', 'kod'];
    const k = kodlama(alan, s);
    if (alan === 'gif_hex') return ['resim', 'dosya'];
    if (alan === 'wav_hex') return ['ses', 'dosya'];
    if (alan === 'rgb_hex' && kardes.width && kardes.height) return ['goruntu', 'metin'];
    if (k === 'base64' && kardes.sample_rate) return ['ses', 'dosya'];
    if (k) return ['dosya'];
    if (kodDili(alan)) return ['kod'];
    return /^(text|body|csv_text|gcode|dxf|obj|uue_text|reply|summary)$|_text$/.test(alan) || (s.maxLength ?? 0) > 2000 ? ['metin'] : ['deger'];
  }
  if (skalerMi(s)) return ['deger'];
  if (ortakTabloMu(s)) return ['ortak_tablo', 'grafik'];
  if (t === 'object') {
    const p = s.properties ?? {};
    if (p.rgb_hex && p.width && p.height) return ['goruntu', 'json'];
    if (Object.keys(p).length && Object.values<Sema>(p).every(skalerMi)) return ['ayrinti'];
    return ['json'];
  }
  if (t === 'array') {
    if (dosyaListesiMi(s)) return ['dosyalar'];
    if (kutuMu(s)) return ['kutular', 'kayit_tablosu'];
    if (alan === 'frames' && kardes.width && kardes.height) return ['kareler', 'liste'];
    if (/^samples$|^pcm$/.test(alan) && SAYISAL(s.items ?? {})) return ['dalga', 'liste'];
    if (kayitListesiMi(s)) return ['kayit_tablosu', ...(zamanAraligiMi(alan, s) ? ['zaman_cizgisi'] : []), ...(grafikMi(s) ? ['grafik'] : [])];
    if (matrisMi(s)) return ['matris'];
    if (s.items && skalerMi(s.items)) return ['liste'];
  }
  return ['json'];
}
