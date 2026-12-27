import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { AppKatalogu, BellekDeposu, merkezKur } from '../src/index.mjs';
import { AppHatasi } from '../src/kurallar.mjs';

export const KOK = fileURLToPath(new URL('../../katalog', import.meta.url));
export const json = (yol) => JSON.parse(readFileSync(new URL(yol, import.meta.url), 'utf8'));
export const katalog = new AppKatalogu(KOK);
const ajv = new Ajv2020({ strict: false });
export const olayGecerli = ajv.compile(json('../sozlesme/olay.schema.json'));
export const appGecerli = ajv.compile(json('../sozlesme/app.schema.json'));
export const komutGecerli = ajv.compile(json('../sozlesme/komut.schema.json'));

/** Tek adımlı sahte aplikasyonlar için küçük katalog: gerçek Koordinator sınıfı, uydurma plan. */
export const sahteKatalog = (kayit) => ({
  var: (id) => Object.hasOwn(kayit, id),
  koordinator: (id) => kayit[id],
});

/** Elle ilerletilen adım yürütücü: her çağrı bekler, test sonucu verir. */
export class SahteKopru {
  cagrilar = [];
  calistir(istek, signal) {
    return new Promise((coz, red) => {
      const c = { istek, signal, bitti: false, coz: (v) => { c.bitti = true; coz(v); }, hata: (kod) => { c.bitti = true; red(new AppHatasi(kod, istek.adim)); } };
      signal.addEventListener('abort', () => { if (!c.bitti) c.hata('CANCELLED'); });
      this.cagrilar.push(c);
    });
  }
  bekleyen() { return this.cagrilar.filter((c) => !c.bitti); }
  async kapat() {}
}

export const tur = () => new Promise((coz) => setImmediate(coz));

export function kur(ek = {}) {
  const olaylar = [];
  const kopru = ek.kopru ?? new SahteKopru();
  const depo = ek.depo ?? new BellekDeposu();
  const merkez = merkezKur({ katalog, depo, kopru, ...ek, olay: (o) => {
    if (!olayGecerli(o)) throw new Error(`olay şemaya uymuyor: ${JSON.stringify(o)} ${JSON.stringify(olayGecerli.errors)}`);
    olaylar.push(o);
  } });
  return { merkez, olaylar, kopru, depo, sonuc: (id) => olaylar.find((o) => o.tur === 'app.sonuc' && o.kosu_id === id),
    red: (id) => olaylar.filter((o) => o.tur === 'app.reddedildi' && o.kosu_id === id).map((o) => o.hata.kod) };
}
