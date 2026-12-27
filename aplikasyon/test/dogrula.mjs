/**
 * Her aplikasyonu gerçek Runner kafesinde, kayıtlı örnekleriyle iki kez koşturur ve aplikasyon
 * bazında rapor yazar. İki geçişte eş zamanlılık ve başlatma sırası farklıdır.
 *
 *   gorev  : fabrikanın kabul.json örneği: beklenen çıktı + belirtilen adımda duran geçersiz girdi
 *   sektor : elle hesaplanmış beklenen tablo + mevcut yürütücünün kayıtlı çıktı dosyaları (bayt bayt)
 *   beceri : paketin kilitli test vektörlerinin tamamı
 *
 *   SKILLPACK_RUNNER=<chain> SKILLPACK_PYTHON=<python> node test/dogrula.mjs [--parca 0/4] [--rapor DOSYA]
 *   node test/dogrula.mjs --birlestir a.json b.json ... [--rapor DOSYA]
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { KopruHavuzu } from '../src/index.mjs';
import { kanonik, sha256 } from '../src/kurallar.mjs';
import { katalog, KOK, kur } from './ortak.mjs';

const { values: a, positionals } = parseArgs({ allowPositionals: true, options: {
  parca: { type: 'string', default: '0/1' }, rapor: { type: 'string', default: new URL('../dogrulama-raporu.json', import.meta.url).pathname }, birlestir: { type: 'boolean' },
} });
const oku = (yol) => JSON.parse(readFileSync(yol, 'utf8'));
const sayim = (l, al) => Object.fromEntries([...l.reduce((m, x) => m.set(al(x), (m.get(al(x)) ?? 0) + 1), new Map())].sort());

function yaz(satirlar) {
  const sira = new Map(katalog.kayitlar.map((k, i) => [k.app_id, i]));
  satirlar.sort((x, y) => sira.get(x.app_id) - sira.get(y.app_id));
  const rapor = { bicim: 'skillpack-app-dogrulama/0.1', ortam: `node ${process.versions.node}, linux, gerçek Runner kafesi`, aplikasyon_sayisi: satirlar.length,
    sonuclar: sayim(satirlar, (s) => s.sonuc), turler: sayim(satirlar, (s) => `${s.tur}:${s.sonuc}`), beceri_cagrisi: satirlar.reduce((t, s) => t + s.beceri_cagrisi, 0), aplikasyonlar: satirlar };
  writeFileSync(a.rapor, `${JSON.stringify(rapor, null, 1)}\n`);
  console.log(JSON.stringify({ sonuclar: rapor.sonuclar, turler: rapor.turler, beceri_cagrisi: rapor.beceri_cagrisi }));
  for (const s of satirlar.filter((x) => x.sonuc !== 'gecti')) console.log(s.app_id, JSON.stringify(s.sorunlar));
  process.exit(satirlar.length && satirlar.every((s) => s.sonuc === 'gecti') ? 0 : 1);
}
if (a.birlestir) yaz(positionals.flatMap((p) => oku(p).aplikasyonlar));

const { SKILLPACK_RUNNER: runner, SKILLPACK_PYTHON: python = 'python3' } = process.env;
if (!runner) { console.error('SKILLPACK_RUNNER tanımlı değil'); process.exit(64); }
const kabul = oku(join(runner, 'fabrika/otomasyon/kabul.json'));

/** Sektör girdileri: kayıtlı koşunun girdi özetine uyan fikstür metni. */
const fikstur = new Map();
for (const ad of readdirSync(join(runner, 'fixture')).filter((x) => !x.endsWith('beklenen.json'))) {
  const metin = readFileSync(join(runner, 'fixture', ad), 'utf8');
  for (const m of [metin, metin.replace(/\n+$/, '')]) fikstur.set(sha256(JSON.stringify(m)), m);
}

/** Aplikasyonun örnekleri: [{ad, girdi, denetle(sonuc) → sorun metni | null}] */
const ORNEK = {
  gorev(t) {
    const { input, expected, invalid } = kabul[t.arayuz.kayit];
    return [
      { ad: 'gecerli', girdi: input, denetle: (s) => (kanonik(s.ciktilar) === kanonik(expected) ? null : `çıktı farklı (${s.durum} ${s.hata?.kod} ${s.hata?.yer})`) },
      { ad: 'gecersiz', girdi: invalid.input, denetle: (s) => {
        const yer = s.hata?.yer ?? '';
        const dogru = invalid.stopped_at === 'inputs' ? yer.startsWith('inputs') : yer === `steps.${invalid.stopped_at}`;
        return s.durum === 'basarisiz' && dogru && s.ciktilar === null ? null : `beklenen durma ${invalid.stopped_at}, gözlenen ${s.durum} ${yer}`;
      } },
    ];
  },
  sektor(t, plan) {
    const kosu = join(runner, 'runs', t.plan.ad);
    const kayit = oku(join(kosu, 'run-log.json'));
    const girdi = Object.fromEntries(Object.keys(plan.inputs).map((ad) => [ad, fikstur.get(kayit.inputs[ad].sha256)]));
    const beklenen = oku(join(runner, 'fixture', `${t.arayuz.kayit}-beklenen.json`));
    return [{ ad: 'elle-hesap', girdi, denetle: (s) => {
      if (s.durum !== 'tamamlandi') return `${s.durum} ${s.hata?.kod} ${s.hata?.yer}`;
      let tablo = false;
      for (const [ad, c] of Object.entries(plan.outputs)) {
        const deger = s.ciktilar[ad];
        const bayt = c.encoding === 'base64' ? Buffer.from(deger, 'base64') : null;
        const dosya = join(kosu, c.file_name ?? `${ad}.json`);
        if (!existsSync(dosya)) return `kayıtlı çıktı yok: ${ad}`;
        const eski = readFileSync(dosya);
        if (bayt ? !bayt.equals(eski) : kanonik(deger) !== kanonik(JSON.parse(eski))) return `kayıtlı çıktıdan farklı: ${ad}`;
        tablo ||= !bayt && kanonik([deger.columns, deger.rows]) === kanonik([beklenen.columns, beklenen.rows]);
      }
      return tablo ? null : 'elle hesaplanan tabloyla eşleşen çıktı yok';
    } }];
  },
  beceri(t) {
    const [b] = t.beceriler;
    const vektorler = JSON.parse(execFileSync('unzip', ['-p', join(KOK, b.arsiv), `${b.ad}/tests/vectors.json`], { maxBuffer: 1 << 28 }));
    return vektorler.map((v) => ({ ad: v.id, girdi: v.input, denetle: (s) => {
      if (v.expected_exit === 0) {
        const beklenen = v.expected.result;
        const nesne = beklenen !== null && typeof beklenen === 'object' && !Array.isArray(beklenen);
        return kanonik(s.ciktilar) === kanonik(nesne ? beklenen : { result: beklenen }) ? null : `çıktı farklı (${s.durum} ${s.hata?.kod})`;
      }
      return s.durum === 'basarisiz' && s.ciktilar === null ? null : `hata beklenirken ${s.durum}`;
    } }));
  },
};

const [no, toplam] = a.parca.split('/').map(Number);
const secilen = katalog.kayitlar.filter((_, i) => i % toplam === no);
const apps = secilen.map((k) => {
  const ko = katalog.koordinator(k.app_id);
  return { k, t: ko.tanim, ornekler: ORNEK[k.tur](ko.tanim, ko.plan), sorunlar: [], cagri: 0 };
});
const kosular = apps.flatMap((x, i) => x.ornekler.map((o, j) => ({ x, o, id: `k${i}-${j}`, iz: [] })));

for (const [gecis, esZamanli] of [[0, 2], [1, 1]]) {
  const izinler = [...new Set(apps.flatMap((x) => x.t.yetki.gerekli))];
  const m = kur({ kopru: new KopruHavuzu({ python, runner, katalog: KOK }), izinler, esZamanli });
  const sirali = gecis ? kosular.toReversed() : kosular;
  // Pencere: bütün koşular bellekte birikmesin.
  for (let i = 0; i < sirali.length; i += 40) {
    const dilim = sirali.slice(i, i + 40);
    for (const s of dilim) {
      m.merkez.baslat({ kosu_id: s.id, app_id: s.x.k.app_id, girdi: s.o.girdi });
      if (m.merkez.durum(s.id)?.durum === 'onay_gerekiyor') m.merkez.onayla(s.id, 'dogrulama');
    }
    while (dilim.some((s) => m.merkez.sonuc(s.id) === null)) await new Promise((coz) => { setTimeout(coz, 5); });
    for (const s of dilim) {
      const olaylar = m.olaylar.filter((o) => o.kosu_id === s.id);
      const sonuc = olaylar.at(-1);
      assert.equal(sonuc.tur, 'app.sonuc');
      s.iz.push(sha256(kanonik(olaylar)));
      s.x.cagri += olaylar.filter((o) => o.makine_durumu === 'calisiyor.adimYurut').length;
      const sorun = s.o.denetle(sonuc);
      if (sorun) s.x.sorunlar.push(`${s.o.ad}/${gecis + 1}: ${sorun}`);
      if (s.x.t.yetki.onay === 'acik_onay' && !olaylar.some((o) => o.durum === 'onay_gerekiyor') && sonuc.hata?.yer?.startsWith('inputs') !== true) s.x.sorunlar.push(`${s.o.ad}: onay istenmedi`);
    }
    m.olaylar.length = 0;
  }
  await m.merkez.kapat();
}
for (const s of kosular) if (s.iz[0] !== s.iz[1]) s.x.sorunlar.push(`${s.o.ad}: iki geçişin olay dizisi farklı`);

yaz(apps.map((x) => ({ app_id: x.k.app_id, tur: x.k.tur, tanim_sha256: x.k.tanim_sha256, sonuc: x.sorunlar.length ? 'kaldi' : 'gecti',
  ornek: x.ornekler.length, beceri_cagrisi: x.cagri, olay_izi: sha256(x.ornekler.map((_, j) => kosular.find((s) => s.x === x && s.o === x.ornekler[j]).iz[0]).join('')), sorunlar: x.sorunlar })));
