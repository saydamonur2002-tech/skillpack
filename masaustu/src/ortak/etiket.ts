import etiketler from './etiketler.json';
import { HARF } from './harf';

/** Alan adının okunur hali. Sözlükte yoksa ad çevrilmez, yalnız biçimlenir; teknik ad her zaman yanında gösterilir. */
export function etiket(alan: string): string {
  const e = (etiketler as Record<string, string>)[alan];
  if (e) return e;
  const s = alan.replace(/_csv$/, ' CSV').replace(/_/g, ' ').trim().split(' ').map((k) => HARF[k] ?? k).join(' ');
  return s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
}

