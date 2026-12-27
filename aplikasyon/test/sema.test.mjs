import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createMachine } from 'xstate';
import { Koordinator } from '../src/index.mjs';
import { sha256 } from '../src/kurallar.mjs';
import { appGecerli, json, katalog, KOK, komutGecerli } from './ortak.mjs';

const tanimlar = katalog.kayitlar.map((k) => json(`../${k.tanim}`));

test('1347 aplikasyonun tanımı sözleşmeye uyar ve koordinatörü kurulur', () => {
  assert.equal(tanimlar.length, 1347);
  for (const t of tanimlar) {
    assert.ok(appGecerli(t), `${t.app_id}: ${JSON.stringify(appGecerli.errors)}`);
    assert.equal(katalog.koordinator(t.app_id).tanim.app_id, t.app_id);
  }
});

test('kimlik, koordinatör ve plan her aplikasyonda tekildir', () => {
  for (const al of [(t) => t.app_id, (t) => t.koordinator.kimlik, (t) => t.plan.dosya, (t) => t.plan.sha256]) {
    assert.equal(new Set(tanimlar.map(al)).size, tanimlar.length);
  }
});

test('katalogdaki bütün görevler, sektör planları ve beceriler bir aplikasyona bağlıdır', () => {
  const kayit = (t) => new Set(tanimlar.filter((x) => x.tur === t).map((x) => x.arayuz.kayit));
  const gorevler = json('../../katalog/arayuz/gorevler.json').gorevler;
  assert.equal(gorevler.length, 241);
  assert.deepEqual(kayit('gorev'), new Set(gorevler.map((g) => g.task_id)));
  const sektor = json('../../katalog/arayuz/uygulamalar-100-sektor.json').uygulamalar;
  assert.equal(sektor.length, 997);
  assert.deepEqual(kayit('sektor'), new Set(sektor.map((u) => u.uygulama)));
  const beceriler = new Set(json('../../katalog/arayuz/beceriler.json').beceriler.map((b) => b.ad));
  assert.equal(beceriler.size, 592);
  assert.deepEqual(new Set(tanimlar.flatMap((t) => t.beceriler.map((b) => b.ad))), beceriler);
});

test('sabitlenen her arşiv özeti depodaki dosyayla aynıdır', () => {
  const arsivler = new Map(tanimlar.flatMap((t) => t.beceriler.map((b) => [b.arsiv, b.sha256])));
  for (const [arsiv, ozet] of arsivler) assert.equal(sha256(readFileSync(join(KOK, arsiv))), ozet, arsiv);
});

test('onay, izin ve deneme kuralı görev kaydından gelir', () => {
  for (const g of json('../../katalog/arayuz/gorevler.json').gorevler) {
    const t = katalog.koordinator(`gorev-${g.task_id.replace('.', '-')}`).tanim;
    assert.deepEqual([t.yetki.onay, t.yetki.gerekli, t.hata.maks_deneme], [g.approval_policy, [...g.permission].sort(), g.retry_policy.maks_deneme]);
    if (g.approval_policy === 'acik_onay') assert.equal(t.hata.maks_deneme, 1);
  }
});

test('koordinatör planla uyuşmayan tanımı kurmaz', () => {
  const t = json('../tanimlar/gorev/gorev-4-13.json');
  const bayt = readFileSync(join(KOK, t.plan.dosya));
  const boz = (f) => { const c = structuredClone(t); f(c); return () => new Koordinator(c, bayt); };
  assert.doesNotThrow(boz(() => {}));
  for (const f of [
    (c) => { c.bicim = 'x'; }, (c) => { c.beceriler.pop(); }, (c) => { c.beceriler[0].surum = '9.9.9'; }, (c) => { c.beceriler[0].sha256 = '0'.repeat(64); },
    (c) => { delete c.girdi_semasi.properties.law; }, (c) => { c.cikti_semasi.properties.fazla = {}; }, (c) => { c.plan.ad = 'baska'; },
  ]) assert.throws(boz(f), { kod: 'APP_TANIMI_GECERSIZ' });
  assert.throws(() => new Koordinator(t, Buffer.concat([bayt, Buffer.from(' ')])), { kod: 'APP_TANIMI_GECERSIZ' });
  // Planda ileri adıma ya da olmayan girdiye bağlantı: özet doğru olsa da kurulmaz.
  for (const [a, b] of [['inputs.samples', 'inputs.yok'], ['inputs.samples', 'steps.packetize.result.packets_base64']]) {
    const plan = Buffer.from(bayt.toString().replace(`"${a}"`, `"${b}"`));
    const c = structuredClone(t);
    c.plan.sha256 = sha256(plan);
    assert.throws(() => new Koordinator(c, plan), { kod: 'APP_TANIMI_GECERSIZ' });
  }
});

test('makine JSON dosyaları XState tarafından okunur', () => {
  for (const ad of ['zincir-app', 'merkez']) assert.equal(createMachine(json(`../makineler/${ad}.machine.json`)).id, ad);
});

test('komut sözleşmesi eksik ve fazla alanı reddeder', () => {
  const b = { bicim: 'skillpack-komut/0.1' };
  assert.ok(komutGecerli({ ...b, komut: 'baslat', kosu_id: 'a', app_id: 'x', girdi: {} }));
  assert.ok(komutGecerli({ ...b, komut: 'kapat' }));
  for (const k of [{ komut: 'baslat', kosu_id: 'a' }, { komut: 'onayla', kosu_id: 'a' }, { komut: 'iptal' }, { komut: 'iptal', kosu_id: '../a' }, { komut: 'kapat', izin: ['ag'] }]) assert.ok(!komutGecerli({ ...b, ...k }));
});

test('yürütme kodunda saat, rastgelelik, ağ ve model çağrısı yoktur', () => {
  const src = new URL('../src/', import.meta.url);
  for (const ad of readdirSync(src)) {
    const kod = readFileSync(new URL(ad, src), 'utf8');
    assert.doesNotMatch(kod, /Math\.random|\bDate\b|performance\.now|randomUUID|\bfetch\(|node:https?|node:net|openai|anthropic/, ad);
  }
});
