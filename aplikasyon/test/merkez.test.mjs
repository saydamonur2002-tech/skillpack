/** Merkez ve aplikasyon aktörleri; adım sonuçları sahte, durum makinesi ve koordinatör gerçek. */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SimulatedClock } from 'xstate';
import { BellekDeposu, DosyaDeposu, Koordinator } from '../src/index.mjs';
import { sha256 } from '../src/kurallar.mjs';
import { kur, sahteKatalog, SahteKopru, tur } from './ortak.mjs';

function app(id, { onay = 'yok', gerekli = [], maks_deneme = 3, gizli = false } = {}) {
  const beceri = { ad: 'ornek', surum: '1.0.0', sha256: 'a'.repeat(64) };
  const skill = { name: beceri.ad, version: beceri.surum, archive_sha256: beceri.sha256 };
  const plan = { name: id, version: '1.0.0', inputs: { x: { schema: { type: 'integer' }, ...(gizli ? { sensitive: true } : {}) } },
    steps: [{ id: 'bir', skill, params: { k: 1 }, bind: { x: 'inputs.x' } }, { id: 'iki', skill, params: {}, bind: { x: 'steps.bir.result.y' } }],
    outputs: { y: { from: 'steps.iki.result.y', encoding: 'json' } } };
  const bayt = Buffer.from(JSON.stringify(plan));
  const nesne = (ad) => ({ type: 'object', additionalProperties: false, required: [ad], properties: { [ad]: { type: 'integer' } } });
  return new Koordinator({ bicim: 'skillpack-app/0.1', app_id: id, plan: { ad: id, surum: '1.0.0', sha256: sha256(bayt) }, beceriler: [beceri],
    girdi_semasi: nesne('x'), cikti_semasi: nesne('y'), yetki: { gerekli, onay }, hata: { maks_deneme, sure_siniri_ms: 60000 } }, bayt);
}
const K = sahteKatalog({ a: app('a'), b: app('b'), onayli: app('onayli', { onay: 'acik_onay', gerekli: ['ag'], maks_deneme: 1 }), gizli: app('gizli', { gizli: true }) });
const yeni = (ek) => kur({ katalog: K, ...ek });

/** Bekleyen bütün adımları kuyruktaki sırayla tamamlar: y = x + 1. */
async function yurut(kopru, sec = (l) => l[0]) {
  for (await tur(); kopru.bekleyen().length; await tur()) { const c = sec(kopru.bekleyen()); c.coz({ y: c.istek.girdi.x + 1 }); }
}
const iz = (olaylar, id) => olaylar.filter((o) => o.kosu_id === id);

test('koordinatör adımları sırayla kurar ve veriyi yalnız plandaki bağla taşır', async () => {
  const o = yeni();
  o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 5 } });
  await yurut(o.kopru);
  assert.deepEqual(o.kopru.cagrilar.map((c) => [c.istek.adim, c.istek.girdi]), [['bir', { k: 1, x: 5 }], ['iki', { x: 6 }]]);
  assert.deepEqual([o.sonuc('k').durum, o.sonuc('k').ciktilar], ['tamamlandi', { y: 7 }]);
});

test('determinizm: tamamlanma sırası değişse de her koşunun olay dizisi aynıdır', async () => {
  const dizi = [];
  for (const sec of [(l) => l[0], (l) => l.at(-1), (l) => l[l.length >> 1]]) {
    const o = yeni({ esZamanli: 3 });
    for (const [i, id] of ['p', 'q', 'r'].entries()) o.merkez.baslat({ kosu_id: id, app_id: i % 2 ? 'b' : 'a', girdi: { x: i } });
    await yurut(o.kopru, sec);
    dizi.push(['p', 'q', 'r'].map((id) => iz(o.olaylar, id)));
  }
  assert.deepEqual(dizi[1], dizi[0]);
  assert.deepEqual(dizi[2], dizi[0]);
});

test('eş zamanlı sınır aşılmaz, sıra başlatma sırasıdır', async () => {
  const o = yeni({ esZamanli: 2 });
  for (let i = 0; i < 6; i++) o.merkez.baslat({ kosu_id: `k${i}`, app_id: 'a', girdi: { x: i * 10 } });
  let enCok = 0;
  await yurut(o.kopru, (l) => { enCok = Math.max(enCok, l.length); return l[0]; });
  assert.equal(enCok, 2);
  for (let i = 0; i < 6; i++) assert.deepEqual(o.sonuc(`k${i}`).ciktilar, { y: i * 10 + 2 });
  const ilk = o.kopru.cagrilar.filter((c) => c.istek.adim === 'bir').map((c) => c.istek.girdi.x);
  assert.deepEqual(ilk, [0, 10, 20, 30, 40, 50]);
});

test('izolasyon: bir koşunun hatası ve iptali diğerlerini etkilemez', async () => {
  const o = yeni({ esZamanli: 3 });
  for (const id of ['hata', 'iptal', 'saglam']) o.merkez.baslat({ kosu_id: id, app_id: 'a', girdi: { x: 1 } });
  await tur();
  const [h, i] = o.kopru.bekleyen();
  h.hata('INVALID_INPUT');
  o.merkez.iptal('iptal');
  await tur();
  assert.ok(i.signal.aborted);
  await yurut(o.kopru);
  assert.deepEqual(o.sonuc('hata').hata, { kod: 'INVALID_INPUT', yer: 'steps.bir' });
  assert.deepEqual([o.sonuc('iptal').durum, o.sonuc('iptal').hata.kod], ['iptal', 'CANCELLED']);
  assert.deepEqual(o.sonuc('saglam').ciktilar, { y: 3 });
});

test('geçici hata sabit aralıkla en çok üç kez denenir', async () => {
  const saat = new SimulatedClock();
  const o = yeni({ saat });
  o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
  for (const bekle of [1000, 2000]) {
    await tur();
    o.kopru.bekleyen()[0].hata('TIMEOUT');
    await tur();
    saat.increment(bekle - 1);
    await tur();
    assert.equal(o.kopru.bekleyen().length, 0);
    saat.increment(1);
  }
  await tur();
  o.kopru.bekleyen()[0].hata('TIMEOUT');
  await tur();
  assert.equal(o.kopru.cagrilar.length, 3);
  assert.deepEqual(o.sonuc('k').hata, { kod: 'TIMEOUT', yer: 'steps.bir' });
});

test('kalıcı hata ve açık onaylı görev yeniden denenmez', async () => {
  const o = yeni({ izinler: ['ag'] });
  o.merkez.baslat({ kosu_id: 'kalici', app_id: 'a', girdi: { x: 1 } });
  o.merkez.baslat({ kosu_id: 'onayli', app_id: 'onayli', girdi: { x: 1 } });
  o.merkez.onayla('onayli', 'kişi');
  await tur();
  const [a, b] = o.kopru.bekleyen();
  a.hata('RESOURCE_LIMIT');
  b.hata('TIMEOUT');
  await tur();
  assert.equal(o.kopru.cagrilar.length, 2);
  assert.deepEqual([o.sonuc('kalici').hata.kod, o.sonuc('onayli').hata.kod], ['RESOURCE_LIMIT', 'TIMEOUT']);
});

test('süre sınırı aşılınca adım öldürülür ve yer boşalır', async () => {
  const saat = new SimulatedClock();
  const o = yeni({ saat, esZamanli: 1 });
  o.merkez.baslat({ kosu_id: 'yavas', app_id: 'a', girdi: { x: 1 } });
  o.merkez.baslat({ kosu_id: 'sonraki', app_id: 'a', girdi: { x: 1 } });
  await tur();
  saat.increment(60000);
  await tur();
  assert.ok(o.kopru.cagrilar[0].signal.aborted);
  assert.equal(o.sonuc('yavas').hata.kod, 'SURE_SINIRI');
  await yurut(o.kopru);
  assert.equal(o.sonuc('sonraki').durum, 'tamamlandi');
});

test('onay: onaylayan yoksa beceri çağrılmaz, ret iptal eder', async () => {
  const o = yeni({ izinler: ['ag'] });
  for (const id of ['evet', 'hayir']) o.merkez.baslat({ kosu_id: id, app_id: 'onayli', girdi: { x: 1 } });
  o.merkez.onayla('evet', ' ');
  o.merkez.devam('evet');
  await tur();
  assert.equal(o.kopru.cagrilar.length, 0);
  assert.equal(o.merkez.durum('evet').durum, 'onay_gerekiyor');
  assert.deepEqual(o.red('evet'), ['KOMUT_UYGUN_DEGIL', 'KOMUT_UYGUN_DEGIL']);
  o.merkez.reddet('hayir');
  o.merkez.onayla('evet', 'kişi');
  await yurut(o.kopru);
  assert.equal(o.sonuc('hayir').hata.kod, 'ONAY_REDDEDILDI');
  assert.equal(o.sonuc('evet').durum, 'tamamlandi');
  assert.deepEqual(o.merkez.sonuc('evet').onay, { onaylayan: 'kişi' });
});

test('yetki: merkeze verilmeyen izin komutla yükseltilemez', async () => {
  const o = yeni();
  o.merkez.baslat({ kosu_id: 'k', app_id: 'onayli', girdi: { x: 1 }, izinler: ['ag'] });
  await tur();
  assert.deepEqual(o.sonuc('k').hata, { kod: 'YETKI_EKSIK', yer: 'yetki.ag' });
  assert.equal(o.kopru.cagrilar.length, 0);
});

test('girdi denetimi: eksik, fazla ve yanlış türde girdi hiçbir adımı çalıştırmaz', async () => {
  const o = yeni();
  const durumlar = { eksik: [{}, 'MISSING_INPUT'], fazla: [{ x: 1, z: 1 }, 'UNKNOWN_START_INPUT'], tur: [{ x: 'a' }, 'INVALID_START_INPUT'], bos: [null, 'INVALID_START_INPUT'],
    proto: [JSON.parse('{"__proto__":{"x":1}}'), 'UNKNOWN_START_INPUT'] };
  for (const [id, [girdi]] of Object.entries(durumlar)) o.merkez.baslat({ kosu_id: id, app_id: 'a', girdi });
  await tur();
  for (const [id, [, kod]] of Object.entries(durumlar)) assert.equal(o.sonuc(id).hata.kod, kod, id);
  assert.equal(o.kopru.cagrilar.length, 0);
});

test('çıktı denetimi: şemaya uymayan ya da eksik sonuç tamamlandı sayılmaz', async () => {
  for (const [sonuc, kod] of [[{ y: 'metin' }, 'CIKTI_SEMASI'], [{}, 'BAGLANTI_BOS']]) {
    const o = yeni();
    o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
    await tur();
    o.kopru.bekleyen()[0].coz({ y: 1 });
    await tur();
    o.kopru.bekleyen()[0].coz(sonuc);
    await tur();
    assert.deepEqual([o.sonuc('k').durum, o.sonuc('k').hata.kod, o.sonuc('k').ciktilar], ['basarisiz', kod, null]);
  }
});

test('durdurma adım sınırında uygulanır, yeri bırakır ve kaldığı adımdan sürer', async () => {
  const o = yeni({ esZamanli: 1 });
  o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
  o.merkez.baslat({ kosu_id: 'bekleyen', app_id: 'a', girdi: { x: 1 } });
  await tur();
  o.merkez.durdur('k');
  o.kopru.bekleyen()[0].coz({ y: 2 });
  await tur();
  assert.equal(o.merkez.durum('k').makine_durumu, 'duraklatildi');
  await yurut(o.kopru);
  assert.equal(o.sonuc('bekleyen').durum, 'tamamlandi');
  o.merkez.devam('k');
  await yurut(o.kopru);
  assert.deepEqual(o.sonuc('k').ciktilar, { y: 3 });
  assert.equal(o.kopru.cagrilar.length, 4);
});

test('merkez: bilinmeyen aplikasyon, bozuk ve kullanılmış kimlik reddedilir', async () => {
  const o = yeni();
  o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
  o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
  o.merkez.baslat({ kosu_id: 'y', app_id: 'yok', girdi: {} });
  o.merkez.baslat({ kosu_id: '../k', app_id: 'a', girdi: {} });
  o.merkez.iptal('hic');
  await yurut(o.kopru);
  o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
  assert.deepEqual([o.red('k'), o.red('y'), o.red('../k'), o.red('hic')], [['KOSU_VAR', 'KOSU_VAR'], ['APP_YOK'], ['KOSU_KIMLIGI_GECERSIZ'], ['KOSU_YOK']]);
});

test('kapatma sürenleri bekler, hemen kapatma iptal eder', async () => {
  const o = yeni();
  o.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
  const bitis = o.merkez.kapat();
  o.merkez.baslat({ kosu_id: 'gec', app_id: 'a', girdi: { x: 1 } });
  await yurut(o.kopru);
  await bitis;
  assert.deepEqual([o.sonuc('k').durum, o.red('gec')], ['tamamlandi', ['MERKEZ_KAPANIYOR']]);
  const p = yeni();
  p.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 1 } });
  await tur();
  await p.merkez.kapat({ hemen: true });
  assert.equal(p.sonuc('k').durum, 'iptal');
});

test('kurtarma: bitmiş adım yeniden çalışmaz, sonuç kesintisiz koşuyla aynıdır', async () => {
  const depo = new BellekDeposu();
  const ilk = yeni({ depo });
  ilk.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 5 } });
  await tur();
  ilk.kopru.bekleyen()[0].coz({ y: 6 });
  await tur();
  const ikinci = yeni({ depo: Object.assign(new BellekDeposu(), { kayitlar: new Map(depo.kayitlar) }) }); // ilk süreç burada ölmüş sayılır
  await yurut(ikinci.kopru);
  assert.deepEqual(ikinci.kopru.cagrilar.map((c) => c.istek.adim), ['iki']);
  assert.deepEqual(ikinci.sonuc('k').ciktilar, { y: 7 });
  assert.equal(ikinci.olaylar[0].tur, 'app.kurtarildi');
});

test('kurtarma: onay korunur, izin yeniden denetlenir, dördüncü kesintide durur', async () => {
  const depo = new BellekDeposu();
  const ilk = yeni({ depo, izinler: ['ag'] });
  ilk.merkez.baslat({ kosu_id: 'k', app_id: 'onayli', girdi: { x: 5 } });
  ilk.merkez.onayla('k', 'kişi');
  await tur();
  const anlik = () => Object.assign(new BellekDeposu(), { kayitlar: new Map(depo.kayitlar) });
  const izinsiz = yeni({ depo: anlik() });
  assert.equal(izinsiz.sonuc('k').hata.kod, 'YETKI_EKSIK');
  let o;
  for (let i = 0; i < 3; i++) { o = yeni({ depo, izinler: ['ag'] }); assert.equal(o.merkez.durum('k').durum, 'calisiyor'); }
  o = yeni({ depo, izinler: ['ag'] });
  assert.equal(o.sonuc('k').hata.kod, 'KURTARMA_SINIRI');
});

test('kurtarma: plan değiştiyse koşu sürmez', async () => {
  const depo = new BellekDeposu();
  const ilk = yeni({ depo });
  ilk.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 5 } });
  await tur();
  depo.yaz({ ...depo.oku()[0], plan_sha256: '0'.repeat(64) });
  assert.equal(yeni({ depo }).sonuc('k').hata.kod, 'PLAN_DEGISTI');
});

test('gizli girdi diske yazılmaz; kesilirse koşu açık bir kodla biter', async () => {
  const dizin = mkdtempSync(join(tmpdir(), 'app-depo-'));
  const o = yeni({ depo: new DosyaDeposu(dizin) });
  o.merkez.baslat({ kosu_id: 'yarim', app_id: 'gizli', girdi: { x: 987654 } });
  o.merkez.baslat({ kosu_id: 'biten', app_id: 'gizli', girdi: { x: 987654 } });
  await tur();
  for (let i = 0; i < 2; i++) { o.kopru.bekleyen().at(-1).coz({ y: 987655 + i }); await tur(); }
  assert.equal(o.sonuc('biten').durum, 'tamamlandi');
  assert.deepEqual(readdirSync(dizin), ['biten.json', 'yarim.json']);
  for (const ad of readdirSync(dizin)) {
    assert.doesNotMatch(readFileSync(join(dizin, ad), 'utf8'), /98765/);
    assert.equal(statSync(join(dizin, ad)).mode & 0o777, 0o600);
  }
  assert.equal(yeni({ depo: new DosyaDeposu(dizin) }).sonuc('yarim').hata.kod, 'KURTARILAMAZ_GIZLI_GIRDI');
});

test('diskten kurtarma dosya deposuyla da çalışır; bitince girdi silinir', async () => {
  const dizin = mkdtempSync(join(tmpdir(), 'app-depo-'));
  const ilk = yeni({ depo: new DosyaDeposu(dizin) });
  ilk.merkez.baslat({ kosu_id: 'k', app_id: 'a', girdi: { x: 5 } });
  await tur();
  const o = yeni({ depo: new DosyaDeposu(dizin), kopru: new SahteKopru() });
  await yurut(o.kopru);
  const kayit = new DosyaDeposu(dizin).oku()[0];
  assert.deepEqual([kayit.durum, kayit.ciktilar, kayit.baglam], ['tamamlandi', { y: 7 }, undefined]);
});
