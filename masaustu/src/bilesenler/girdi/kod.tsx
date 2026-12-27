import { useEffect, useRef, useState } from 'react';
import { kodDili, tipi } from '../../esleyici/girdi';
import KodEditoru from '../KodEditoru';
import type { GirdiOzellikleri as G } from './tur';

export const Kod = ({ alan, deger, koy }: G) => <KodEditoru ad={alan} dil={kodDili(alan) ?? 'plaintext'} deger={deger ?? ''} koy={koy} enAz={160} />;

/** Hazır bir düzenleyicisi olmayan iç içe yapılar için JSON metni. Bozuk JSON forma yazılmaz. */
export function Json({ alan, sema, deger, koy, hassas, id }: G) {
  const yaz = (v: unknown) => (v === undefined ? (tipi(sema) === 'array' ? '[]' : tipi(sema) === 'object' ? '{}' : '') : JSON.stringify(v, null, 2));
  const [metin, metinKoy] = useState(() => yaz(deger));
  const [bozuk, bozukKoy] = useState(false);
  const son = useRef(deger);
  useEffect(() => { if (son.current !== deger) { son.current = deger; metinKoy(yaz(deger)); } });
  const degis = (m: string) => {
    metinKoy(m);
    try { const v = m.trim() === '' ? undefined : JSON.parse(m); bozukKoy(false); son.current = v; koy(v); } catch { bozukKoy(true); son.current = undefined; koy(undefined); }
  };
  return (
    <>
      {hassas ? <textarea id={id} value={metin} onChange={(e) => degis(e.target.value)} rows={4} spellCheck={false} className="editor-kutusu gizli-metin" /> : <KodEditoru ad={alan} dil="json" deger={metin} koy={degis} />}
      {bozuk && <span className="hata">Geçerli JSON değil</span>}
    </>
  );
}
