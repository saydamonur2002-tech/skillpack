#!/usr/bin/env node
/**
 * Görevlerin kabul kayıtlarından yalnız GİRDİLERİ alır (beklenen sonuçlar alınmaz).
 *   node uretim/ornek-girdiler.mjs <skillpack-factory>/chain/fabrika/otomasyon/kabul.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { paketle } from './katalog-paketle.mjs';
import Ajv2020 from 'ajv/dist/2020.js';

const kabul = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { applar } = paketle();
const ajv = new Ajv2020({ strict: false });
const cikti = {};
for (const [id, k] of Object.entries(kabul)) {
  const app = applar.get(`gorev-${id.replace('.', '-')}`);
  // Gizli alan taşıyan görevlerin örnek anahtarı pakete konmaz.
  if (!app || !k.input || Object.keys(k.input).some((a) => app.hassas.includes(a) || /^password$|secret|^key_base64$|pkcs8|private_key/.test(a))) continue;
  if (!ajv.validate(app.girdi_semasi, k.input)) throw new Error(`${id}: örnek girdi şemaya uymuyor: ${ajv.errorsText()}`);
  cikti[app.app_id] = k.input;
}
writeFileSync(new URL('../public/ornek-girdiler.json', import.meta.url), JSON.stringify(Object.fromEntries(Object.entries(cikti).sort(([a], [b]) => (a < b ? -1 : 1)))));
console.log(`${Object.keys(cikti).length} görev için örnek girdi`);
