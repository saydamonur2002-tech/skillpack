#!/usr/bin/env node
/**
 * Uçtan uca test: derlenmiş Tauri ikilisini WebKitWebDriver ile sürer; merkez, Runner ve beceriler gerçektir.
 *   SKILLPACK_RUNNER=<skillpack-factory>/chain SKILLPACK_PYTHON=<python> IKILI=<ikili> node test/uctan/uctan.mjs [senaryo ...]
 *   PAKETLI=1 node test/uctan/uctan.mjs [senaryo ...]   kurulu .deb: ayar dosyası verilmez, Runner servisten gelir
 * Senaryolar birbirinden bağımsızdır ve aynı anda koşar (her biri ayrı Xvfb, HOME ve veri dizini).
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baslat } from './surucu.mjs';

const BURASI = dirname(fileURLToPath(import.meta.url));
const MASA = resolve(BURASI, '../..');
const DEPO = resolve(MASA, '..');
const { PAKETLI, SKILLPACK_RUNNER: RUNNER, SKILLPACK_PYTHON: PYTHON = '/usr/bin/python3', IKILI = PAKETLI ? '/usr/bin/skillpack-masaustu' : join(MASA, 'src-tauri/target/release/skillpack-masaustu'), RESIM } = process.env;
const PARCA = 4;
// `image-ocr` becerisinin hazır ikilisi glibc 2.38 ister; daha eski sistemde (Ubuntu 22.04) başarısız olması beklenir.
const GLIBC = Number(/2\.(\d+)/.exec(spawnSync('getconf', ['GNU_LIBC_VERSION'], { encoding: 'utf8' }).stdout)?.[1] ?? 0);
const DESTEKSIZ = new Set(GLIBC < 38 ? ['gorev-1-15'] : []);
const ADLAR = ['cekirdek', 'gorsel', 'tarayici', 'klavye', 'cihaz', ...Array.from({ length: PARCA }, (_, i) => `toplu-${i}`)];

const [, , ...istenen] = process.argv;
if (istenen[0] !== '--tek') {
  if (!RUNNER && !PAKETLI) { console.error('SKILLPACK_RUNNER gerekli'); process.exit(2); }
  const calistir = (ad, i) => new Promise((coz) => {
    const p = spawn('xvfb-run', ['-a', '-s', '-screen 0 1600x1000x24', 'dbus-run-session', process.execPath, fileURLToPath(import.meta.url), '--tek', ad, String(Number(process.env.PORT ?? 4600) + i)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let c = ''; let h = '';
    p.stdout.on('data', (x) => { c += x; }); p.stderr.on('data', (x) => { h += x; });
    p.on('close', (kod) => { const l = c.split('\n').filter((s) => /^(OK|HATA|BİLGİ)/.test(s)); console.log(`\n== ${ad} (${kod === 0 ? 'geçti' : 'KALDI'})\n${l.join('\n')}`); if (kod && !l.some((s) => s.startsWith('HATA'))) console.log(h.slice(-1500)); coz(kod === 0 ? 0 : 1); });
  });
  const liste = istenen.length ? istenen : ADLAR;
  const kalan = liste.map((ad, i) => [ad, i]);
  let hata = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (kalan.length) { const h = await calistir(...kalan.shift()); hata += h; } }));
  console.log(`\n${liste.length - hata}/${liste.length} senaryo geçti`);
  process.exit(hata ? 1 : 0);
}

const [, senaryo, port] = istenen;
const ev = mkdtempSync(join(tmpdir(), 'skillpack-e2e-'));
const ayar = join(ev, 'c/org.skillpack.masaustu');
mkdirSync(ayar, { recursive: true });
writeFileSync(join(ayar, 'baglanti.json'), JSON.stringify({ ...(PAKETLI ? {} : { depo: DEPO, runner: RUNNER, python: PYTHON, node: process.execPath }), ...(senaryo === 'cihaz' ? { ev: { adres: `http://127.0.0.1:${Number(port) + 500}`, belirtec_dosyasi: join(ev, 'belirtec') } } : {}) }));
writeFileSync(join(ev, 'belirtec'), 'deneme-belirteci\n', { mode: 0o600 });
const ortam = { HOME: ev, XDG_CONFIG_HOME: join(ev, 'c'), XDG_DATA_HOME: join(ev, 'd'), XDG_CACHE_HOME: join(ev, 'o') };
let d;
const ac = async () => { d = await baslat({ ikili: IKILI, port: Number(port), env: ortam }); await d.kadar('masaüstü', () => d.js('return !!document.querySelector(".masaustu")')); };
let kaldi = 0;
const dogru = (ad, v, ek = '') => { if (!v) kaldi += 1; console.log(`${v ? 'OK  ' : 'HATA'} ${ad}${!v && ek !== '' ? ` → ${typeof ek === 'string' ? ek : JSON.stringify(ek)}` : ''}`); };
const resim = (ad) => (RESIM ? d.resim(join(RESIM, `${ad}.png`)) : null);
const hal = () => d.js('return document.querySelector(".baslik [data-hal]").dataset.hal');
const APP = 'const A=(id)=>document.querySelector(`.calisma .app[data-app="${id}"]`);';

async function izinler(hepsi = true) {
  await d.kadar('merkez', async () => (await hal()) === 'acik');
  if (!hepsi) return;
  await d.tikla('.baslik [data-hal]');
  await d.kadar('izin paneli', () => d.js('return document.querySelectorAll("[data-panel=baglanti] .ant-checkbox-input").length===13'));
  await d.js('document.querySelectorAll("[data-panel=baglanti] .ant-checkbox-input").forEach(x=>x.click())');
  await d.metinliTikla('[data-panel=baglanti] button', 'İzinleri uygula');
  await d.kadar('yeniden başlama', () => d.js('const p=document.querySelector("[data-panel=baglanti]");return p.dataset.hal==="acik"&&[...p.querySelectorAll("button")].some(b=>b.textContent==="Yeniden başlat")'));
}
async function appAc(id, sorgu = id) {
  await d.tus('Ctrl', 'k');
  await d.yaz('.pencere input', sorgu);
  await d.kadar(`listede ${id}`, () => d.js('const e=document.querySelector(`[data-app-id="${arguments[0]}"]`);if(!e)return false;e.click();return true', id));
  await d.kadar(`${id} ekranı`, () => d.js(`${APP}return !!A(arguments[0])&&!!A(arguments[0]).offsetParent&&!A(arguments[0]).querySelector('.app-ic .ant-spin')`, id));
}
const dugme = (id, metin) => d.kadar(`${id} "${metin}"`, () => d.js(`${APP}const b=[...A(arguments[0]).querySelectorAll('.app-baslik button')].find(x=>x.textContent.trim()===arguments[1]&&!x.disabled);if(!b)return false;b.click();return true`, id, metin));
const kosuNo = (id) => d.js(`${APP}return A(arguments[0])?.dataset.kosu??''`, id);
const calistir = async (id) => { const o = await kosuNo(id); await dugme(id, 'Çalıştır'); await d.kadar(`${id} yeni koşu`, async () => (await kosuNo(id)) !== o); };
const durum = (id) => d.js(`${APP}return A(arguments[0])?.dataset.durum`, id);
const bitsin = (id, ...beklenen) => d.kadar(`${id} bitişi`, async () => { const s = await durum(id); return (beklenen.length ? beklenen : ['tamamlandi', 'basarisiz', 'iptal']).includes(s) && s; }, 30000);
async function onayVer(ad) {
  await d.metinliTikla('.app-baslik button', 'İncele ve onayla');
  await d.yaz('.pencere input', ad);
  await d.metinliTikla('.pencere button', 'Onayla ve çalıştır');
}
async function ornekle(id) { await dugme(id, 'Örnek girdi'); await d.bekle(120); await calistir(id); }

const SENARYO = {
  async cekirdek() {
    await izinler(false);
    dogru('merkez açılışta kendiliğinden bağlandı', (await hal()) === 'acik');
    await d.yaz('[data-widget=hesap] input', '12.5*(3+4)');
    await d.tikla('[aria-label=Hesapla]');
    const s = await d.kadar('hesap', () => d.js('return document.querySelector("[data-sonuc]")?.textContent'));
    dogru('hesap makinesi sonucu beceriden geliyor', s === '87.500000', s);
    await d.js('document.querySelector("[data-widget=hesap] input").select()'); await d.yaz('[data-widget=hesap] input', '1/0'); await d.tikla('[aria-label=Hesapla]');
    dogru('sıfıra bölme hata olarak gösteriliyor', await d.kadar('hesap hatası', () => d.js('return !!document.querySelector("[data-widget=hesap] .not.hata")')));

    // İzin verilmeyen aplikasyon başlatılamaz.
    const izinli = JSON.parse(readFileSync(join(MASA, 'public/katalog/dizin.json'))).aplikasyonlar.find((a) => a.tur === 'gorev' && a.izinler.length && a.onay === 'yok').app_id;
    await appAc(izinli);
    dogru('izinsiz aplikasyonda Çalıştır kapalı ve neden yazıyor', await d.js(`${APP}const a=A(arguments[0]);return [...a.querySelectorAll('.app-baslik button')].find(b=>b.textContent.trim()==='Çalıştır').disabled&&/İzin gerekli/.test(a.innerText)`, izinli));
    await izinler();
    dogru('seçilen izinlerle merkez yeniden başladı', (await hal()) === 'acik');

    // Kullanıcının elle yazdığı girdi (örnek değil).
    await appAc('gorev-4-1');
    await dugme('gorev-4-1', 'Çalıştır');
    dogru('eksik zorunlu alanlar alan yanında gösteriliyor', await d.kadar('doğrulama', () => d.js(`${APP}return A('gorev-4-1').querySelectorAll('.alan .hata').length>0`)));
    dogru('geçersiz girdi merkeze gönderilmedi', (await durum('gorev-4-1')) === 'yok');
    await ornekle('gorev-4-1');
    dogru('örnek girdi gerçek sonuç veriyor', (await bitsin('gorev-4-1')) === 'tamamlandi');
    dogru('örnek girdiyle üretilen sonuç açıkça işaretli', await d.js(`${APP}return /örnek girdiyle üretildi/.test(A('gorev-4-1').innerText)`));
    await d.yaz('.app[data-app=gorev-4-1] [data-alan=text] .ProseMirror', ' world');
    await calistir('gorev-4-1'); await bitsin('gorev-4-1');
    dogru('değiştirilen girdinin sonucu örnek sayılmıyor', await d.js(`${APP}const t=A('gorev-4-1').innerText;return !/örnek girdiyle üretildi/.test(t)&&/dünya$/m.test(t)`));
    await resim('ceviri');

    // Ekran değiştirince girdi korunur.
    const once = await d.js('return document.querySelector(".app[data-app=gorev-4-1] [data-alan=text] .ProseMirror").textContent');
    await d.tus('Ctrl', 'Alt', 'Sag'); await d.kadar('2. ekran', () => d.js('return !document.querySelector(".calisma .app")'));
    await d.tus('Ctrl', 'Alt', 'Sol');
    dogru('ekranlar arasında geçişte girdi korunuyor', (await d.kadar('geri dönüş', () => d.js('return document.querySelector(".app[data-app=gorev-4-1] [data-alan=text] .ProseMirror")?.textContent'))) === once);

    // Onay: reddet, sonra onayla.
    const onayli = JSON.parse(readFileSync(join(MASA, 'public/ornek-girdiler.json')));
    const onayId = JSON.parse(readFileSync(join(MASA, 'public/katalog/dizin.json'))).aplikasyonlar.find((a) => a.tur === 'gorev' && a.onay === 'acik_onay' && onayli[a.app_id]).app_id;
    await appAc(onayId); await ornekle(onayId); await bitsin(onayId, 'onay_gerekiyor');
    dogru('onay isteyen iş onaysız ilerlemiyor', (await d.bekle(700), await durum(onayId)) === 'onay_gerekiyor');
    await d.metinliTikla('.app-baslik button', 'İncele ve onayla'); await d.kadar('onay penceresi', () => d.js('return !!document.querySelector(".pencere")')); await resim('onay');
    dogru('ad yazılmadan onay verilemiyor', await d.js('return [...document.querySelectorAll(".pencere button")].find(b=>b.textContent.startsWith("Onayla")).disabled'));
    await d.metinliTikla('.pencere button', 'Reddet');
    const red = await bitsin(onayId);
    dogru('reddedilen iş çalışmadı', red !== 'tamamlandi', red);
    await calistir(onayId); await bitsin(onayId, 'onay_gerekiyor'); await onayVer('Deneme');
    dogru('onaylanan iş tamamlandı', (await bitsin(onayId)) === 'tamamlandi');
    await calistir(onayId); await bitsin(onayId, 'onay_gerekiyor'); await dugme(onayId, 'İptal et');
    dogru('iptal isteği uygulandı', (await bitsin(onayId)) === 'iptal');

    // Sektör aplikasyonu: kullanıcı CSV yapıştırır.
    await appAc('sektor-001-03');
    const csv = readFileSync(join(BURASI, 'durus.csv'), 'utf8');
    const alan = '.app[data-app=sektor-001-03] textarea';
    const satir = csv.split('\n').slice(0, 6).join(' ');
    await d.yaz(alan, satir);
    dogru('hızlı yazımda karakter kaybolmuyor', await d.kadar('yazım', async () => (await d.js('return document.querySelector(arguments[0]).value', alan)) === satir, 6000).catch(() => false));
    // WebKitWebDriver çok satırlı metinde Enter'ı düşürür; çok satır, yapıştırmayla aynı düzenleme komutuyla girilir.
    await d.js('const t=document.querySelector(arguments[0]);t.focus();t.select();document.execCommand("insertText",false,arguments[1])', alan, csv);
    dogru('yapıştırılan CSV aynen duruyor', await d.kadar('yapıştırma', async () => (await d.js('return document.querySelector(arguments[0]).value', alan)) === csv, 6000).catch(() => false));
    await calistir('sektor-001-03');
    dogru('sektör aplikasyonu yapıştırılan CSV ile çalıştı', (await bitsin('sektor-001-03')) === 'tamamlandi', await d.js(`${APP}return A('sektor-001-03').innerText.slice(0,600)`));
    await resim('sektor');

    await d.tus('Ctrl', 'j');
    const g = await d.kadar('görev yöneticisi', () => d.js('const l=[...document.querySelectorAll("[data-panel=gorevler] .is")].map(x=>x.dataset.durum);return l.length?l:null'));
    dogru('görev yöneticisi bütün koşuları listeliyor', g.length >= 8 && g.includes('iptal') && g.includes('basarisiz'), g);
    await resim('gorevler');

    // Yeniden açılış: yerleşim gelir, girdi diske yazılmamış olur.
    // Kullanıcının yolu: pencerenin kendi kapatma düğmesi.
    d.js('document.querySelector(".baslik button.kapat").click()').catch(() => {});
    dogru('aplikasyon kapanınca merkez süreci kalmıyor', await d.kadar('merkez çıkışı', () => !spawnSync('pgrep', ['-f', `skillpack-app.mjs.*${ev}`]).stdout.toString().trim(), 10000).catch(() => false));
    await d.kapat().catch(() => {});
    await ac();
    await d.kadar('sekmeler', () => d.js('return document.querySelectorAll(".flexlayout__tab_button").length>=4'));
    dogru('yerleşim yeniden açılışta korunuyor', true);
    dogru('girdi yerel depoya yazılmıyor', !(await d.js('return JSON.stringify(localStorage)')).includes('good morning'));
  },

  async gorsel() {
    await izinler();
    const calis = async (id) => { await appAc(id); await ornekle(id); let s = await bitsin(id, 'tamamlandi', 'basarisiz', 'onay_gerekiyor'); if (s === 'onay_gerekiyor') { await onayVer('Deneme'); s = await bitsin(id); } if (s !== 'tamamlandi') throw new Error(`${id} ${s}`); };
    const var_ = (id, css, sure) => d.kadar(`${id} ${css}`, () => d.js(`${APP}return !!A(arguments[0]).querySelector(arguments[1])`, id, css), sure).catch(() => false);
    const gec = (id, ad) => d.kadar(`${id} ${ad} görünümü`, () => d.js(`${APP}const e=[...A(arguments[0]).querySelectorAll('.ant-segmented-item')].find(x=>x.textContent===arguments[1]);if(!e)return false;e.querySelector('input').click();return true`, id, ad));
    await calis('gorev-16-5'); await gec('gorev-16-5', 'Grafik');
    dogru('Vega-Lite grafiği CSP altında çiziliyor', await var_('gorev-16-5', '[data-gorunum=grafik] svg .mark-rect path')); await resim('grafik');
    await gec('gorev-16-5', 'Harita');
    dogru('MapLibre haritası koordinatları çiziyor', await var_('gorev-16-5', '.harita-kutusu[data-hazir]', 15000), await d.js(`${APP}return A('gorev-16-5').innerText`)); await d.bekle(800); await resim('harita');
    await calis('gorev-10-1');
    dogru('zaman çizelgesi çiziliyor', await var_('gorev-10-1', '[data-gorunum=zaman_cizgisi] svg .mark-rect path')); await resim('zaman');
    await calis('gorev-8-1');
    dogru('Monaco editörü açılıyor', await var_('gorev-8-1', '.monaco-editor .view-line')); await resim('kod');
    const plan = Object.fromEntries(['svg', 'kareler', 'goruntu', 'ses', 'dalga', 'belge', 'dosya', 'kutular', 'svg_yolu', 'resim'].map((g) => [g, JSON.parse(readFileSync(join(MASA, 'raporlar/esleme-raporu.json'))).ornek_gorunum?.[g]]));
    const secici = { svg: '.cizim img', svg_yolu: '.cizim img', kareler: '.cizim canvas', goruntu: '.cizim canvas', resim: '.cizim img', ses: 'audio', dalga: 'svg .mark-line path', belge: '.belge-editoru.salt .ProseMirror', dosya: 'button', kutular: '.cizim svg rect' };
    for (const [g, id] of Object.entries(plan)) {
      if (!id) { dogru(`${g} için örnek aplikasyon`, false); continue; }
      if (DESTEKSIZ.has(id)) { console.log(`BİLGİ ${g} görünümü denenmedi: ${id} bu sistemde desteklenmiyor`); continue; }
      await calis(id);
      const ok = await var_(id, `[data-gorunum=${g}] ${secici[g]}`);
      const yuklendi = !/img/.test(secici[g]) || await d.kadar('resim', () => d.js(`${APP}const i=A(arguments[0]).querySelector('.cizim img');return i.complete&&i.naturalWidth>0`, id), 5000).catch(() => false);
      dogru(`${g} görünümü (${id})`, ok && yuklendi); await resim(`g-${g}`);
    }
    dogru('hiçbir bölüm çizim hatası vermedi', !(await d.js('return /Bu bölüm gösterilemedi/.test(document.body.innerText)')));
  },

  async tarayici() {
    await izinler(false);
    const istek = [];
    const sunucu = createServer((q, y) => { istek.push(q.url); y.setHeader('content-type', 'text/html'); y.end(q.url === '/' ? `<body style="margin:0;background:#ff00ff"><script>
      const g=(m)=>fetch('/rapor?'+encodeURIComponent(m));
      const t=window.__TAURI_INTERNALS__; if(!t) g('kapi-yok'); else t.invoke('merkez_komut',{komut:{}}).then(()=>g('ACIK'),e=>g('ret:'+JSON.stringify(e)));
      t?.invoke('harici_baslat',{kimlik:'inkscape',dosyaSec:false}).then(()=>g('ACIK'),()=>g('ret:harici'));
      window.open('/acilir');</script></body>` : 'ok'); }).listen(0, '127.0.0.1');
    await new Promise((c) => sunucu.once('listening', c));
    const adres = `http://127.0.0.1:${sunucu.address().port}/`;
    await d.tus('Ctrl', 't');
    await d.yaz('[data-panel=tarayici] input', `file:///etc/passwd`); await d.tus('Enter');
    dogru('file: adresi açılmıyor', await d.kadar('adres hatası', () => d.js('return !!document.querySelector("[data-panel=tarayici] .not.hata")')));
    await d.js('document.querySelector("[data-panel=tarayici] input").select()'); await d.yaz('[data-panel=tarayici] input', adres); await d.tus('Enter');
    await d.kadar('sayfa isteği', () => istek.includes('/'));
    await d.kadar('yetki raporu', () => istek.filter((x) => x.startsWith('/rapor')).length >= 1);
    await d.bekle(800);
    const rapor = istek.filter((x) => x.startsWith('/rapor')).map(decodeURIComponent);
    dogru('açılan sayfa yerel komut çağıramıyor', rapor.every((r) => !r.includes('ACIK')), rapor);
    dogru('açılır pencere engellendi', !istek.includes('/acilir'));
    const renk = (x, y) => { const p = spawnSync('import', ['-window', 'root', '-crop', `1x1+${Math.round(x)}+${Math.round(y)}`, '-depth', '8', 'txt:-'], { encoding: 'utf8' }).stdout; return /#([0-9A-F]{6})/i.exec(p)?.[1].toUpperCase(); };
    const yer = async () => { const k = await d.js('const r=document.querySelector(".tarayici .yuzey").getBoundingClientRect();return [r.x,r.y,r.width,r.height]'); const p = /Absolute upper-left X:\s+(-?\d+)[\s\S]*?Y:\s+(-?\d+)/.exec(spawnSync('xwininfo', ['-name', 'Skillpack Masaüstü'], { encoding: 'utf8' }).stdout) ?? [0, 0, 0]; return { k, ox: Number(p[1]), oy: Number(p[2]) }; };
    const ornekle5 = async () => { const { k: [x, y, w, h], ox, oy } = await yer(); return { ic: [renk(ox + x + 5, oy + y + 5), renk(ox + x + w - 5, oy + y + h - 5), renk(ox + x + w / 2, oy + y + h / 2)], dis: [renk(ox + x + 40, oy + y - 20), renk(ox + x + w + 60, oy + y + 200)] }; };
    const r1 = await ornekle5();
    dogru('sayfa tam olarak kendi alanında çiziliyor', r1.ic.every((c) => c === 'FF00FF') && r1.dis.every((c) => c !== 'FF00FF'), r1);
    if (RESIM) spawnSync('import', ['-window', 'root', join(RESIM, 'tarayici.png')]);
    await d.tikla('[aria-label="Widget alanı"]'); await d.bekle(500);
    const r2 = await ornekle5();
    dogru('alan genişleyince sayfa da genişliyor', r2.ic.every((c) => c === 'FF00FF'), r2);
    await d.tus('Ctrl', 'k'); await d.kadar('pencere', () => d.js('return !!document.querySelector(".pencere")')); await d.bekle(400);
    const r3 = await ornekle5();
    dogru('pencere açıkken sayfa onu örtmüyor', r3.ic.every((c) => c !== 'FF00FF'), r3);
    await d.tus('Esc'); await d.bekle(500);
    dogru('pencere kapanınca sayfa geri geliyor', (await ornekle5()).ic.every((c) => c === 'FF00FF'));
    await d.tikla('[data-yuva="1"]'); await d.bekle(500);
    const { ox, oy } = await d.js('return 1') && { ox: 0, oy: 0 };
    dogru('başka sekmeye geçince sayfa gizleniyor', renk(ox + 600, oy + 500) !== 'FF00FF');
    sunucu.close();

    await d.tikla('.menu-cubugu button:nth-of-type(3)'); await d.metinliTikla('.menu [role=menuitem]', 'Harici aplikasyonlar');
    await d.kadar('harici liste', () => d.js('return document.querySelectorAll("[data-harici]").length===7'));
    await d.bekle(500);
    const kurulu = await d.js('return [...document.querySelectorAll("[data-kurulu=true]")].map(x=>x.dataset.harici)');
    console.log(`BİLGİ kurulu harici aplikasyon: ${kurulu.join(', ') || 'yok'}`);
    dogru('kurulu olmayanların düğmesi kapalı', await d.js('return [...document.querySelectorAll("[data-kurulu=false] button")].every(b=>b.disabled)'));
    await resim('harici');
    if (kurulu.includes('inkscape')) {
      await d.js('[...document.querySelectorAll("[data-harici=inkscape] button")].at(-1).click()');
      const not = await d.kadar('başlatma', () => d.js('return document.querySelector("[data-panel=harici] [role=status]")?.textContent'));
      const no = Number(/süreç (\d+)/.exec(not)?.[1]);
      const komut = spawnSync('ps', ['-o', 'args=', '-p', String(no)], { encoding: 'utf8' }).stdout.trim();
      dogru('Inkscape gerçekten başladı', /inkscape/.test(komut), not);
      if (no) process.kill(no);
    }
  },

  async cihaz() {
    await izinler();
    // Ses: beceri kabul kaydındaki PCM, WAV dosyası olarak panelden geçer (çözme ve yeniden örnekleme dahil).
    const ornek = JSON.parse(readFileSync(join(MASA, 'public/ornek-girdiler.json')))['gorev-14-9'];
    const pcm = Buffer.from(ornek.pcm_base64, 'base64');
    const bas = Buffer.alloc(44);
    bas.write('RIFF', 0); bas.writeUInt32LE(36 + pcm.length, 4); bas.write('WAVEfmt ', 8); bas.writeUInt32LE(16, 16); bas.writeUInt16LE(1, 20); bas.writeUInt16LE(1, 22); bas.writeUInt32LE(16000, 24); bas.writeUInt32LE(32000, 28); bas.writeUInt16LE(2, 32); bas.writeUInt16LE(16, 34); bas.write('data', 36); bas.writeUInt32LE(pcm.length, 40);
    writeFileSync(join(ev, 'komut.wav'), Buffer.concat([bas, pcm]));
    await d.tikla('[aria-label="Sesli komut"]'); await d.kadar('ses paneli', () => d.js('return !!document.querySelector("[data-panel=ses]")'));
    await d.yaz('#ses-dosyasi', join(ev, 'komut.wav'));
    const oku = () => d.js('return document.querySelector("[data-panel=ses]").innerText');
    await d.kadar('ses sonucu ya da onay', async () => /Duyulan|Onay gerekiyor|Başarısız|okunamadı/.test(await oku()), 30000);
    if (/Onay gerekiyor/.test(await oku())) { await d.metinliTikla('[data-panel=ses] button', 'İncele ve onayla'); await d.yaz('.pencere input', 'Deneme'); await d.metinliTikla('.pencere button', 'Onayla ve çalıştır'); }
    const ses = await d.kadar('duyulan', async () => /Duyulan: *(.*)/.exec((await oku()).replace(/\n/g, ' '))?.[1] || (/Başarısız|okunamadı/.test(await oku()) && `! ${await oku()}`), 30000);
    console.log(`BİLGİ tanınan: ${ses.slice(0, 90)}`);
    dogru('WAV dosyası beceriden geçip metne dönüşüyor', !ses.startsWith('!') && !ses.startsWith('(sözcük yok)'), ses);
    await resim('ses');

    // Home Assistant: gerçek cihaz yok, protokol yerel taklit sunucuya karşı sınanır.
    let yetki; let yontemler = new Set();
    const ha = createServer((q, y) => { yetki = q.headers.authorization; yontemler.add(q.method); y.setHeader('content-type', 'application/json'); y.end(JSON.stringify([{ entity_id: 'sensor.salon', state: '21.5', attributes: { friendly_name: 'Salon sıcaklığı', unit_of_measurement: '°C' } }])); }).listen(Number(port) + 500, '127.0.0.1');
    await d.js('document.querySelectorAll(".menu-cubugu button")[2].focus()'); await d.tus('Enter'); await d.metinliTikla('.menu [role=menuitem]', 'Home Assistant');
    dogru('Home Assistant varlığı tabloda görünüyor (taklit sunucu)', await d.kadar('varlık', () => d.js('return /Salon sıcaklığı/.test(document.querySelector(".calisma").innerText)')).catch(() => false));
    dogru('belirteç yalnız istekte kullanılıyor, arayüze sızmıyor', yetki === 'Bearer deneme-belirteci' && !(await d.js('return document.documentElement.outerHTML+JSON.stringify(localStorage)')).includes('deneme-belirteci'));
    dogru('bağlantı yalnız okuyor', [...yontemler].join() === 'GET');
    ha.close();
  },

  async klavye() {
    await izinler(false);
    await d.tus('Ctrl', 'k');
    await d.kadar('arama odağı', () => d.js('return document.activeElement?.closest(".pencere")&&document.activeElement.tagName==="INPUT"'));
    dogru('Ctrl+K aramayı odakla açıyor', true);
    await d.yaz('.pencere input', 'ceviri'); await d.bekle(300); await resim('katalog'); await d.tus('Enter');
    dogru('Türkçe harfsiz arama ve Enter aplikasyonu açıyor', await d.kadar('çeviri', () => d.js('return !!document.querySelector(".calisma .app[data-app=gorev-4-1]")')));
    await d.tus('Ctrl', 'k'); await d.kadar('pencere', () => d.js('return !!document.querySelector(".pencere")')); await d.tus('Esc');
    dogru('Esc pencereyi kapatıyor', await d.kadar('kapanış', () => d.js('return !document.querySelector(".pencere")')));
    await d.tus('Alt', '1');
    dogru('Alt+1 birinci yuvayı açıyor', await d.kadar('yuva 1', () => d.js('return !!document.querySelector(".calisma .app[data-app=gorev-1-1]")')));
    await d.js('document.querySelector("[data-yuva=\\"9\\"]").focus()'); await d.tus('Enter');
    dogru('boş yuva aplikasyon seçtiriyor', await d.kadar('yuva seçimi', () => d.js('return /9. yuvaya/.test(document.querySelector(".pencere")?.innerText)')));
    await d.yaz('.pencere input', 'gorev-5-2 '); await d.kadar('sonuç', () => d.js('return !!document.querySelector("[data-app-id=gorev-5-2]")')); await d.js('document.querySelector("[data-app-id=gorev-5-2]").click()');
    dogru('seçilen aplikasyon yuvaya yerleşiyor', await d.kadar('yuva 9', () => d.js('return !document.querySelector("[data-yuva=\\"9\\"]").classList.contains("bos")')));
    await d.js('document.querySelector(".menu-cubugu button").focus()'); await d.tus('Enter');
    await d.kadar('menü', () => d.js('return !!document.querySelector(".menu")')); await d.tus('Asagi'); await d.tus('Enter');
    dogru('sistem menüsü okla geziliyor', await d.kadar('menü seçimi', () => d.js('return !!document.querySelector("[data-panel=gorevler]")')));
    // Tab ile gezilen her denetimin adı ve görünür odağı olmalı.
    await d.js('document.querySelector(".menu-cubugu button").focus()');
    const adsiz = new Set(); const odaksiz = new Set(); const gezilen = new Set();
    for (let i = 0; i < 60; i += 1) {
      await d.tus('Tab');
      const v = await d.js('const e=document.activeElement;if(!e||e===document.body)return null;const s=getComputedStyle(e);const w=getComputedStyle(e.closest(".ant-input-affix-wrapper,.ant-select,.ant-input-number")||e);const ad=(e.getAttribute("aria-label")||e.textContent||e.labels?.[0]?.textContent||e.title||"").trim();return {k:e.outerHTML.slice(0,110),ad,odak:(s.outlineStyle!=="none"&&parseFloat(s.outlineWidth)>0)||w.boxShadow!=="none"||e.classList.contains("flexlayout__tab_button")}');
      if (!v) continue; gezilen.add(v.k); if (!v.ad) adsiz.add(v.k); if (!v.odak) odaksiz.add(v.k);
    }
    dogru(`Tab ile gezilen ${gezilen.size} denetimin hepsinin adı var`, adsiz.size === 0 && gezilen.size > 25, [...adsiz]);
    dogru('odak her denetimde görünüyor', odaksiz.size === 0, [...odaksiz]);

    // Pencere ve panel davranışı.
    await d.tikla('[aria-label="Widget ekle"]'); await d.js('[...document.querySelectorAll(".pencere button")].find(b=>b.textContent==="Takvim").click()');
    dogru('widget ekleniyor', await d.kadar('takvim', () => d.js('return !!document.querySelector(".widget-alani .ant-picker-calendar")')));
    await d.tikla('[data-yuva="3"]'); await d.bekle(500);
    await d.js('[...document.querySelectorAll(".flexlayout__tab_toolbar_button")].find(b=>/-float/.test(b.className))?.click()');
    dogru('sekme yüzen pencereye ayrılıyor', await d.kadar('yüzen pencere', () => d.js('const f=document.querySelector(".flexlayout__float_window");return !!f&&f.offsetWidth>200&&f.offsetWidth<document.querySelector(".calisma").offsetWidth*.8&&f.innerText.length>5'), 4000).catch(() => false)); await d.bekle(600);
    dogru('yüzen pencerenin içeriği sağlam', !(await d.js('return /gösterilemedi/.test(document.body.innerText)'))); await resim('yuzen');
  },
};
for (let i = 0; i < PARCA; i += 1) SENARYO[`toplu-${i}`] = async () => {
  await izinler();
  await d.tikla('[aria-label="Widget alanı"]');
  const idler = Object.keys(JSON.parse(readFileSync(join(MASA, 'public/ornek-girdiler.json')))).filter((_, n) => n % PARCA === i);
  const sonuc = {}; const sorun = [];
  for (const id of idler) {
    try {
      await appAc(id); await ornekle(id);
      let s = await bitsin(id, 'tamamlandi', 'basarisiz', 'iptal', 'onay_gerekiyor');
      if (s === 'onay_gerekiyor') { await onayVer('Deneme'); s = await bitsin(id); }
      await d.kadar('çizim', () => d.js(`${APP}const x=A(arguments[0]).querySelector('.sonuc');return !x.querySelector('.ant-spin')`, id));
      const h = await d.js(`${APP}const a=A(arguments[0]);return {cizim:/Bu bölüm gösterilemedi|çizilemedi/.test(a.innerText),bos:a.querySelectorAll('[data-cikti]').length===0,tasma:a.querySelector('.app-govde').scrollWidth-a.querySelector('.app-govde').clientWidth,t:a.querySelector('.sonuc').innerText.slice(0,300)}`, id);
      sonuc[s] = (sonuc[s] ?? 0) + 1;
      const gizli = /gizli olarak işaretli|Gizli çıktı/.test(h.t);
      if (DESTEKSIZ.has(id) && s === 'basarisiz') { console.log(`BİLGİ ${id} bu sistemde desteklenmiyor (glibc 2.${GLIBC} < 2.38)`); }
      else if (s !== 'tamamlandi' || h.cizim || (h.bos && !gizli) || h.tasma > 2) sorun.push(`${id} ${s} ${JSON.stringify(h)}`);
    } catch (e) { sorun.push(`${id} ${e.message} durum=${await durum(id)} hata=${await d.js(`${APP}return A(arguments[0])?.querySelector('.sonuc').innerText.slice(0,200)`, id)}`); await d.tus('Esc'); }
    await d.js(`const s=document.querySelector('.flexlayout__tab_button--selected .flexlayout__tab_button_trailing');if(s&&document.querySelectorAll('.flexlayout__tab_button').length>1){s.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));s.click()}`);
  }
  console.log(`BİLGİ ${idler.length} görev: ${JSON.stringify(sonuc)}`);
  dogru(`${idler.length} görevin ${DESTEKSIZ.size ? 'desteklenenleri' : 'hepsi'} arayüzden çalışıp sonucu çizdi`, sorun.length === 0, sorun);
};

try { await ac(); await SENARYO[senaryo](); } catch (e) { kaldi += 1; console.log(`HATA ${senaryo}: ${String(e.message).split('\n')[0]}`); await resim(`hata-${senaryo}`)?.catch(() => {}); }
await d?.kapat().catch(() => {});
// Kapanan WebKit süreci önbelleğini yazmayı bitirene kadar dizin dolabilir.
for (let i = 0; i < 20; i += 1) { try { rmSync(ev, { recursive: true, force: true }); break; } catch { await new Promise((c) => setTimeout(c, 250)); } }
process.exit(kaldi ? 1 : 0);
