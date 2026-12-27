#!/usr/bin/env node
/** Kurulu paketin merkezini ve Runner servisini pencere olmadan dener: bir beceri gerçekten çalışmalı. */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const P = '/usr/lib/skillpack-masaustu';
const APP = 'gorev-1-1';
const girdi = JSON.parse(readFileSync(new URL('../../public/ornek-girdiler.json', import.meta.url), 'utf8'))[APP];
const p = spawn(`${P}/node/bin/node`, [`${P}/aplikasyon/bin/skillpack-app.mjs`, '--katalog', `${P}/katalog`, '--izin=dosya,veri'], { env: { SKILLPACK_RUNNER: `${P}/runner`, SKILLPACK_PYTHON: `${P}/bin/skillpack-runner-istemci` }, stdio: ['pipe', 'pipe', 'inherit'] });
const bitir = (kod, neden) => { console.log(`${kod ? 'HATA' : 'OK  '} ${APP}: ${neden}`); p.kill(); process.exit(kod); };
setTimeout(() => bitir(1, '60 saniyede sonuç gelmedi'), 60000);
let c = '';
p.stdout.on('data', (x) => {
  c += x;
  for (let i; (i = c.indexOf('\n')) >= 0; c = c.slice(i + 1)) {
    const olay = JSON.parse(c.slice(0, i));
    if (olay.tur === 'app.sonuc') bitir(olay.durum === 'tamamlandi' ? 0 : 1, `${olay.durum} ${JSON.stringify(olay.hata)}`);
  }
});
p.on('exit', (k) => bitir(1, `merkez kapandı (${k})`));
p.stdin.write(`${JSON.stringify({ bicim: 'skillpack-komut/0.1', komut: 'baslat', kosu_id: 'kurulum-1', app_id: APP, girdi })}\n`);
