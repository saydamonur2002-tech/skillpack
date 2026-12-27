/** Gerçek Runner köprüsü. SKILLPACK_RUNNER yoksa atlanır ve atlandığı raporda görünür. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KopruHavuzu } from '../src/index.mjs';
import { katalog, KOK, kur } from './ortak.mjs';

const { SKILLPACK_RUNNER: runner, SKILLPACK_PYTHON: python = 'python3' } = process.env;
const secenek = { skip: runner ? false : 'SKILLPACK_RUNNER tanımlı değil' };
const kabul = runner ? JSON.parse(readFileSync(`${runner}/fabrika/otomasyon/kabul.json`, 'utf8')) : {};
const havuz = () => new KopruHavuzu({ python, runner, katalog: KOK });
const bekle = (o, id) => new Promise((coz) => { const z = setInterval(() => { if (o.sonuc(id)) { clearInterval(z); coz(o.sonuc(id)); } }, 5); });
const cocuklar = () => execFileSync('ps', ['-o', 'pid=,args=', '--ppid', String(process.pid)], { encoding: 'utf8' }).split('\n').filter((s) => s.includes('runner_kopru')).map((s) => Number(s.trim().split(' ')[0]));

test('zincir gerçek kafeste çalışır, Runner hatası koduyla döner', secenek, async () => {
  const o = kur({ kopru: havuz(), izinler: ['konum'] });
  o.merkez.baslat({ kosu_id: 'iyi', app_id: 'gorev-16-3', girdi: kabul['16.3'].input });
  o.merkez.baslat({ kosu_id: 'kotu', app_id: 'gorev-16-3', girdi: kabul['16.3'].invalid.input });
  await o.merkez.kapat();
  assert.deepEqual(o.sonuc('iyi').ciktilar, kabul['16.3'].expected);
  assert.deepEqual([o.sonuc('kotu').hata.kod, o.sonuc('kotu').hata.yer], ['INVALID_INPUT', 'steps.position']);
  assert.deepEqual(cocuklar(), []);
});

test('iptal yürüyen işçiyi durdurur, köprü sonraki koşuya sağlam kalır', secenek, async () => {
  const o = kur({ kopru: havuz(), izinler: ['konum'], esZamanli: 1 });
  o.merkez.baslat({ kosu_id: 'isin', app_id: 'gorev-16-3', girdi: kabul['16.3'].input });
  await bekle(o, 'isin'); // köprü hazır; sonraki çağrı doğrudan işçi başlatır
  o.merkez.baslat({ kosu_id: 'iptal', app_id: 'gorev-16-3', girdi: kabul['16.3'].input });
  await new Promise((coz) => setTimeout(coz, 60));
  o.merkez.iptal('iptal');
  o.merkez.baslat({ kosu_id: 'sonra', app_id: 'gorev-16-3', girdi: kabul['16.3'].input });
  await o.merkez.kapat();
  assert.deepEqual([o.sonuc('iptal').durum, o.sonuc('sonra').durum], ['iptal', 'tamamlandi']);
});

test('köprü süreci öldürülürse adım yeni süreçte yeniden denenir', secenek, async () => {
  const o = kur({ kopru: havuz(), izinler: ['konum'] });
  o.merkez.baslat({ kosu_id: 'k', app_id: 'gorev-16-3', girdi: kabul['16.3'].input });
  await new Promise((coz) => setImmediate(coz));
  const [pid] = cocuklar();
  process.kill(pid, 'SIGKILL');
  await bekle(o, 'k');
  await o.merkez.kapat();
  assert.deepEqual(o.sonuc('k').ciktilar, kabul['16.3'].expected);
  assert.ok(o.olaylar.some((x) => x.makine_durumu === 'calisiyor.yenidenDenemeBekle' && x.deneme === 2));
});

test('Python bulunamazsa koşu asılı kalmaz', secenek, async () => {
  const o = kur({ kopru: new KopruHavuzu({ python: '/yok/python', runner, katalog: KOK }), izinler: ['dosya'] });
  const app = katalog.kayitlar.find((k) => k.onay === 'acik_onay' && k.tanim.includes('gorev-1-7')).app_id;
  o.merkez.baslat({ kosu_id: 'k', app_id: app, girdi: kabul['1.7'].input });
  o.merkez.onayla('k', 'test');
  await o.merkez.kapat();
  assert.equal(o.sonuc('k').hata.kod, 'RUNNER_UNAVAILABLE');
});
