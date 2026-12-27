/**
 * XState bağlantı adaptörü: merkezin olaylarını koşu listesine işler.
 * Durum geçişine karar vermez; yalnız gelen olayı yazar. Saf olduğundan tek başına sınanır.
 */
import { Validator, type Schema } from '@cfworker/json-schema';
import olaySemasi from '../../../aplikasyon/sozlesme/olay.schema.json' with { type: 'json' };

export type KartDurumu = 'baslat' | 'bekliyor' | 'calisiyor' | 'onay_gerekiyor' | 'tamamlandi' | 'basarisiz' | 'iptal';
/** `gonderildi`: komut yollandı, merkezden henüz olay gelmedi. */
export type Durum = KartDurumu | 'gonderildi';
export interface OlayHatasi { kod: string; yer: string; neden?: string }
export interface Olay {
  bicim: 'skillpack-olay/0.1'; tur: 'app.durum' | 'app.sonuc' | 'app.reddedildi' | 'app.kurtarildi'; kosu_id: string; app_id: string | null; sira: number;
  durum?: KartDurumu; makine_durumu?: string; adim?: string | number | null; deneme?: number; hata?: OlayHatasi | null; ciktilar?: Record<string, unknown> | null; gizli?: boolean;
}
export interface Kosu {
  kosu_id: string; app_id: string; sekme: string | null; durum: Durum; makine_durumu: string | null; adim: string | number | null; deneme: number;
  hata: OlayHatasi | null; ciktilar: Record<string, unknown> | null; gizli: boolean; ornek: boolean; kurtarildi: boolean; zaman: number;
}
export const SON: ReadonlySet<Durum> = new Set(['tamamlandi', 'basarisiz', 'iptal']);
export const suruyorMu = (k: Kosu) => !SON.has(k.durum);

const denetci = new Validator(olaySemasi as unknown as Schema, '2020-12');
/** Satırı çözer. Olay sözleşmesine uymayan satır yok sayılmaz, hata olarak döner. */
export function olayCoz(satir: string): Olay | null | { bozuk: string } {
  let v: any;
  try { v = JSON.parse(satir); } catch { return { bozuk: 'JSON değil' }; }
  if (v?.bicim === 'skillpack-durum/0.1') return null;
  const r = denetci.validate(v);
  return r.valid ? (v as Olay) : { bozuk: r.errors.at(-1)?.error ?? 'şemaya uymuyor' };
}

export const yeniKosu = (kosu_id: string, app_id: string, sekme: string | null, ornek: boolean, zaman: number): Kosu =>
  ({ kosu_id, app_id, sekme, durum: 'gonderildi', makine_durumu: null, adim: null, deneme: 1, hata: null, ciktilar: null, gizli: false, ornek, kurtarildi: false, zaman });

export function olayIsle(kosular: readonly Kosu[], o: Olay, zaman: number): readonly Kosu[] {
  const i = kosular.findIndex((k) => k.kosu_id === o.kosu_id);
  const eski = i >= 0 ? kosular[i] : o.app_id && o.tur !== 'app.reddedildi' ? yeniKosu(o.kosu_id, o.app_id, null, false, zaman) : null;
  if (!eski) return kosular;
  let y: Kosu = eski;
  if (o.tur === 'app.kurtarildi') y = { ...eski, kurtarildi: true };
  else if (o.tur === 'app.durum') y = { ...eski, durum: o.durum!, makine_durumu: o.makine_durumu!, adim: o.adim ?? null, deneme: o.deneme! };
  else if (o.tur === 'app.sonuc') y = { ...eski, durum: o.durum!, hata: o.hata ?? null, ciktilar: o.ciktilar ?? null, gizli: o.gizli ?? false };
  // Süren koşuya uymayan bir komut (örn. geç kalan iptal) koşunun durumunu değiştirmez.
  else if (eski.durum === 'gonderildi') y = { ...eski, durum: 'basarisiz', hata: o.hata ?? null };
  return i >= 0 ? kosular.with(i, y) : [y, ...kosular];
}
