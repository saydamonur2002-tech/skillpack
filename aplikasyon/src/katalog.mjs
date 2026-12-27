/** Aplikasyon kayıt kataloğu: tanımı ve planı okur, koordinatörü kurar. */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AppHatasi, kendi, sha256 } from './kurallar.mjs';
import { Koordinator } from './koordinator.mjs';

export class AppKatalogu {
  #kok;
  #kurulu = new Map();

  /** @param kok deponun `katalog/` dizini; tanımlar yanındaki `aplikasyon/` dizinindedir. */
  constructor(kok) {
    this.#kok = resolve(kok);
    this.kayitlar = JSON.parse(readFileSync(join(this.#kok, '../aplikasyon/kayitlar.json'), 'utf8')).aplikasyonlar;
    this.dizinler = new Map(this.kayitlar.map((k) => [k.app_id, k]));
  }

  var(app_id) { return this.dizinler.has(app_id); }

  /** Her çağrıda ayrı koordinatör nesnesi döner; derlenmiş şemalar aplikasyon içinde kalır. */
  koordinator(app_id) {
    if (this.#kurulu.has(app_id)) return this.#kurulu.get(app_id);
    const kayit = this.dizinler.get(app_id);
    if (!kayit) throw new AppHatasi('APP_YOK', String(app_id));
    const bayt = readFileSync(join(this.#kok, '../aplikasyon', kayit.tanim));
    if (sha256(bayt) !== kayit.tanim_sha256) throw new AppHatasi('APP_TANIMI_GECERSIZ', 'tanim_sha256');
    const tanim = JSON.parse(bayt.toString('utf8'));
    if (kendi(tanim, 'app_id') !== app_id) throw new AppHatasi('APP_TANIMI_GECERSIZ', 'app_id');
    const k = new Koordinator(tanim, readFileSync(join(this.#kok, tanim.plan.dosya)));
    this.#kurulu.set(app_id, k);
    return k;
  }
}
