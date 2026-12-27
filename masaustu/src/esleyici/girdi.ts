/** Girdi şeması → girdi bileşeni. Saf fonksiyon: aynı şema her zaman aynı bileşeni verir. */
import type { Sema } from './turler.ts';

const SKALER = new Set(['string', 'integer', 'number', 'boolean']);
export const tipi = (s: Sema): string | undefined => (Array.isArray(s?.type) ? s.type.find((t: string) => t !== 'null') : s?.type);
export const skalerMi = (s: Sema) => SKALER.has(tipi(s) ?? '') || Array.isArray(s?.enum) || s?.const !== undefined;
export const ortakTabloMu = (s: Sema) => tipi(s) === 'object' && !!s.properties?.columns && tipi(s.properties?.rows ?? {}) === 'array';
export const kayitListesiMi = (s: Sema) => tipi(s) === 'array' && tipi(s.items ?? {}) === 'object' && !!s.items.properties;
export const duzKayitMi = (s: Sema) => kayitListesiMi(s) && Object.values<Sema>(s.items.properties).every(skalerMi);
export const matrisMi = (s: Sema) => tipi(s) === 'array' && tipi(s.items ?? {}) === 'array'
  && (s.items.prefixItems ?? [s.items.items ?? {}]).every((x: Sema) => x && skalerMi(x));

const ornekUyar = (s: Sema, m: string) => typeof s.pattern === 'string' && new RegExp(s.pattern, 'u').test(m);
/** Metin alanının ikili içerik taşıyıp taşımadığını addan ve şemanın kendi deseninden okur. */
export function kodlama(alan: string, s: Sema): 'base64' | 'hex' | null {
  if (tipi(s) !== 'string') return null;
  if (/(_|^)(base64)$/.test(alan)) return 'base64';
  if (typeof s.pattern === 'string') {
    if (s.pattern.includes('A-Za-z0-9+/') && s.pattern.includes('=')) return 'base64';
    if (/_hex$/.test(alan) && ornekUyar(s, '00'.repeat(3))) return 'hex';
  }
  return /_hex$/.test(alan) ? 'hex' : null;
}
/** base64 dizisi ya da {name, content_base64} kayıtları. */
export const dosyaListesiMi = (s: Sema) => tipi(s) === 'array'
  && (kodlama('', s.items ?? {}) === 'base64' || (kayitListesiMi(s) && !!s.items.properties.name && !!s.items.properties.content_base64));
export const kodDili = (alan: string): string | null =>
  /(_|^)xml$/.test(alan) ? 'xml' : /(_|^)html$/.test(alan) ? 'html' : /(_|^)(sql|select)$/.test(alan) ? 'sql'
    : /(_|^)json(_text)?$/.test(alan) ? 'json' : /^markdown/.test(alan) ? 'markdown' : /^(source|script|code)$/.test(alan) ? 'plaintext' : null;

const UZUN_METIN = /^(text|template|message|body|markdown|html|source|query|notes?|content|document|lines)$|_text$/;

export function girdiBileseni(alan: string, s: Sema, katalogKontrolu?: string): string {
  if (s.const !== undefined || s.enum?.length === 1) return 'sabit';
  if (s.enum) return 'secim';
  const t = tipi(s);
  if (t === 'boolean') return 'anahtar';
  if (t === 'integer' || t === 'number') return 'sayi';
  if (t === 'string') {
    const k = kodlama(alan, s);
    if (k === 'base64') return 'dosya_base64';
    if (k === 'hex') return 'dosya_hex';
    if (/_csv$|^csv/.test(alan) || katalogKontrolu === 'dosya_secici') return 'dosya_metin';
    if (kodDili(alan)) return 'kod';
    if (katalogKontrolu === 'tarih') return 'tarih';
    if (/_column$/.test(alan) || katalogKontrolu === 'sutun_secici') return 'sutun_secici';
    if (UZUN_METIN.test(alan) || katalogKontrolu === 'metin_alani') return 'metin_alani';
    return 'metin';
  }
  if (ortakTabloMu(s)) return 'ortak_tablo';
  if (t === 'array') {
    if (dosyaListesiMi(s)) return 'dosya_listesi';
    if (duzKayitMi(s)) return 'kayit_tablosu';
    if (matrisMi(s)) return 'matris';
    if (s.items && skalerMi(s.items)) return /_columns$/.test(alan) || katalogKontrolu === 'sutun_secici_coklu' ? 'sutun_secici_coklu' : 'liste';
    return 'json';
  }
  if (t === 'object' && s.properties && Object.values<Sema>(s.properties).every(skalerMi)) return 'grup';
  return 'json';
}

/** Kendi satırını isteyen, yan çubuğa sığmayan girdiler. */
export const GENIS = new Set(['ortak_tablo', 'kayit_tablosu', 'matris', 'metin_alani', 'kod', 'belge', 'json', 'dosya_metin']);
