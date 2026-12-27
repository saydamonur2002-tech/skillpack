import { useSyncExternalStore } from 'react';

/** Küçük, bağımlılıksız gözlenebilir değer. */
export function depo<T>(ilk: T) {
  let deger = ilk;
  const dinleyen = new Set<() => void>();
  const d = {
    al: () => deger,
    koy(y: T | ((e: T) => T)) {
      const n = typeof y === 'function' ? (y as (e: T) => T)(deger) : y;
      if (n !== deger) { deger = n; for (const f of dinleyen) f(); }
    },
    dinle(f: () => void) { dinleyen.add(f); return () => void dinleyen.delete(f); },
    kullan: () => useSyncExternalStore(d.dinle, d.al),
  };
  return d;
}

const KOK = 'skillpack-masaustu/1/';
export function sakla(ad: string, v: unknown) { localStorage.setItem(KOK + ad, JSON.stringify(v)); }
export function cagirSakli<T>(ad: string, yoksa: T, uygun: (v: any) => boolean): T {
  try {
    const v = JSON.parse(localStorage.getItem(KOK + ad) ?? 'null');
    return v !== null && uygun(v) ? v : yoksa;
  } catch { return yoksa; }
}
