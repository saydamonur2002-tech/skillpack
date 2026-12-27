/** Üç tablo biçimini ({columns, rows}, kayıt dizisi, dizi dizisi) tek biçime çevirir. */
export function tabloyaCevir(v: any): { sutunlar: string[]; satirlar: unknown[][] } {
  if (v?.columns && v?.rows) return { sutunlar: v.columns.map(String), satirlar: v.rows };
  if (!Array.isArray(v) || !v.length) return { sutunlar: [], satirlar: [] };
  if (Array.isArray(v[0])) { const n = Math.max(...v.map((r: any[]) => r.length)); return { sutunlar: Array.from({ length: n }, (_, i) => String(i + 1)), satirlar: v }; }
  const s = [...new Set(v.flatMap((o: object) => Object.keys(o)))] as string[];
  return { sutunlar: s, satirlar: v.map((o: any) => s.map((k) => o[k])) };
}
