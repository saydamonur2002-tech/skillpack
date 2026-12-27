/** Salt okunur tablo: TanStack Table (sıralama + sayfalama). */
import { createPaginatedRowModel, createSortedRowModel, rowPaginationFeature, rowSortingFeature, tableFeatures, useTable } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { goster } from './basit';
import { tabloyaCevir } from './tabloBicimi';
import type { CiktiOzellikleri as C } from './tur';

const SAYI = /^-?\d+(\.\d+)?$/;
/** Sayı biçimli metinler sayı olarak, diğerleri Türkçe alfabeye göre sıralanır. */
const sirala = (a: unknown, b: unknown) => {
  const [x, y] = [goster(a), goster(b)];
  return SAYI.test(x) && SAYI.test(y) ? Number(x) - Number(y) : x.localeCompare(y, 'tr');
};
const ozellikler = tableFeatures({ rowSortingFeature, rowPaginationFeature, sortedRowModel: createSortedRowModel(), paginatedRowModel: createPaginatedRowModel(),
  sortFns: { dogal: (a: any, b: any, id: string) => sirala(a.getValue(id), b.getValue(id)) } });

export function VeriTablosu({ sutunlar, satirlar, ad }: { sutunlar: string[]; satirlar: unknown[][]; ad: string }) {
  const columns = useMemo(() => sutunlar.map((s, i) => ({ id: String(i), header: s, accessorFn: (r: unknown[]) => r[i], sortFn: 'dogal' as const })), [sutunlar]);
  const sayisal = useMemo(() => sutunlar.map((_, i) => satirlar.length > 0 && satirlar.every((r) => r[i] === '' || r[i] === null || SAYI.test(String(r[i])))), [sutunlar, satirlar]);
  const t = useTable({ features: ozellikler, columns: columns as any, data: satirlar, initialState: { pagination: { pageIndex: 0, pageSize: 50 } } });
  const sayfa = (t.state as any).pagination as { pageIndex: number; pageSize: number };
  const sayfaSayisi = Math.max(1, Math.ceil(satirlar.length / sayfa.pageSize));
  return (
    <div>
      <div className="tablo-kutusu" tabIndex={0} role="region" aria-label={ad}>
        <table className="tablo">
          <thead>{t.getHeaderGroups().map((g) => <tr key={g.id}>{g.headers.map((h) => {
            const yon = (h.column as any).getIsSorted() as false | 'asc' | 'desc';
            return <th key={h.id} scope="col" aria-sort={yon === 'asc' ? 'ascending' : yon === 'desc' ? 'descending' : 'none'}><button type="button" onClick={(h.column as any).getToggleSortingHandler()}>{String(h.column.columnDef.header)}{yon === 'asc' ? <ArrowUp /> : yon === 'desc' ? <ArrowDown /> : null}</button></th>;
          })}</tr>)}</thead>
          <tbody>{t.getRowModel().rows.map((r) => <tr key={r.id}>{r.getAllCells().map((c, i) => <td key={c.id} className={sayisal[i] ? 'sayi' : undefined}>{goster(c.getValue())}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="satir sessiz" style={{ marginTop: 6 }}>
        <span>{satirlar.length} satır, {sutunlar.length} sütun</span>
        {sayfaSayisi > 1 && <>
          <button type="button" className="dugme simge" aria-label="Önceki sayfa" disabled={sayfa.pageIndex === 0} onClick={() => (t as any).setPageIndex(sayfa.pageIndex - 1)}><ChevronLeft /></button>
          <span>{sayfa.pageIndex + 1} / {sayfaSayisi}</span>
          <button type="button" className="dugme simge" aria-label="Sonraki sayfa" disabled={sayfa.pageIndex + 1 >= sayfaSayisi} onClick={() => (t as any).setPageIndex(sayfa.pageIndex + 1)}><ChevronRight /></button>
        </>}
      </div>
    </div>
  );
}

export function Tablo({ alan, deger }: C) {
  const t = useMemo(() => tabloyaCevir(deger), [deger]);
  return t.sutunlar.length ? <VeriTablosu ad={alan} {...t} /> : <p className="sessiz">Kayıt yok</p>;
}
