/** Ortak sabitler ve saf yardımcılar. Saat, rastgelelik ve ortam bilgisi kullanılmaz. */
import { createHash } from 'node:crypto';

export const APP_BICIMI = 'skillpack-app/0.1';
export const OLAY_BICIMI = 'skillpack-olay/0.1';
export const KAYIT_BICIMI = 'skillpack-kosu/0.1';
export const KURTARMA_SINIRI = 3;

/** Runner'ın yeniden denenebilir saydığı kodlar (skillchain/execute.py RETRYABLE). */
export const YENIDEN_DENENEBILIR = new Set(['TIMEOUT', 'INTERNAL_ERROR', 'RUNNER_UNAVAILABLE']);

export class AppHatasi extends Error {
  constructor(kod, yer, neden) {
    super(`${kod} (${yer})`);
    Object.assign(this, { kod, yer, ...(neden ? { neden } : {}) });
  }
}

export const hataKaydi = (e) => (e instanceof AppHatasi
  ? { kod: e.kod, yer: e.yer, ...(e.neden ? { neden: e.neden } : {}) }
  : { kod: 'YURUTUCU_HATASI', yer: 'merkez', neden: e?.name ?? 'Error' });

/** RFC 8785 düzeni: anahtarlar UTF-16 sırasında, sayılar ECMAScript biçiminde. */
export function kanonik(deger) {
  if (Array.isArray(deger)) return `[${deger.map(kanonik).join(',')}]`;
  if (deger && typeof deger === 'object') {
    return `{${Object.keys(deger).sort().map((k) => `${JSON.stringify(k)}:${kanonik(deger[k])}`).join(',')}}`;
  }
  return JSON.stringify(deger);
}

export const sha256 = (veri) => createHash('sha256').update(veri).digest('hex');

/** 1 sn, 2 sn, 4 sn … en çok 8 sn. */
export const geriCekilmeMs = (deneme) => Math.min(1000 * 2 ** (deneme - 1), 8000);

/** Yalnız kendi alanlarına bakar; "__proto__" gibi adlar beklenmeyen değere çözülmez. */
export const kendi = (nesne, ad) => (Object.hasOwn(nesne, ad) ? nesne[ad] : undefined);
