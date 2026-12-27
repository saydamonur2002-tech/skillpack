import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const dosyalar = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? dosyalar(join(d, x.name)) : [join(d, x.name)]));
const kaynak = dosyalar('src').map((yol) => ({ yol, metin: readFileSync(yol, 'utf8') }));
const belirtec = Object.fromEntries([...readFileSync('src/tasarim/belirtec.css', 'utf8').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
const parlaklik = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const karsitlik = (a: string, b: string) => { const [x, y] = [parlaklik(belirtec[a]), parlaklik(belirtec[b])].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('tasarım standardı', () => {
  test('metin renkleri bütün yüzeylerde WCAG AA (4,5:1) sağlar', () => {
    for (const m of ['metin', 'metin-2', 'metin-3', 'vurgu', 'hata', 'uyari', 'iyi', 'kapat']) for (const z of ['zemin', 'zemin-derin', 'yuzey', 'yuzey-2']) expect([m, z, karsitlik(m, z) >= 4.5]).toEqual([m, z, true]);
    expect(karsitlik('vurgu-ustu', 'vurgu-koyu')).toBeGreaterThanOrEqual(4.5);
  });
  test('denetim çerçeveleri ve grafik renkleri 3:1 sağlar', () => {
    for (const m of ['kontrol-cizgi', 'seri', 'seri-2', 'notr-simge']) for (const z of ['zemin', 'yuzey', 'zemin-derin']) expect([m, z, karsitlik(m, z) >= 3]).toEqual([m, z, true]);
  });
  test('renk yalnız belirtec.css içinde tanımlanır', () => {
    const ihlal = kaynak.filter((k) => !k.yol.endsWith('belirtec.css') && /#[0-9a-fA-F]{6}\b/.test(k.metin)).map((k) => k.yol);
    expect(ihlal).toEqual([]);
  });
  test('kullanılan her CSS değişkeni tanımlıdır', () => {
    const tanimli = new Set(kaynak.flatMap((k) => [...k.metin.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1])));
    const eksik = kaynak.flatMap((k) => [...k.metin.matchAll(/var\(--([\w-]+)[,)]/g), ...k.metin.matchAll(/\bb\('([\w-]+)'\)/g)].map((m) => m[1])).filter((x) => !tanimli.has(x) && x !== 'pencere-en');
    expect(eksik).toEqual([]);
  });
});

describe('katman sınırları', () => {
  test('Tauri komutları yalnız bağlantı katmanından çağrılır', () => {
    expect(kaynak.filter((k) => /\binvoke\b/.test(k.metin)).map((k) => k.yol)).toEqual(['src/baglanti/tasima.ts']);
  });
  test('arayüzde durum makinesi, beceri sırası veya dış hizmet yoktur', () => {
    for (const k of kaynak.filter((x) => /\.tsx?$/.test(x.yol))) {
      expect([k.yol, /from ['"](xstate|openai|@anthropic|ollama)/.test(k.metin)]).toEqual([k.yol, false]);
      const dis = [...k.metin.matchAll(/https?:\/\/[\w.-]+/g)].map((m) => m[0]).filter((u) => !['http://www.w3.org', 'http://homeassistant.local'].includes(u));
      expect([k.yol, dis]).toEqual([k.yol, []]);
    }
  });
  test('web görünümünün yetkisi tek pencereyle sınırlıdır ve kabuk yetkisi içermez', () => {
    const y = JSON.parse(readFileSync('src-tauri/capabilities/ana.json', 'utf8'));
    expect(y.webviews).toEqual(['ana']);
    expect(JSON.stringify(y)).not.toMatch(/shell|fs:|"\*"/);
  });
});
