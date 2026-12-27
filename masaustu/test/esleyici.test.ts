import Ajv2020 from 'ajv/dist/2020.js';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { CIKTI, CIKTI_ADI, GIRDI, OZEL } from '../src/bilesenler/kayit';
import bilesenKaydi from '../src/esleyici/bilesen-kaydi.json';
import ozelKayit from '../src/esleyici/ozel-kayit.json';
import planSemasi from '../src/esleyici/arayuz-plani.schema.json';
import { esle } from '../src/esleyici/esle';
import type { AppKaydi } from '../src/esleyici/turler';
import { dogrula } from '../src/ortak/dogrula';
import { IZIN } from '../src/ortak/izinler';
import { KATEGORI } from '../src/ortak/simge';
import { paketle } from '../uretim/katalog-paketle.mjs';

const paket = paketle() as { applar: Map<string, AppKaydi>; dizin: { kategori: string }[] };
const applar = [...paket.applar.values()];
const ajv = new Ajv2020({ strict: false });
const ters = (v: any): any => (Array.isArray(v) ? v.map(ters) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, ters(x)])) : v);

describe('eşleyici', () => {
  test('1.347 aplikasyonun hepsi geçerli bir arayüz planına eşlenir', () => {
    const g = ajv.compile(planSemasi);
    expect(applar).toHaveLength(1347);
    for (const a of applar) if (!g(esle(a))) throw new Error(`${a.app_id}: ${ajv.errorsText(g.errors)}`);
  });
  test('aynı tanım, alan sırası değişse de aynı planı verir', () => {
    for (const a of applar) expect(JSON.stringify(esle(ters(a)))).toBe(JSON.stringify(esle(a)));
  });
  test('eşleme girdiyi değiştirmez', () => {
    for (const a of applar.slice(0, 200)) { const o = JSON.stringify(a); esle(a); expect(JSON.stringify(a)).toBe(o); }
  });
  test('her şema alanı tam bir bileşene, her çıktı en az bir görünüme bağlanır', () => {
    for (const a of applar) {
      const p = esle(a);
      expect(p.girdiler.map((g) => g.alan).sort()).toEqual(Object.keys(a.girdi_semasi.properties ?? {}).sort());
      expect(p.ciktilar.map((c) => c.alan).filter((x) => x !== '*').sort()).toEqual(Object.keys(a.cikti_semasi.properties ?? {}).sort());
      for (const g of p.girdiler) expect(GIRDI).toHaveProperty(g.bilesen);
      for (const c of p.ciktilar) for (const g of c.gorunumler) expect(CIKTI).toHaveProperty(g);
    }
  });
  test('uygulanmayan her katalog önerisinin nedeni yazılıdır', () => {
    for (const a of applar) { const { sablon } = esle(a); if (sablon.katalog !== sablon.uygulanan) expect(sablon.neden).toBeTruthy(); }
  });
  test('gizli girdi, işareti eksik planda da maskelenir ve bildirilir', () => {
    const l = applar.map(esle).filter((p) => p.isaretsiz_gizli.length);
    expect(l.length).toBeGreaterThan(0);
    for (const p of l) for (const a of p.isaretsiz_gizli) expect(p.girdiler.find((g) => g.alan === a)!.hassas).toBe(true);
  });
});

describe('bileşen kaydı', () => {
  test('kayıt dosyası ile yüklenen bileşenler aynıdır', () => {
    expect(Object.keys(GIRDI).sort()).toEqual(Object.keys(bilesenKaydi.girdi).sort());
    expect(Object.keys(CIKTI).sort()).toEqual(Object.keys(bilesenKaydi.cikti).sort());
    expect(Object.keys(CIKTI_ADI).sort()).toEqual(Object.keys(CIKTI).sort());
    expect(Object.keys(OZEL).sort()).toEqual(Object.keys(bilesenKaydi.ozel).sort());
    for (const id of Object.values(ozelKayit.widget)) expect(OZEL).toHaveProperty(id);
  });
  test('özel kayıtlar var olan aplikasyonlara bağlıdır', () => {
    for (const id of [...Object.keys(ozelKayit.widget), ...Object.keys(ozelKayit.sablon)]) expect(paket.applar.has(id)).toBe(true);
  });
  test('kayıttaki her kütüphane sabit sürümle bağımlılıktır', () => {
    const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
    for (const k of new Set([bilesenKaydi.girdi, bilesenKaydi.cikti, bilesenKaydi.ozel].flatMap((x) => Object.values(x).flat()))) expect(dependencies[k as string]).toMatch(/^\d+\.\d+\.\d+$/);
  });
  test('her kategorinin simgesi ve her iznin adı vardır', () => {
    for (const k of new Set(paket.dizin.map((d) => d.kategori))) expect(KATEGORI).toHaveProperty(k);
    for (const i of new Set(applar.flatMap((a) => a.yetki.gerekli))) expect(IZIN).toHaveProperty(i);
    const rust = /IZINLER[^=]*=\s*\[([\s\S]*?)\]/.exec(readFileSync('src-tauri/src/merkez.rs', 'utf8'))![1].match(/"(\w+)"/g)!.map((s) => s.slice(1, -1));
    expect(Object.keys(IZIN).sort()).toEqual(rust.sort());
  });
});

describe('girdi doğrulama', () => {
  const ornekler = JSON.parse(readFileSync('public/ornek-girdiler.json', 'utf8')) as Record<string, Record<string, unknown>>;
  test('örnek girdilerin hepsi geçer', () => {
    for (const [id, g] of Object.entries(ornekler)) expect([id, dogrula(paket.applar.get(id)!.girdi_semasi, g)]).toEqual([id, {}]);
  });
  test('bozulan girdide karar Ajv ile aynıdır', () => {
    let n = 0;
    for (const [id, g] of Object.entries(ornekler)) {
      const s = paket.applar.get(id)!.girdi_semasi;
      const v = ajv.compile(s);
      for (const alan of Object.keys(g)) for (const bozuk of [undefined, null, -1, '', [], {}, 'x'.repeat(5), [[1]]]) {
        const y = { ...g, [alan]: bozuk } as Record<string, unknown>;
        if (bozuk === undefined) delete y[alan];
        const bizim = Object.keys(dogrula(s, y)).length === 0;
        if (bizim !== v(y)) throw new Error(`${id}.${alan} = ${JSON.stringify(bozuk)}: arayüz ${bizim}, Ajv ${!bizim}`);
        n += 1;
      }
    }
    expect(n).toBeGreaterThan(5000);
  });
});
