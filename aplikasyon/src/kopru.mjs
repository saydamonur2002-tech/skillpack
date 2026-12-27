/**
 * Runner köprü havuzu. Bir köprü süreci aynı anda tek adım yürütür; süreç çökerse yalnız o adım
 * RUNNER_UNAVAILABLE alır ve süreç havuzdan düşer.
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { AppHatasi, kanonik } from './kurallar.mjs';

const BETIK = fileURLToPath(new URL('../kopru/runner_kopru.py', import.meta.url));

class Kopru {
  #surec;
  #is = null;
  #no = 0;
  olu = false;

  constructor({ python, runner, katalog }) {
    this.#surec = spawn(python, ['-B', BETIK, runner, katalog], { stdio: ['pipe', 'pipe', 'inherit'] });
    this.kapandi = new Promise((coz) => {
      const bitir = () => { this.olu = true; this.#bitir({ hata: { kod: 'RUNNER_UNAVAILABLE', neden: 'kopru_kapandi' } }); coz(); };
      this.#surec.on('error', bitir);
      this.#surec.on('close', bitir);
    });
    this.#surec.stdin.on('error', () => {});
    createInterface({ input: this.#surec.stdout }).on('line', (satir) => {
      const yanit = JSON.parse(satir);
      if (this.#is && yanit.no === this.#is.no) this.#bitir(yanit);
    });
  }

  #bitir(yanit) {
    const is = this.#is;
    this.#is = null;
    is?.coz(yanit);
  }

  #gonder(satir) { this.#surec.stdin.write(`${JSON.stringify(satir)}\n`); }

  /** İptalde de köprünün yanıtı beklenir: işçi ölmeden süreç başka adıma verilmez. */
  cagir({ beceri, surum, sha256, girdi }, signal) {
    const no = ++this.#no;
    const iptal = () => this.#gonder({ tur: 'iptal', no });
    return new Promise((coz) => {
      this.#is = { no, coz };
      this.#gonder({ tur: 'cagir', no, beceri, surum, sha256, istek: kanonik(girdi) });
      if (signal.aborted) iptal(); else signal.addEventListener('abort', iptal, { once: true });
    }).finally(() => signal.removeEventListener('abort', iptal));
  }

  kapat() { this.#surec.stdin.end(); return this.kapandi; }
}

export class KopruHavuzu {
  #ayar;
  #bos = [];
  #suren = new Set();

  /** @param ayar {python, runner: factory/chain dizini, katalog: skillpack/katalog dizini} */
  constructor(ayar) { this.#ayar = ayar; }

  calistir(istek, signal) {
    let kopru;
    do kopru = this.#bos.pop() ?? new Kopru(this.#ayar); while (kopru.olu);
    const is = kopru.cagir(istek, signal).then((yanit) => {
      if (!kopru.olu) this.#bos.push(kopru);
      if (yanit.hata) throw new AppHatasi(yanit.hata.kod, `steps.${istek.adim}`, yanit.hata.neden);
      return yanit.sonuc;
    });
    const iz = is.catch(() => {}).finally(() => this.#suren.delete(iz));
    this.#suren.add(iz);
    return is;
  }

  async kapat() {
    await Promise.all(this.#suren);
    await Promise.all(this.#bos.splice(0).map((k) => k.kapat()));
  }
}
