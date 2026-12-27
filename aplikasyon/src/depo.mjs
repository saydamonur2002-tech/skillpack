/**
 * Koşu kayıtlarını dosyada tutar. Her yazım geçici dosya + yer değiştirme ile bölünmezdir.
 * Süren koşuda bağlam (girdi dahil) saklanır; bitince girdi ve ara sonuçlar silinir.
 */
import { chmodSync, closeSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { join } from 'node:path';

export class DosyaDeposu {
  constructor(dizin) {
    this.dizin = dizin;
    mkdirSync(dizin, { recursive: true, mode: 0o700 });
    chmodSync(dizin, 0o700);
  }

  yaz(kayit) {
    const hedef = join(this.dizin, `${kayit.kosu_id}.json`);
    const gecici = `${hedef}.tmp`;
    const f = openSync(gecici, 'w', 0o600);
    try { writeSync(f, `${JSON.stringify(kayit)}\n`); fsyncSync(f); } finally { closeSync(f); }
    renameSync(gecici, hedef);
  }

  oku() {
    return readdirSync(this.dizin).filter((a) => a.endsWith('.json')).sort()
      .map((a) => JSON.parse(readFileSync(join(this.dizin, a), 'utf8')));
  }
}

export class BellekDeposu {
  kayitlar = new Map();
  yaz(kayit) { this.kayitlar.set(kayit.kosu_id, structuredClone(kayit)); }
  oku() { return [...this.kayitlar.keys()].sort().map((k) => structuredClone(this.kayitlar.get(k))); }
}
