/**
 * JSON arayüz eşleyici. Katalog kaydı + şemalar → arayüz planı.
 * Saf ve deterministiktir: saat, rastgelelik, ağ ve dil modeli kullanmaz; anahtar sırasından etkilenmez.
 */
import { gorunumler } from './cikti.ts';
import { GENIS, girdiBileseni } from './girdi.ts';
import ozel from './ozel-kayit.json' with { type: 'json' };
import type { AnaGorunum, AppKaydi, ArayuzPlani, ArayuzTuru, CiktiEsleme, GirdiEsleme, Sablon, Sema, Yerlesim } from './turler.ts';

/** Şablonun gerçekten uygulanabilmesi için bulunması gereken görünümler. */
const GEREKLI: Partial<Record<Sablon, string[]>> = {
  harita: ['harita'],
  grafik: ['svg', 'grafik', 'dalga'],
  zaman_cizgisi: ['zaman_cizgisi'],
  tuval: ['svg', 'svg_yolu', 'goruntu', 'resim', 'kareler', 'kutular', 'dalga'],
  tablo: ['ortak_tablo', 'kayit_tablosu', 'matris'],
  belge: ['belge', 'metin', 'kod', 'dosya'],
};
/** Uymayan şablonun yerine denenecek sıra. */
const YEDEK: Sablon[] = ['tuval', 'zaman_cizgisi', 'tablo', 'belge'];
const NEDEN: Partial<Record<Sablon, string>> = {
  harita: 'girdi ve çıktıda coğrafi koordinat yok',
  grafik: 'çizilecek sayısal dizi veya tablo yok',
  zaman_cizgisi: 'başlangıç-bitiş aralığı taşıyan alan yok',
  tuval: 'çizim, görüntü veya şekil alanı yok',
  tablo: 'tablo biçimli alan yok',
  belge: 'metin veya belge alanı yok',
  dosya_secici: 'dosya girdisi yok',
};
const YERLESIM: Record<AppKaydi['arayuz']['ui_kind'], Yerlesim> = {
  widget: 'widget', form: 'form', uygulama: 'calisma_alani', tarayici: 'calisma_alani', sohbet: 'konsol', arka_plan: 'arka_plan',
};
const ETKILESIMLI = new Set(['harita', 'svg', 'svg_yolu', 'grafik', 'dalga', 'ses', 'goruntu', 'resim', 'kareler', 'kutular', 'zaman_cizgisi', 'ortak_tablo', 'kayit_tablosu']);

const sirali = (s: Sema): [string, Sema][] => Object.entries<Sema>(s.properties ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
/** Plan üreticisinin gizli alan kuralı (aplikasyon/uretim/uret.py: GIZLI); kural öncesi planlarda işaret eksik kalabiliyor. */
const GIZLI = /^password$|secret|^key_base64$|pkcs8|private_key/;
const ENLEM = /^(lat|latitude|enlem)[0-9]*_column$|^y_column$/;
const BOYLAM = /^(lon|lng|longitude|boylam)[0-9]*_column$|^x_column$/;

function ciktiEsle(sema: Sema): CiktiEsleme[] {
  const p: Record<string, Sema> = sema.properties ?? {};
  const l = sirali(sema).map(([alan, s]) => ({ alan, gorunumler: gorunumler(alan, s, p) }));
  if (p.latitude && p.longitude) l.unshift({ alan: '*', gorunumler: ['harita'] });
  return l;
}

/** Şablonun istediği görünümü önce çıktıda, sonra kullanıcının girdisinde arar. */
function anaBul(sablon: Sablon, ciktilar: CiktiEsleme[], girdiler: CiktiEsleme[]): AnaGorunum | null {
  for (const g of GEREKLI[sablon] ?? []) {
    for (const [kaynak, liste] of [['cikti', ciktilar], ['girdi', girdiler]] as const) {
      const e = liste.find((x) => x.gorunumler.includes(g));
      if (e) return { kaynak, alan: e.alan, gorunum: g };
    }
  }
  return null;
}

export function esle(app: AppKaydi): ArayuzPlani {
  const gs = sirali(app.girdi_semasi);
  const tabloAlani = gs.find(([a, s]) => girdiBileseni(a, s) === 'ortak_tablo')?.[0];
  const belgeMi = ['belge', 'kod'].includes(app.arayuz.ui_template);
  const girdiler: GirdiEsleme[] = gs.map(([alan, s]) => {
    let bilesen = girdiBileseni(alan, s, app.arayuz.kontroller[alan]);
    if (bilesen === 'metin_alani' && belgeMi) bilesen = 'belge';
    return { alan, bilesen, hassas: app.hassas.includes(alan) || GIZLI.test(alan), genis: GENIS.has(bilesen), ...(bilesen.startsWith('sutun_secici') && tabloAlani ? { tablo: tabloAlani } : {}) };
  });
  const ciktilar = ciktiEsle(app.cikti_semasi);
  const girdiGorunumleri = gs.map(([alan, s]) => ({ alan, gorunumler: gorunumler(alan, s, app.girdi_semasi.properties) }));
  const konumlu = !!tabloAlani && gs.some(([a]) => ENLEM.test(a)) && gs.some(([a]) => BOYLAM.test(a));
  if (konumlu) {
    girdiGorunumleri.find((g) => g.alan === tabloAlani)!.gorunumler.push('harita');
  }

  if (tabloAlani && ['start_column', 'end_column'].every((a) => gs.some(([x]) => x === a))) {
    girdiGorunumleri.find((g) => g.alan === tabloAlani)!.gorunumler.push('zaman_cizgisi');
  }

  const katalog = app.arayuz.ui_template;
  const istisna = (ozel.sablon as Record<string, { sablon: string; neden: string }>)[app.app_id];
  let uygulanan: Sablon = katalog;
  let neden: string | null = null;
  let ana = anaBul(katalog, ciktilar, girdiGorunumleri);
  if (istisna) {
    uygulanan = istisna.sablon as Sablon;
    neden = istisna.neden;
    ana = null;
    for (const g of girdiler) if (g.bilesen === 'belge') g.bilesen = 'kod';
  } else if ((GEREKLI[katalog] && !ana) || (katalog === 'dosya_secici' && !girdiler.some((g) => g.bilesen.startsWith('dosya_')))) {
    neden = NEDEN[katalog] ?? null;
    uygulanan = YEDEK.find((y) => y !== katalog && (ana = anaBul(y, ciktilar, girdiGorunumleri))) ?? 'form';
  }
  // Şablonun gösterdiği görünüm, alanın görünüm listesinde öne alınır.
  if (ana?.kaynak === 'cikti') {
    const e = ciktilar.find((c) => c.alan === ana!.alan)!;
    e.gorunumler = [ana.gorunum, ...e.gorunumler.filter((g) => g !== ana!.gorunum)];
  }

  // Koordinat sütunu seçilen işlerin sonuç tablosu da haritada açılabilir; ilk görünüm tablo kalır.
  if (konumlu) for (const c of ciktilar) if (c.gorunumler.includes('ortak_tablo') && !c.gorunumler.includes('harita')) c.gorunumler.push('harita');

  const yerlesim = YERLESIM[app.arayuz.ui_kind];
  const tur: ArayuzTuru = yerlesim === 'calisma_alani' ? 'D' : yerlesim !== 'widget' ? 'C'
    : ciktilar.some((c) => ETKILESIMLI.has(c.gorunumler[0])) || (ana && ETKILESIMLI.has(ana.gorunum)) ? 'B' : 'A';
  return {
    bicim: 'skillpack-arayuz-plani/0.1', app_id: app.app_id, ad: app.ad, tur, yerlesim,
    sablon: { katalog, uygulanan, neden }, girdiler, ciktilar, ana, ozel: (ozel.widget as Record<string, string>)[app.app_id] ?? null,
    baglanti: { koordinator: app.koordinator.kimlik, plan: app.plan.ad, plan_sha256: app.plan.sha256, izinler: [...app.yetki.gerekli].sort(), onay: app.yetki.onay },
    yapmadiklari: app.ortam_islemleri,
    isaretsiz_gizli: gs.map(([a]) => a).filter((a) => GIZLI.test(a) && !app.hassas.includes(a)),
  };
}
