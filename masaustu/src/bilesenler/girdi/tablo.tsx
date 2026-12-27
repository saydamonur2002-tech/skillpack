/** Tablo biçimli girdilerin düzenleyicileri. Hücre değerini yalnız yazar; hesap yapmaz. */
import { Plus, Trash2 } from 'lucide-react';
import type { ClipboardEvent } from 'react';
import { tipi } from '../../esleyici/girdi';
import type { Sema } from '../../esleyici/turler';
import type { GirdiOzellikleri as G } from './tur';

interface Izgara {
  ad: string; sutunlar: string[]; satirlar: string[][]; hucre: (r: number, c: number, v: string) => void; satirEkle?: () => void; satirSil?: (r: number) => void;
  baslik?: (c: number, v: string) => void; sutunEkle?: () => void; yapistir?: (r: number, c: number, blok: string[][]) => void; salt?: boolean; turler?: string[];
}
const EN_COK = 200;

function IzgaraDuzenleyici({ ad, sutunlar, satirlar, hucre, satirEkle, satirSil, baslik, sutunEkle, yapistir, turler }: Izgara) {
  const yapis = (r: number, c: number) => (e: ClipboardEvent) => {
    const m = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
    if (!yapistir || !/[\t\n]/.test(m)) return;
    e.preventDefault();
    yapistir(r, c, m.split('\n').map((l) => l.split('\t')));
  };
  return (
    <div>
      <div className="tablo-kutusu">
        <table className="tablo duzenle" aria-label={ad}>
          <thead><tr>
            {sutunlar.map((s, c) => <th key={c} scope="col">{baslik ? <input aria-label={`${c + 1}. sütun adı`} value={s} onChange={(e) => baslik(c, e.target.value)} onPaste={yapis(-1, c)} /> : <span style={{ padding: '0 8px' }}>{s}</span>}</th>)}
            {satirSil && <th className="sil" aria-label="Satır işlemleri" />}
          </tr></thead>
          <tbody>{satirlar.slice(0, EN_COK).map((l, r) => (
            <tr key={r}>
              {sutunlar.map((s, c) => <td key={c}><input aria-label={`${s || c + 1}, ${r + 1}. satır`} inputMode={turler?.[c] === 'sayi' ? 'decimal' : undefined} value={l[c] ?? ''} onChange={(e) => hucre(r, c, e.target.value)} onPaste={yapis(r, c)} /></td>)}
              {satirSil && <td className="sil"><button type="button" className="dugme simge" aria-label={`${r + 1}. satırı sil`} onClick={() => satirSil(r)}><Trash2 /></button></td>}
            </tr>))}
          </tbody>
        </table>
      </div>
      <div className="satir" style={{ marginTop: 6 }}>
        {satirEkle && <button type="button" className="dugme" onClick={satirEkle}><Plus />Satır</button>}
        {sutunEkle && <button type="button" className="dugme" onClick={sutunEkle}><Plus />Sütun</button>}
        <span className="yardim sessiz">{satirlar.length} satır{satirlar.length > EN_COK ? `, ilk ${EN_COK} satır düzenlenebilir` : ''}{yapistir ? ' · hesap tablosundan yapıştırılabilir' : ''}</span>
      </div>
    </div>
  );
}

export function OrtakTablo({ alan, deger, koy }: G) {
  const t: { columns: string[]; rows: string[][] } = deger ?? { columns: [''], rows: [] };
  const genislet = (l: string[], n: number) => [...l, ...Array(Math.max(0, n - l.length)).fill('')];
  return <IzgaraDuzenleyici ad={alan} sutunlar={t.columns} satirlar={t.rows}
    baslik={(c, v) => koy({ ...t, columns: t.columns.with(c, v) })}
    hucre={(r, c, v) => koy({ ...t, rows: t.rows.with(r, t.rows[r].with(c, v)) })}
    satirEkle={() => koy({ ...t, rows: [...t.rows, t.columns.map(() => '')] })}
    satirSil={(r) => koy({ ...t, rows: t.rows.filter((_, i) => i !== r) })}
    sutunEkle={() => koy({ columns: [...t.columns, ''], rows: t.rows.map((x) => [...x, '']) })}
    yapistir={(r, c, blok) => {
      const n = Math.max(t.columns.length, ...blok.map((b) => c + b.length));
      const satir = [t.columns, ...t.rows].map((x) => genislet(x, n));
      blok.forEach((b, i) => { satir[r + 1 + i] = genislet(satir[r + 1 + i] ?? [], n); b.forEach((v, j) => { satir[r + 1 + i][c + j] = v; }); });
      koy({ columns: satir[0], rows: satir.slice(1) });
    }} />;
}

const yaz = (v: unknown) => (v === undefined || v === null ? '' : String(v));
function oku(s: Sema, v: string): unknown {
  const t = tipi(s);
  if (v === '') return t === 'string' ? '' : undefined;
  if (s.enum) return s.enum.find((e: unknown) => String(e) === v) ?? v;
  if (t === 'integer' || t === 'number') return Number.isFinite(Number(v)) ? Number(v) : v;
  if (t === 'boolean') return v === 'true' ? true : v === 'false' ? false : v;
  return v;
}

export function KayitTablosu({ alan, sema, deger, koy }: G) {
  const p: Record<string, Sema> = sema.items.properties;
  const adlar = Object.keys(p);
  const l: Record<string, unknown>[] = deger ?? [];
  const koyHucre = (o: Record<string, unknown>, a: string, v: string) => { const y = { ...o, [a]: oku(p[a], v) }; if (y[a] === undefined) delete y[a]; return y; };
  return <IzgaraDuzenleyici ad={alan} sutunlar={adlar} turler={adlar.map((a) => (['integer', 'number'].includes(tipi(p[a]) ?? '') ? 'sayi' : 'metin'))} satirlar={l.map((o) => adlar.map((a) => yaz(o[a])))}
    hucre={(r, c, v) => koy(l.with(r, koyHucre(l[r], adlar[c], v)))}
    satirEkle={() => koy([...l, {}])} satirSil={(r) => koy(l.filter((_, i) => i !== r))}
    yapistir={(r, c, blok) => { const y = [...l]; blok.forEach((b, i) => { let o = y[Math.max(r, 0) + i] ?? {}; b.forEach((v, j) => { if (adlar[c + j]) o = koyHucre(o, adlar[c + j], v); }); y[Math.max(r, 0) + i] = o; }); koy(y); }} />;
}

export function Matris({ alan, sema, deger, koy }: G) {
  const m: unknown[][] = deger ?? [];
  const sabit: Sema[] | undefined = sema.items.prefixItems;
  const n = sabit?.length ?? Math.max(1, sema.items.minItems ?? 1, ...m.map((s) => s.length));
  const s = (c: number) => sabit?.[c] ?? sema.items.items;
  return <IzgaraDuzenleyici ad={alan} sutunlar={Array.from({ length: n }, (_, i) => String(i + 1))} satirlar={m.map((l) => l.map(yaz))}
    hucre={(r, c, v) => koy(m.with(r, Array.from({ length: Math.max(m[r].length, c + 1) }, (_, i) => (i === c ? oku(s(c), v) ?? '' : m[r][i] ?? ''))))}
    satirEkle={() => koy([...m, Array(n).fill('')])} satirSil={(r) => koy(m.filter((_, i) => i !== r))}
    sutunEkle={sabit ? undefined : () => koy(m.map((l) => [...l, '']))} />;
}
