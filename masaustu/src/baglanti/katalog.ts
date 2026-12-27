/** Paketlenmiş katalog: dizin açılışta, her aplikasyon tanımı ilk kullanıldığında yüklenir. */
import { Validator, type Schema } from '@cfworker/json-schema';
import planSemasi from '../esleyici/arayuz-plani.schema.json';
import { esle } from '../esleyici/esle';
import type { AppKaydi, ArayuzPlani } from '../esleyici/turler';

export interface DizinKaydi { app_id: string; tur: 'gorev' | 'beceri' | 'sektor'; ad: string; aciklama: string; kategori: string; sektor: string | null; ui_kind: string; onay: string; izinler: string[] }
export interface Dizin { kayit_sha256: string; aplikasyonlar: DizinKaydi[]; desteklenmeyen: { ad: string; baslik: string; kategori: string }[] }
export interface Yuklenen { app: AppKaydi; plan: ArayuzPlani }

const planDenetci = new Validator(planSemasi as unknown as Schema, '2020-12');
const getir = async <T,>(yol: string): Promise<T> => {
  const y = await fetch(yol);
  if (!y.ok) throw new Error(`${yol}: ${y.status}`);
  return y.json();
};
let dizin: Promise<Dizin> | undefined;
export const dizinYukle = () => (dizin ??= getir<Dizin>('/katalog/dizin.json'));

const applar = new Map<string, Promise<Yuklenen>>();
export function appYukle(app_id: string): Promise<Yuklenen> {
  let p = applar.get(app_id);
  if (!p) {
    p = getir<AppKaydi>(`/katalog/app/${encodeURIComponent(app_id)}.json`).then((app) => {
      const plan = esle(app);
      const r = planDenetci.validate(plan);
      if (!r.valid) throw new Error(`arayüz planı şemaya uymuyor: ${r.errors.at(-1)?.error}`);
      return { app, plan };
    });
    applar.set(app_id, p);
    p.catch(() => applar.delete(app_id));
  }
  return p;
}
let ornekler: Promise<Record<string, Record<string, unknown>>> | undefined;
/** Kabul kayıtlarındaki örnek GİRDİLER. Sonuç içermez; sonuç her zaman merkezden gelir. */
export const ornekYukle = (app_id: string) => (ornekler ??= getir('/ornek-girdiler.json')).then((o) => o[app_id] ?? null);
