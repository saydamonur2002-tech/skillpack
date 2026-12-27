/** Girdiyi aplikasyonun kendi şemasıyla denetler. Kod üretmez (CSP'de `unsafe-eval` gerekmez). */
import { Validator, type Schema } from '@cfworker/json-schema';
import type { Sema } from '../esleyici/turler';

const MESAJ: Record<string, (s: Sema) => string> = {
  type: (s) => `beklenen tür: ${[s.type].flat().join(' veya ')}`,
  minimum: (s) => `en az ${s.minimum} olmalı`, maximum: (s) => `en çok ${s.maximum} olmalı`,
  minLength: (s) => (s.minLength === 1 ? 'boş bırakılamaz' : `en az ${s.minLength} karakter olmalı`), maxLength: (s) => `en çok ${s.maxLength} karakter olmalı`,
  minItems: (s) => `en az ${s.minItems} öğe olmalı`, maxItems: (s) => `en çok ${s.maxItems} öğe olmalı`, uniqueItems: () => 'öğeler yinelenemez',
  pattern: (s) => `biçim uymuyor (${String(s.pattern).slice(0, 60)})`, enum: () => 'listeden bir değer seçin', const: () => 'sabit değer değişemez',
  required: () => 'eksik iç alan var', additionalProperties: () => 'tanımsız iç alan var',
};
const denetciler = new WeakMap<Sema, Validator>();

const coz = (kok: Sema, yol: string): Sema => yol.split('/').slice(1).reduce((s: any, p) => s?.[p.replace(/~1/g, '/').replace(/~0/g, '~')], kok) ?? {};

export function dogrula(sema: Sema, veri: Record<string, unknown>): Record<string, string> {
  let d = denetciler.get(sema);
  if (!d) denetciler.set(sema, (d = new Validator(sema as Schema, '2020-12', false)));
  const sonuc: Record<string, string> = {};
  for (const a of sema.required ?? []) if (veri[a] === undefined) sonuc[a] = 'bu alan zorunlu';
  for (const e of d.validate(veri).errors) {
    const [, alan, ...ic] = e.instanceLocation.split('/');
    if (!alan || sonuc[alan] || ['properties', 'items', 'prefixItems', '$ref'].includes(e.keyword)) continue;
    const yer = ic.length ? `${ic.map((x) => (/^\d+$/.test(x) ? Number(x) + 1 : x)).join(' › ')}: ` : '';
    const ust = coz(sema, e.keywordLocation.replace(/^#/, '').replace(/\/[^/]+$/, ''));
    sonuc[alan] = yer + (MESAJ[e.keyword]?.(ust) ?? 'şemaya uymuyor');
  }
  return sonuc;
}

/** Yalnız şemanın kendisinin belirlediği değerler: sabit, `default` ve kapalı anahtar. */
export function baslangicGirdisi(sema: Sema): Record<string, unknown> {
  return Object.fromEntries(Object.entries<Sema>(sema.properties ?? {}).flatMap(([a, s]) =>
    s.const !== undefined ? [[a, s.const]] : s.enum?.length === 1 ? [[a, s.enum[0]]] : s.default !== undefined ? [[a, s.default]] : s.type === 'boolean' ? [[a, false]] : []));
}
