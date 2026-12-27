#!/usr/bin/env node
/**
 * Mevcut katalog ve aplikasyon tanımlarını arayüzün okuyacağı biçimde birleştirir.
 * Hiçbir tanımı değiştirmez; şema ve sha256 denetimi geçmeyen kayıtla paket üretmez.
 *   girdi : ../katalog/arayuz/*.json, ../katalog/planlar, ../aplikasyon/{kayitlar.json,tanimlar,sozlesme}
 *   çıktı : public/katalog/{dizin.json,app/<app_id>.json}
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { okunurAd } from '../src/ortak/harf.ts';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const oku = (yol) => readFileSync(join(KOK, yol));
const json = (yol) => JSON.parse(oku(yol));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

export function paketle() {
  const ajv = new Ajv2020({ strict: false });
  const appGecerli = ajv.compile(json('aplikasyon/sozlesme/app.schema.json'));
  const arayuz = json('katalog/arayuz/arayuz.schema.json');
  ajv.addSchema(arayuz);
  const kayitGecerli = Object.fromEntries(['gorev', 'beceri', 'uygulama'].map((a) => [a, ajv.compile({ $ref: `${arayuz.$id}#/$defs/${a}` })]));
  const denetle = (gecerli, v, ad) => { if (!gecerli(v)) throw new Error(`${ad}: ${ajv.errorsText(gecerli.errors)}`); };

  const kaynak = {
    gorev: new Map(json('katalog/arayuz/gorevler.json').gorevler.map((g) => (denetle(kayitGecerli.gorev, g, g.task_id), [g.task_id, g]))),
    beceri: new Map(json('katalog/arayuz/beceriler.json').beceriler.map((b) => (denetle(kayitGecerli.beceri, b, b.ad), [b.ad, { ...b, ...b.arayuz }]))),
    sektor: new Map(json('katalog/arayuz/uygulamalar-100-sektor.json').uygulamalar.map((u) => (denetle(kayitGecerli.uygulama, u, u.uygulama), [u.uygulama, u]))),
  };
  const kayitBayt = oku('aplikasyon/kayitlar.json');
  const dizin = [];
  const applar = new Map();
  for (const k of JSON.parse(kayitBayt).aplikasyonlar) {
    const bayt = oku(`aplikasyon/${k.tanim}`);
    if (sha256(bayt) !== k.tanim_sha256) throw new Error(`${k.app_id}: tanım özeti kayıtla uyuşmuyor`);
    const t = JSON.parse(bayt);
    denetle(appGecerli, t, k.app_id);
    const a = kaynak[t.tur].get(t.arayuz.kayit);
    if (!a) throw new Error(`${k.app_id}: arayüz kaydı yok (${t.arayuz.kayit})`);
    if (a.ui_kind !== t.arayuz.ui_kind) throw new Error(`${k.app_id}: ui_kind uyuşmuyor`);
    const plan = json(`katalog/${t.plan.dosya}`);
    const kategori = a.kategori.ad;
    const ad = t.tur === 'sektor' ? okunurAd(t.ad, `${t.aciklama} ${a.sektor?.ad ?? ''}`) : t.ad;
    const app = {
      app_id: t.app_id, tur: t.tur, ad, aciklama: t.aciklama, kategori, kayit: t.arayuz.kayit,
      koordinator: t.koordinator, plan: { ad: t.plan.ad, surum: t.plan.surum, sha256: t.plan.sha256 },
      beceriler: t.beceriler.map((b) => ({ ad: b.ad, surum: b.surum })),
      girdi_semasi: t.girdi_semasi, cikti_semasi: t.cikti_semasi, yetki: t.yetki, ortam_islemleri: t.sinirlar.ortam_islemleri,
      hassas: Object.entries(plan.inputs).filter(([, g]) => g.sensitive === true).map(([ad]) => ad).sort(),
      arayuz: {
        ui_kind: a.ui_kind, ui_template: a.ui_template, ekran: a.ekran ?? null,
        kontroller: Object.fromEntries((a.girdi ?? []).map((g) => [g.alan, g.kontrol])),
        aciklamalar: Object.fromEntries((a.girdi ?? []).filter((g) => g.aciklama).map((g) => [g.alan, g.aciklama])),
      },
    };
    applar.set(t.app_id, app);
    dizin.push({ app_id: t.app_id, tur: t.tur, ad, aciklama: t.aciklama.slice(0, 140), kategori, sektor: a.sektor?.ad ?? null, ui_kind: a.ui_kind, onay: t.yetki.onay, izinler: t.yetki.gerekli });
  }
  const harici = json('katalog/arayuz/harici-paketler.json');
  const paketler = Object.values(harici).find(Array.isArray).map((p) => ({ ad: p.ad, baslik: p.baslik, kategori: p.kategori.ad }));
  return { kayit_sha256: sha256(kayitBayt), dizin, applar, desteklenmeyen: paketler };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hedef = join(KOK, 'masaustu/public/katalog');
  const { kayit_sha256, dizin, applar, desteklenmeyen } = paketle();
  rmSync(hedef, { recursive: true, force: true });
  mkdirSync(join(hedef, 'app'), { recursive: true });
  writeFileSync(join(hedef, 'dizin.json'), JSON.stringify({ kayit_sha256, aplikasyonlar: dizin, desteklenmeyen }));
  for (const [id, a] of applar) writeFileSync(join(hedef, 'app', `${id}.json`), JSON.stringify(a));
  console.log(`${dizin.length} aplikasyon paketlendi, ${desteklenmeyen.length} harici paket desteklenmiyor olarak işaretlendi`);
}
