#!/usr/bin/env node
/** Eşleyicinin 1.347 aplikasyondaki sonucunu tek dosyada özetler: raporlar/esleme-raporu.json */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { esle } from '../src/esleyici/esle.ts';
import { paketle } from './katalog-paketle.mjs';

const say = (l: string[]) => Object.fromEntries([...l.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].sort());
const paket = paketle();
const planlar = [...paket.applar.values()].map((a) => esle(a));
const ornekli = new Set(Object.keys(JSON.parse(readFileSync('public/ornek-girdiler.json', 'utf8'))));
const rapor = {
  bicim: 'skillpack-esleme-raporu/0.1', kayit_sha256: paket.kayit_sha256, aplikasyon: planlar.length,
  tur: say(planlar.map((p) => p.tur)), yerlesim: say(planlar.map((p) => p.yerlesim)),
  girdi_bilesenleri: say(planlar.flatMap((p) => p.girdiler.map((g) => g.bilesen))),
  cikti_gorunumleri: say(planlar.flatMap((p) => p.ciktilar.map((c) => c.gorunumler[0]))),
  /** Görünüm başına, örnek girdisi olan ilk görev (uçtan uca test bunları açar) */
  ornek_gorunum: Object.fromEntries([...new Set(planlar.flatMap((p) => p.ciktilar.map((c) => c.gorunumler[0])))].sort().map((g) => [g, planlar.find((p) => ornekli.has(p.app_id) && p.ciktilar.some((c) => c.gorunumler[0] === g))?.app_id ?? null])),
  katalog_onerisi_uygulanmayanlar: planlar.filter((p) => p.sablon.neden).map((p) => ({ app_id: p.app_id, ad: p.ad, katalog: p.sablon.katalog, uygulanan: p.sablon.uygulanan, neden: p.sablon.neden })),
  ortam_islemi_yapmayanlar: planlar.filter((p) => p.yapmadiklari.length).map((p) => p.app_id),
  desteklenmeyen_harici_paketler: paket.desteklenmeyen.map((p: { ad: string }) => p.ad),
};
mkdirSync('raporlar', { recursive: true });
writeFileSync('raporlar/esleme-raporu.json', `${JSON.stringify(rapor, null, 1)}\n`);
console.log(JSON.stringify({ ...rapor, desteklenmeyen_harici_paketler: rapor.desteklenmeyen_harici_paketler.length, ortam_islemi_yapmayanlar: rapor.ortam_islemi_yapmayanlar.length, katalog_onerisi_uygulanmayanlar: rapor.katalog_onerisi_uygulanmayanlar.map((x) => `${x.ad}: ${x.katalog}→${x.uygulanan}`) }, null, 0));
