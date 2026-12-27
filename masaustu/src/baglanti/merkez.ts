/** Merkez sürecinin yaşam döngüsü ve arayüzün gönderebildiği komutlar. */
import { cagirSakli, depo } from '../ortak/depo';
import { cagir, Channel, type Hata, hataOl } from './tasima';
import { type Kosu, olayCoz, olayIsle, suruyorMu, yeniKosu } from './kosular';

export interface BaglantiBilgisi {
  ayar_dosyasi: string; hazir: boolean; calisiyor: boolean; eksikler: Hata[]; depo: string | null; runner: string | null; kayit_sha256: string | null; izinler: string[];
}
export interface MerkezDurumu {
  hal: 'kontrol' | 'eksik' | 'kapali' | 'baslatiliyor' | 'acik' | 'kapaniyor';
  bilgi: BaglantiBilgisi | null; hata: Hata | null; gunluk: string[]; verilen: string[];
}
type Ileti = { tip: 'olay'; satir: string } | { tip: 'gunluk'; satir: string } | { tip: 'kapandi'; kod: number | null };

export const merkez = depo<MerkezDurumu>({ hal: 'kontrol', bilgi: null, hata: null, gunluk: [], verilen: [] });
export const kosular = depo<readonly Kosu[]>([]);
/** Kullanıcının seçtiği izinler; merkez bunlarla başlar, çalışırken yükseltilemez. */
export const izinSecimi = depo<string[]>(cagirSakli('izinler', [], (v) => Array.isArray(v) && v.every((x: unknown) => typeof x === 'string')));

const koy = (p: Partial<MerkezDurumu>) => merkez.koy((e) => ({ ...e, ...p }));
const gunlugeYaz = (s: string) => merkez.koy((e) => ({ ...e, gunluk: [...e.gunluk.slice(-199), s] }));

export async function kontrolEt() {
  try {
    const bilgi = await cagir<BaglantiBilgisi>('baglanti_durumu');
    koy({ bilgi, hal: !bilgi.hazir ? 'eksik' : bilgi.calisiyor ? merkez.al().hal === 'acik' ? 'acik' : 'kapali' : 'kapali', hata: bilgi.eksikler[0] ?? null });
  } catch (e) { koy({ hal: 'eksik', hata: hataOl(e) }); }
}

export async function merkeziBaslat() {
  const izinler = [...izinSecimi.al()].sort();
  koy({ hal: 'baslatiliyor', hata: null });
  const kanal = new Channel<Ileti>();
  kanal.onmessage = (i) => {
    if (i.tip === 'gunluk') return gunlugeYaz(i.satir);
    if (i.tip === 'kapandi') {
      const beklenen = merkez.al().hal === 'kapaniyor';
      kosular.koy((l) => l.map((k) => (suruyorMu(k) ? { ...k, durum: 'basarisiz', hata: { kod: 'MERKEZ_KAPANDI', yer: 'baglanti', neden: 'merkez yeniden başlayınca kontrol noktasından sürer' } } : k)));
      koy({ hal: 'kapali', verilen: [], hata: beklenen ? null : { kod: 'MERKEZ_KAPANDI', neden: `çıkış kodu ${i.kod ?? 'yok'}` } });
      return;
    }
    const o = olayCoz(i.satir);
    if (o && 'bozuk' in o) gunlugeYaz(`sözleşmeye uymayan olay: ${o.bozuk}`);
    else if (o) kosular.koy((l) => olayIsle(l, o, Date.now()));
  };
  try {
    await cagir('merkez_baslat', { izinler, kanal });
    koy({ hal: 'acik', verilen: izinler });
  } catch (e) { koy({ hal: 'kapali', hata: hataOl(e) }); }
}

export async function merkeziDurdur(hemen = false) {
  koy({ hal: 'kapaniyor' });
  try { await cagir('merkez_durdur', { hemen }); } catch (e) { koy({ hal: 'kapali', hata: hataOl(e) }); }
}
export async function yenidenBaslat() {
  if (merkez.al().hal === 'acik') {
    const bitti = new Promise<void>((coz) => { const birak = merkez.dinle(() => { if (merkez.al().hal === 'kapali') { birak(); coz(); } }); });
    await merkeziDurdur(false);
    await bitti;
  }
  await merkeziBaslat();
}

let sayac = 0;
async function gonder(komut: Record<string, unknown>) { await cagir('merkez_komut', { komut }); }

export async function appBaslat(app_id: string, girdi: Record<string, unknown>, sekme: string | null, ornek: boolean): Promise<string> {
  const kosu_id = `m-${Date.now().toString(36)}-${(sayac += 1)}`;
  kosular.koy((l) => [yeniKosu(kosu_id, app_id, sekme, ornek, Date.now()), ...l]);
  try { await gonder({ komut: 'baslat', kosu_id, app_id, girdi }); } catch (e) {
    const h = hataOl(e);
    kosular.koy((l) => l.map((k) => (k.kosu_id === kosu_id ? { ...k, durum: 'basarisiz', hata: { kod: h.kod, yer: 'baglanti', neden: h.neden } } : k)));
  }
  return kosu_id;
}
export const kosuKomutu = (komut: 'durdur' | 'devam' | 'iptal' | 'reddet', kosu_id: string) => gonder({ komut, kosu_id }).catch((e) => gunlugeYaz(hataOl(e).neden));
export const onayla = (kosu_id: string, onaylayan: string) => gonder({ komut: 'onayla', kosu_id, onaylayan });
export const bitenleriTemizle = () => kosular.koy((l) => l.filter(suruyorMu));
/** Gizli çıktı sekme kapanınca bellekten silinir. */
export const sekmeKapandi = (sekme: string) => kosular.koy((l) => l.map((k) => (k.sekme === sekme ? { ...k, sekme: null, ciktilar: k.gizli ? null : k.ciktilar } : k)));
