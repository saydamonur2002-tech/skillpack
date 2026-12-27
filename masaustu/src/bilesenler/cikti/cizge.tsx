/** Vega-Lite çizimleri. Yalnız aplikasyonun çıktısını ya da kullanıcının girdisini çizer; örnek veri üretmez. */
import { Select } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { parse, View } from 'vega';
import { expressionInterpreter } from 'vega-interpreter';
import { compile, type TopLevelSpec } from 'vega-lite';
import { b, vegaTema } from '../../tasarim/tema';
import { tabloyaCevir } from './tabloBicimi';
import type { CiktiOzellikleri as C } from './tur';

function Vega({ spec, ad }: { spec: TopLevelSpec; ad: string }) {
  const kutu = useRef<HTMLDivElement>(null);
  const [hata, hataKoy] = useState<string>();
  useEffect(() => {
    const el = kutu.current!;
    let v: View | undefined;
    const ciz = () => {
      v?.finalize();
      try {
        const vg = compile({ ...spec, width: Math.max(200, el.clientWidth - 90) } as TopLevelSpec, { config: vegaTema() as any }).spec;
        // `ast` + yorumlayıcı: Vega ifadeleri kod üretmeden çalışır, CSP gevşetilmez.
        v = new View(parse(vg, undefined, { ast: true } as any), { renderer: 'svg', container: el, hover: true, expr: expressionInterpreter } as any);
        v.runAsync().catch((e) => hataKoy(String(e)));
      } catch (e) { hataKoy(String(e)); }
    };
    let gen = 0;
    const g = new ResizeObserver(() => { if (el.clientWidth && Math.abs(el.clientWidth - gen) > 4) { gen = el.clientWidth; ciz(); } });
    g.observe(el);
    return () => { g.disconnect(); v?.finalize(); };
  }, [spec]);
  return <><div ref={kutu} role="img" aria-label={ad} style={{ width: '100%', overflow: 'hidden' }} />{hata && <p className="hata-metni">Grafik çizilemedi: {hata}</p>}</>;
}

const sayi = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);

export function Grafik({ alan, deger }: C) {
  const t = useMemo(() => tabloyaCevir(deger), [deger]);
  const sayisal = useMemo(() => t.sutunlar.filter((_, i) => t.satirlar.length > 0 && t.satirlar.every((r) => Number.isFinite(sayi(r[i])))), [t]);
  const [y, yKoy] = useState<string>();
  const [x, xKoy] = useState<string>();
  const ye = y && sayisal.includes(y) ? y : sayisal.at(-1);
  const xe = x && t.sutunlar.includes(x) ? x : t.sutunlar.find((s) => s !== ye && !sayisal.includes(s)) ?? t.sutunlar.find((s) => s !== ye);
  const spec = useMemo(() => {
    if (!ye) return null;
    const [xi, yi] = [xe ? t.sutunlar.indexOf(xe) : -1, t.sutunlar.indexOf(ye)];
    const values = t.satirlar.slice(0, 200).map((r, i) => ({ x: xi >= 0 ? String(r[xi]) : String(i + 1), y: sayi(r[yi]), s: i }));
    return { data: { values }, height: 240, mark: { type: 'bar', cornerRadiusEnd: 4, tooltip: true, width: { band: 0.7 } }, encoding: {
      x: { field: 'x', type: 'nominal', sort: { field: 's' }, title: xe ?? 'sıra', axis: { labelAngle: values.length > 8 ? -40 : 0, labelLimit: 120, grid: false } },
      y: { field: 'y', type: 'quantitative', title: ye },
      tooltip: [{ field: 'x', title: xe ?? 'sıra' }, { field: 'y', type: 'quantitative', title: ye }],
    } } as TopLevelSpec;
  }, [t, xe, ye]);
  if (!spec) return <p className="sessiz">Bu sonuçta çizilebilecek sayısal sütun yok.</p>;
  return (
    <div className="bolum">
      <div className="satir">
        <label className="satir">Eksen <Select size="small" style={{ minWidth: 130 }} value={xe} onChange={xKoy} options={t.sutunlar.map((s) => ({ value: s, label: s }))} /></label>
        <label className="satir">Değer <Select size="small" style={{ minWidth: 130 }} value={ye} onChange={yKoy} options={sayisal.map((s) => ({ value: s, label: s }))} /></label>
        {t.satirlar.length > 200 && <span className="sessiz">İlk 200 satır çiziliyor; tamamı tabloda.</span>}
      </div>
      <Vega spec={spec} ad={`${alan}: ${xe ?? 'sıra'} ekseninde ${ye}`} />
    </div>
  );
}

/** Vega'nın varsayılan zaman ekseni 12 saatliktir; Türkçe gün ve 24 saat düzeni verilir. */
const SAAT24 = { year: '%Y', quarter: '%m.%Y', month: '%m.%Y', week: '%d.%m', date: '%d.%m', day: '%d.%m', hours: '%H:%M', minutes: '%H:%M', seconds: '%H:%M:%S', milliseconds: '%S.%L' };
const zaman = (v: unknown): number => { const s = sayi(v); if (Number.isFinite(s)) return s; const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d(?::\d\d)?)$/.exec(String(v)); return m ? Date.parse(`${m[1]}T${m[2]}Z`) : /^\d{4}-\d\d-\d\d$/.test(String(v)) ? Date.parse(`${v}T00:00Z`) : NaN; };
export function ZamanCizgisi({ alan, deger, girdi }: C) {
  const spec = useMemo(() => {
    const t = tabloyaCevir(deger);
    const bul = (...a: (string | undefined)[]) => a.map((x) => (x ? t.sutunlar.indexOf(x) : -1)).find((i) => i >= 0) ?? -1;
    const bas = bul(girdi.start_column, 'start_ms', 'start');
    const bit = bul(girdi.end_column, 'end_ms', 'end', 'stop');
    const et = bul(girdi.job_column, 'text', 'word', 'name', 'id', 'project', 'label');
    const sr = bul(girdi.resource_column);
    const values = t.satirlar.map((r, i) => ({ a: zaman(r[bas]), b: zaman(r[bit]), e: et >= 0 ? `${i + 1}. ${r[et]}` : `${i + 1}`, k: sr >= 0 ? String(r[sr]) : '', bs: String(r[bas]), bt: String(r[bit]) })).filter((v) => Number.isFinite(v.a) && Number.isFinite(v.b));
    if (!values.length) return null;
    const tarih = values.every((v) => v.a > 1e11);
    return { data: { values }, height: { step: 24 }, mark: { type: 'bar', height: 12, cornerRadius: 4, tooltip: true }, encoding: {
      x: { field: 'a', type: tarih ? 'temporal' : 'quantitative', scale: { zero: false, ...(tarih ? { type: 'utc' } : {}) }, title: tarih ? null : t.sutunlar[bas], ...(tarih ? { axis: { format: SAAT24 as any } } : {}) }, x2: { field: 'b' },
      y: { field: 'e', type: 'nominal', sort: null, title: null, axis: { labelLimit: 180 } },
      tooltip: [{ field: 'e', title: 'Kayıt' }, ...(sr >= 0 ? [{ field: 'k', title: t.sutunlar[sr] }] : []), { field: 'bs', title: 'Başlangıç' }, { field: 'bt', title: 'Bitiş' }],
    } } as TopLevelSpec;
  }, [deger, girdi]);
  return spec ? <Vega spec={spec} ad={`${alan} zaman çizelgesi`} /> : <p className="sessiz">Çizilecek başlangıç ve bitiş değeri yok.</p>;
}

export function Dalga({ alan, deger }: C) {
  const spec = useMemo(() => ({ data: { values: (deger as number[]).map((v, i) => ({ i, v })) }, height: 160, mark: { type: 'line', tooltip: true, color: b('seri') },
    encoding: { x: { field: 'i', type: 'quantitative', title: 'örnek', axis: { grid: false } }, y: { field: 'v', type: 'quantitative', title: 'genlik' } } }) as TopLevelSpec, [deger]);
  return deger?.length ? <Vega spec={spec} ad={`${alan} dalga biçimi`} /> : <p className="sessiz">Örnek yok</p>;
}
