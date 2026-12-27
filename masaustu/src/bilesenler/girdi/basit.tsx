import { AutoComplete, DatePicker, Input, InputNumber, Select, Switch } from 'antd';
import { tipi } from '../../esleyici/girdi';
import type { Sema } from '../../esleyici/turler';
import { etiket } from '../../ortak/etiket';
import type { GirdiOzellikleri as G } from './tur';

const st = (h: boolean) => (h ? ('error' as const) : undefined);
const bosMu = (v: string) => (v === '' ? undefined : v);

export const Metin = ({ id, deger, koy, hassas, hatali }: G) =>
  hassas ? <Input.Password id={id} value={deger ?? ''} status={st(hatali)} autoComplete="off" onChange={(e) => koy(bosMu(e.target.value))} />
    : <Input id={id} value={deger ?? ''} status={st(hatali)} onChange={(e) => koy(bosMu(e.target.value))} />;

export const MetinAlani = ({ id, deger, koy, hatali }: G) =>
  <Input.TextArea id={id} value={deger ?? ''} status={st(hatali)} autoSize={{ minRows: 3, maxRows: 14 }} onChange={(e) => koy(e.target.value)} />;

export const Sayi = ({ id, sema, deger, koy, hatali }: G) =>
  <InputNumber id={id} value={deger ?? null} status={st(hatali)} style={{ width: '100%' }} precision={tipi(sema) === 'integer' ? 0 : undefined}
    onChange={(v) => koy(v ?? undefined)} />;

export const Anahtar = ({ id, deger, koy }: G) => <span><Switch id={id} checked={deger === true} onChange={koy} /></span>;

export const Secim = ({ id, sema, deger, koy, hatali }: G) =>
  <Select id={id} value={deger} status={st(hatali)} placeholder="Seçin" onChange={koy} options={sema.enum.map((v: any) => ({ value: v, label: String(v) }))} />;

export const Sabit = ({ sema }: G) => <span className="sessiz">{JSON.stringify(sema.const ?? sema.enum?.[0])}</span>;

export const Tarih = ({ id, koy, hatali }: G) => <DatePicker id={id} status={st(hatali)} onChange={(d) => koy(d ? d.format('YYYY-MM-DD') : undefined)} />;

/** Satır başına bir öğe. */
export const Liste = ({ id, sema, deger, koy, hatali }: G) => {
  const sayisal = ['integer', 'number'].includes(tipi(sema.items ?? {}) ?? '');
  const coz = (s: string) => (s === '' ? [] : s.split('\n').map((x) => (sayisal && x.trim() !== '' && Number.isFinite(Number(x)) ? Number(x) : x)));
  return (
    <>
      <Input.TextArea id={id} value={(deger ?? []).join('\n')} status={st(hatali)} autoSize={{ minRows: 2, maxRows: 10 }} onChange={(e) => koy(coz(e.target.value))} />
      <span className="yardim">Her satır bir öğe · {(deger ?? []).length} öğe</span>
    </>
  );
};

export const SutunSecici = ({ id, deger, koy, sutunlar, hatali }: G) =>
  <AutoComplete id={id} value={deger ?? ''} status={st(hatali)} options={sutunlar.map((s) => ({ value: s }))} placeholder={sutunlar.length ? 'Tablodan seçin veya yazın' : 'Sütun adı'} onChange={(v) => koy(bosMu(v))} />;

export const SutunSeciciCoklu = ({ id, deger, koy, sutunlar, hatali }: G) =>
  <Select id={id} mode="tags" value={deger ?? []} status={st(hatali)} options={sutunlar.map((s) => ({ value: s, label: s }))} placeholder="Sütunlar" onChange={koy} />;

export const Grup = ({ id, sema, deger, koy }: G) => (
  <div className="satir" id={id}>
    {Object.entries<Sema>(sema.properties).map(([a, s]) => {
      const yaz = (v: any) => { const y = { ...deger }; if (v === undefined) delete y[a]; else y[a] = v; koy(Object.keys(y).length ? y : undefined); };
      const T = s.enum ? Secim : ['integer', 'number'].includes(tipi(s) ?? '') ? Sayi : tipi(s) === 'boolean' ? Anahtar : Metin;
      return <label key={a} className="alan" style={{ flex: '1 1 130px' }}><span className="yardim">{etiket(a)}</span><T alan={a} id={`${id}-${a}`} sema={s} deger={deger?.[a]} koy={yaz} hassas={false} hatali={false} sutunlar={[]} /></label>;
    })}
  </div>
);
