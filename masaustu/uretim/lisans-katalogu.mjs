#!/usr/bin/env node
/**
 * Lisans ve bağımlılık kataloğu. Kaynak: package-lock.json + node_modules, Cargo.lock (cargo metadata).
 *   lisanslar/katalog.json          sürümle birlikte depoda tutulur
 *   lisanslar/metinler/             lisans metinleri (pakete girer, depoya girmez)
 *   public/lisans-katalogu.json     arayüzün okuduğu kopya
 * Paketle gelen Python, Node ve merkezin npm bağımlılıkları `calisma` altındadır; metinleri kendi dizinlerinde durur.
 * İzin verilen lisanslar dışında tek paket bile varsa hata verir.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const IZINLI = new Set(['MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'Apache-2.0 WITH LLVM-exception', 'Unlicense', 'OFL-1.1', 'Zlib', 'CC0-1.0', 'Unicode-3.0', 'MPL-2.0', 'BSL-1.0', 'CDLA-Permissive-2.0', 'CC-BY-4.0', 'PSF-2.0']);
/** SPDX ifadesi: OR'da bir seçenek, AND'de hepsi izinli olmalı. */
export function izinliMi(ifade) {
  const s = ifade.replace(/\//g, ' OR ').trim();
  const t = s.match(/\(|\)|\bOR\b|\bAND\b|[^\s()]+(?: WITH [^\s()]+)?/g) ?? [];
  let i = 0;
  const oge = () => { if (t[i] === '(') { i += 1; const v = veya(); i += 1; return v; } return IZINLI.has(t[i++]); };
  const ve = () => { let v = oge(); while (t[i] === 'AND') { i += 1; v = oge() && v; } return v; };
  const veya = () => { let v = ve(); while (t[i] === 'OR') { i += 1; v = ve() || v; } return v; };
  return t.length > 0 && veya() && i >= t.length;
}
const LISANS_DOSYASI = /^(licen[cs]e|copying|notice|unlicense)/i;
const metinler = (dizin) => readdirSync(dizin, { withFileTypes: true }).filter((d) => d.isFile() && LISANS_DOSYASI.test(d.name)).map((d) => [d.name, readFileSync(join(dizin, d.name))]);

function npm() {
  const kilit = JSON.parse(readFileSync(join(KOK, 'package-lock.json')));
  const dogrudan = new Set(Object.keys(kilit.packages[''].dependencies));
  return Object.entries(kilit.packages).filter(([y, p]) => y && !p.dev && !p.devOptional && existsSync(join(KOK, y))).map(([y, p]) => {
    const pj = JSON.parse(readFileSync(join(KOK, y, 'package.json')));
    const ad = y.split('node_modules/').pop();
    return { ad, surum: p.version, lisans: String(p.license ?? pj.license ?? 'BELİRTİLMEMİŞ'), dogrudan: dogrudan.has(ad) && y === `node_modules/${ad}`, butunluk: p.integrity, dizin: join(KOK, y) };
  });
}
/** Paketin çalışma ortamı: sabit sürümler paket/ altında ve merkezin kilit dosyasında. */
const PYTHON_LISANS = { attrs: 'MIT', jsonschema: 'MIT', 'jsonschema-specifications': 'MIT', referencing: 'MIT', rfc8785: 'Apache-2.0', 'rpds-py': 'MIT', 'typing-extensions': 'PSF-2.0', xlsxwriter: 'BSD-2-Clause', pypdf: 'BSD-3-Clause' };
function calisma() {
  const s = JSON.parse(readFileSync(join(KOK, 'paket/surumler.json')));
  const pip = JSON.parse(readFileSync(join(KOK, 'paket/python-paketleri.json')));
  const kilit = JSON.parse(readFileSync(join(KOK, '../aplikasyon/package-lock.json')));
  return [
    { ad: 'CPython', surum: s.python.surum, lisans: s.python.lisans, dogrudan: true }, { ad: 'Node.js', surum: s.node.surum, lisans: s.node.lisans, dogrudan: true },
    ...Object.entries(pip).map(([ad, surum]) => ({ ad, surum, lisans: PYTHON_LISANS[ad] ?? 'BELİRTİLMEMİŞ', dogrudan: true })),
    ...Object.entries(kilit.packages).filter(([y]) => y).map(([y, p]) => ({ ad: y.split('node_modules/').pop(), surum: p.version, lisans: p.license, dogrudan: y.split('/').pop() in kilit.packages[''].dependencies })),
  ];
}
function cargo() {
  const m = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', 'x86_64-unknown-linux-gnu', '--manifest-path', join(KOK, 'src-tauri/Cargo.toml')], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }));
  const dugum = new Map(m.resolve.nodes.map((n) => [n.id, n]));
  const kok = dugum.get(m.resolve.root);
  const gor = new Set();
  const gez = (id) => { if (gor.has(id)) return; gor.add(id); dugum.get(id).deps.filter((d) => d.dep_kinds.some((k) => k.kind !== 'dev')).forEach((d) => gez(d.pkg)); };
  gez(kok.id);
  const dog = new Set(kok.deps.map((d) => d.pkg));
  return m.packages.filter((p) => gor.has(p.id) && p.id !== kok.id).map((p) => ({ ad: p.name, surum: p.version, lisans: p.license ?? 'BELİRTİLMEMİŞ', dogrudan: dog.has(p.id), dizin: dirname(p.manifest_path) }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sirala = (l) => l.sort((a, b) => (a.ad < b.ad ? -1 : a.ad > b.ad ? 1 : a.surum < b.surum ? -1 : 1));
  const k = { npm: sirala(npm()), cargo: sirala(cargo()), calisma: sirala(calisma()) };
  const uygunsuz = [...k.npm, ...k.cargo, ...k.calisma].filter((p) => !izinliMi(p.lisans));
  if (uygunsuz.length) { console.error('İzinli olmayan lisans:', uygunsuz.map((p) => `${p.ad}@${p.surum} ${p.lisans}`)); process.exit(1); }
  const hedef = join(KOK, 'lisanslar/metinler');
  rmSync(hedef, { recursive: true, force: true });
  mkdirSync(hedef, { recursive: true });
  const eksik = [];
  for (const tur of ['npm', 'cargo']) for (const p of k[tur]) {
    const m = metinler(p.dizin);
    if (!m.length) eksik.push(`${tur}:${p.ad}@${p.surum}`);
    if (m.length) writeFileSync(join(hedef, `${tur}-${p.ad.replace(/[@/]/g, '_')}-${p.surum}.txt`), Buffer.concat(m.flatMap(([ad, b]) => [Buffer.from(`==== ${ad} ====\n`), b, Buffer.from('\n')])));
  }
  const temiz = ({ dizin, ...p }) => p;
  const c = { bicim: 'skillpack-lisans-katalogu/0.1', izinli: [...IZINLI].sort(), npm: k.npm.map(temiz), cargo: k.cargo.map(temiz), calisma: k.calisma, lisans_metni_pakette_olmayan: eksik.sort() };
  writeFileSync(join(KOK, 'lisanslar/katalog.json'), `${JSON.stringify(c, null, 1)}\n`);
  writeFileSync(join(KOK, 'public/lisans-katalogu.json'), JSON.stringify({ npm: c.npm.map(({ ad, surum, lisans, dogrudan }) => ({ ad, surum, lisans, dogrudan })), cargo: c.cargo.map(({ ad, surum, lisans, dogrudan }) => ({ ad, surum, lisans, dogrudan })), calisma: c.calisma }));
  console.log(`npm ${k.npm.length}, cargo ${k.cargo.length}, çalışma ortamı ${k.calisma.length} paket; lisans metni pakette olmayan ${eksik.length}`);
}
