/**
 * Aplikasyon koordinatörü: girdi ve yetki denetimi, plan okuma, beceri eşleme ve sıralama,
 * adımlar arası veri aktarımı, çıktı denetimi. Saf ve eşzamanlıdır; beceri çağırmaz.
 * Planda olmayan adımı, bağlantıyı ya da beceriyi üretmez: uyuşmazlıkta kurulmaz.
 */
import Ajv2020 from 'ajv/dist/2020.js';
import { APP_BICIMI, AppHatasi, geriCekilmeMs, kendi, sha256, YENIDEN_DENENEBILIR } from './kurallar.mjs';

const ajv = new Ajv2020({ strict: false, allErrors: false, validateFormats: false });
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export class Koordinator {
  #girdiler;
  #ciktilar;

  /** @param tanim aplikasyon JSON'u  @param planBaytlari planın dosyadaki baytları */
  constructor(tanim, planBaytlari) {
    const red = (yer) => { throw new AppHatasi('APP_TANIMI_GECERSIZ', yer); };
    if (tanim?.bicim !== APP_BICIMI) red('bicim');
    if (sha256(planBaytlari) !== tanim.plan.sha256) red('plan.sha256');
    const plan = JSON.parse(planBaytlari.toString('utf8'));
    if (plan.name !== tanim.plan.ad || plan.version !== tanim.plan.surum) red('plan.ad');
    const izinli = new Map(tanim.beceriler.map((b) => [b.ad, b]));
    const gorulen = new Set();
    for (const adim of plan.steps) {
      const b = izinli.get(adim.skill.name);
      if (!b || b.surum !== adim.skill.version || b.sha256 !== adim.skill.archive_sha256) red(`beceriler.${adim.skill.name}`);
      for (const kaynak of Object.values(adim.bind ?? {})) this.#baglantiDenetle(kaynak, plan, gorulen, red);
      gorulen.add(adim.id);
    }
    for (const c of Object.values(plan.outputs)) this.#baglantiDenetle(c.from, plan, gorulen, red);
    const esit = (a, b) => JSON.stringify(Object.keys(a).sort()) === JSON.stringify(Object.keys(b).sort());
    if (!esit(tanim.girdi_semasi.properties, plan.inputs)) red('girdi_semasi');
    if (!esit(tanim.cikti_semasi.properties, plan.outputs)) red('cikti_semasi');
    this.tanim = tanim;
    this.plan = plan;
    this.adimlar = plan.steps;
    this.gizli = Object.values(plan.inputs).some((g) => g.sensitive === true);
    this.#girdiler = new Map(Object.entries(plan.inputs).map(([ad, g]) => [ad, ajv.compile(g.schema)]));
    this.#ciktilar = ajv.compile(tanim.cikti_semasi);
  }

  #baglantiDenetle(kaynak, plan, gorulen, red) {
    const [tur, ad, alan] = kaynak.split('.');
    const var_ = tur === 'inputs' ? Object.hasOwn(plan.inputs, ad) : tur === 'steps' && gorulen.has(ad) && alan === 'result';
    if (!var_) red(`baglanti.${kaynak}`);
  }

  /** Uygunsa null, değilse {kod, yer}. Kodlar mevcut yürütücüyle aynıdır. */
  girdiDenetle(girdi) {
    if (!girdi || typeof girdi !== 'object' || Array.isArray(girdi)) return { kod: 'INVALID_START_INPUT', yer: 'inputs' };
    const fazla = Object.keys(girdi).sort().find((ad) => !this.#girdiler.has(ad));
    if (fazla !== undefined) return { kod: 'UNKNOWN_START_INPUT', yer: `inputs.${fazla}` };
    for (const [ad, uygun] of this.#girdiler) {
      if (!Object.hasOwn(girdi, ad)) return { kod: 'MISSING_INPUT', yer: `inputs.${ad}` };
      if (!uygun(girdi[ad])) return { kod: 'INVALID_START_INPUT', yer: `inputs.${ad}` };
    }
    return null;
  }

  yetkiDenetle(izinler) {
    const eksik = this.tanim.yetki.gerekli.filter((i) => !izinler.includes(i));
    return eksik.length ? { kod: 'YETKI_EKSIK', yer: `yetki.${eksik[0]}` } : null;
  }

  get onayGerekli() { return this.tanim.yetki.onay === 'acik_onay'; }

  #oku(kaynak, girdi, sonuclar) {
    const [tur, ad, , ...alanlar] = kaynak.split('.');
    let deger = kendi(tur === 'inputs' ? girdi : sonuclar, ad);
    if (tur === 'steps') for (const alan of alanlar) deger = deger === undefined ? undefined : kendi(deger, alan);
    if (deger === undefined) throw new AppHatasi('BAGLANTI_BOS', kaynak);
    return deger;
  }

  /** Sıradaki adımın Runner isteği: sabit parametreler + plandaki bağlantılar. */
  istekKur(sira, girdi, sonuclar) {
    const adim = this.adimlar[sira];
    const istek = { ...(adim.params ?? {}) };
    for (const [hedef, kaynak] of Object.entries(adim.bind ?? {})) istek[hedef] = this.#oku(kaynak, girdi, sonuclar);
    return { adim: adim.id, beceri: adim.skill.name, surum: adim.skill.version, sha256: adim.skill.archive_sha256, girdi: istek };
  }

  /** deneme: başarısız olan denemenin numarası (1'den başlar). */
  yenidenDenenir(hata, deneme) {
    return YENIDEN_DENENEBILIR.has(hata.kod) && deneme < this.tanim.hata.maks_deneme;
  }

  bekleme(deneme) { return geriCekilmeMs(deneme); }

  /** {ciktilar} ya da {hata}. */
  ciktiKur(girdi, sonuclar) {
    const ciktilar = {};
    try {
      for (const [ad, c] of Object.entries(this.plan.outputs)) {
        const deger = this.#oku(c.from, girdi, sonuclar);
        if (c.encoding === 'base64' && !(typeof deger === 'string' && BASE64.test(deger))) {
          return { hata: { kod: 'OUTPUT_DECODE', yer: `outputs.${ad}` } };
        }
        ciktilar[ad] = deger;
      }
    } catch (e) {
      return { hata: { kod: e.kod ?? 'YURUTUCU_HATASI', yer: e.yer ?? 'outputs' } };
    }
    return this.#ciktilar(ciktilar) ? { ciktilar } : { hata: { kod: 'CIKTI_SEMASI', yer: 'outputs' } };
  }
}
