import { Button, Input } from 'antd';
import { FileUp, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { kayitListesiMi } from '../../esleyici/girdi';
import { base64Bayt, baytBase64, baytHex, boyut } from '../../ortak/bayt';
import type { GirdiOzellikleri as G } from './tur';

function DosyaDugmesi({ id, coklu, kabul, sec, children }: { id: string; coklu?: boolean; kabul?: string; sec: (d: File[]) => void; children: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} id={`${id}-dosya`} type="file" hidden multiple={coklu} accept={kabul} onChange={(e) => { sec([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <Button id={id} icon={<FileUp />} onClick={() => ref.current?.click()}>{children}</Button>
    </>
  );
}
const bayt = async (d: File) => new Uint8Array(await d.arrayBuffer());

/** Metin dosyası (CSV vb.): dosyadan okunur veya elle yazılır. */
export function DosyaMetin({ id, deger, koy, hatali }: G) {
  const [ad, adKoy] = useState<string>();
  const [hata, hataKoy] = useState<string>();
  const sec = async ([d]: File[]) => {
    if (!d) return;
    try {
      koy(new TextDecoder('utf-8', { fatal: true }).decode(await bayt(d)));
      adKoy(d.name); hataKoy(undefined);
    } catch { hataKoy(`${d.name} UTF-8 değil; dosyayı UTF-8 olarak kaydedip yeniden seçin`); }
  };
  return (
    <>
      <div className="satir"><DosyaDugmesi id={`${id}-sec`} kabul=".csv,.txt,.tsv,.json,.xml,text/*" sec={sec}>Dosya seç</DosyaDugmesi>{ad && <span className="yardim">{ad}</span>}</div>
      {hata && <span className="hata">{hata}</span>}
      <Input.TextArea id={id} value={deger ?? ''} status={hatali ? 'error' : undefined} autoSize={{ minRows: 3, maxRows: 10 }} style={{ fontFamily: 'var(--yazi-sabit)' }} placeholder="veya içeriği buraya yapıştırın" onChange={(e) => koy(e.target.value)} />
    </>
  );
}

const ikili = (cevir: (b: Uint8Array) => string, uzunluk: (s: string) => number) => function Ikili({ id, deger, koy, hassas, hatali }: G) {
  const [ad, adKoy] = useState<string>();
  return (
    <>
      <div className="satir">
        <DosyaDugmesi id={id} sec={async ([d]) => { if (d) { koy(cevir(await bayt(d))); adKoy(d.name); } }}>Dosya seç</DosyaDugmesi>
        {deger !== undefined && <span className="yardim">{ad ?? 'veri'} · {boyut(uzunluk(deger))}</span>}
        {deger !== undefined && <button type="button" className="dugme simge" aria-label="Dosyayı kaldır" onClick={() => { koy(undefined); adKoy(undefined); }}><Trash2 /></button>}
      </div>
      {!hassas && (deger === undefined || (!ad && deger.length < 400)) && <Input value={deger ?? ''} status={hatali ? 'error' : undefined} placeholder="veya kodlanmış veriyi yapıştırın" aria-label="Kodlanmış veri" onChange={(e) => koy(e.target.value || undefined)} />}
    </>
  );
};
export const DosyaBase64 = ikili(baytBase64, (s) => Math.floor((s.length * 3) / 4));
export const DosyaHex = ikili(baytHex, (s) => s.length / 2);

/** Birden çok dosya: base64 dizisi veya {name, content_base64} kayıtları. */
export function DosyaListesi({ id, sema, deger, koy }: G) {
  const kayitli = kayitListesiMi(sema);
  const l: any[] = deger ?? [];
  const [adlar, adlarKoy] = useState<string[]>([]);
  return (
    <>
      <div className="satir"><DosyaDugmesi id={id} coklu sec={async (d) => {
        const y = await Promise.all(d.map(async (f) => { const v = baytBase64(await bayt(f)); return kayitli ? { name: f.name, content_base64: v } : v; }));
        koy([...l, ...y]); adlarKoy([...l.map((_, i) => adlar[i] ?? `${i + 1}. dosya`), ...d.map((f) => f.name)]);
      }}>Dosya ekle</DosyaDugmesi><span className="yardim">{l.length} dosya · sıra korunur</span></div>
      {l.map((d, i) => (
        <div key={i} className="satir">
          <span>{i + 1}. {kayitli ? d.name : adlar[i] ?? 'dosya'}</span><span className="yardim">{boyut(base64Bayt(kayitli ? d.content_base64 : d).length)}</span>
          <button type="button" className="dugme simge" aria-label={`${i + 1}. dosyayı kaldır`} onClick={() => { koy(l.filter((_, j) => j !== i)); adlarKoy(adlar.filter((_, j) => j !== i)); }}><Trash2 /></button>
        </div>))}
    </>
  );
}
