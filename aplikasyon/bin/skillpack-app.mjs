#!/usr/bin/env node
/**
 * Merkezin komut satırı ucu: stdin'den satır başına bir komut, stdout'a satır başına bir olay.
 * Tauri, sesli komut veya harici API katmanı aynı uca bağlanır.
 *
 *   SKILLPACK_RUNNER=<skillpack-factory/chain> SKILLPACK_PYTHON=<python> \
 *     skillpack-app [--izin dosya,veri] [--es-zamanli 4] [--depo DİZİN] [--katalog DİZİN]
 */
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import Ajv2020 from 'ajv/dist/2020.js';
import { AppKatalogu, BellekDeposu, DosyaDeposu, KopruHavuzu, merkezKur } from '../src/index.mjs';

const { values: a } = parseArgs({ options: {
  izin: { type: 'string', default: '' }, 'es-zamanli': { type: 'string', default: '4' }, depo: { type: 'string' },
  katalog: { type: 'string', default: fileURLToPath(new URL('../../katalog', import.meta.url)) },
} });
const { SKILLPACK_RUNNER: runner, SKILLPACK_PYTHON: python = 'python3' } = process.env;
if (!runner) { console.error('SKILLPACK_RUNNER (skillpack-factory/chain dizini) tanımlı değil'); process.exit(64); }

const gecerli = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(new URL('../sozlesme/komut.schema.json', import.meta.url), 'utf8')));
const yaz = (olay) => process.stdout.write(`${JSON.stringify(olay)}\n`);
const merkez = merkezKur({
  katalog: new AppKatalogu(a.katalog), depo: a.depo ? new DosyaDeposu(a.depo) : new BellekDeposu(), olay: yaz,
  kopru: new KopruHavuzu({ python, runner, katalog: a.katalog }), izinler: a.izin.split(',').filter(Boolean), esZamanli: Number(a['es-zamanli']),
});

let hemen = false;
for await (const satir of createInterface({ input: process.stdin })) {
  if (!satir.trim()) continue;
  let komut;
  try { komut = JSON.parse(satir); } catch { komut = null; }
  if (!gecerli(komut)) { yaz({ bicim: 'skillpack-olay/0.1', tur: 'app.reddedildi', kosu_id: '-', app_id: null, sira: 1, hata: { kod: 'KOMUT_GECERSIZ', yer: 'komut' } }); continue; }
  if (komut.komut === 'kapat') { hemen = komut.hemen ?? false; break; }
  if (komut.komut === 'baslat') merkez.baslat(komut);
  else if (komut.komut === 'onayla') merkez.onayla(komut.kosu_id, komut.onaylayan);
  else if (komut.komut === 'durum') yaz({ bicim: 'skillpack-durum/0.1', kosu_id: komut.kosu_id, durum: merkez.durum(komut.kosu_id) });
  else merkez[komut.komut](komut.kosu_id);
}
await merkez.kapat({ hemen });
process.exit(0);
