/** Merkezi tarayıcı. Sayfa, yetkisiz ayrı bir web görünümünde açılır; bu bileşen onu kendi alanına yerleştirir. */
import { listen } from '@tauri-apps/api/event';
import { Input } from 'antd';
import { ArrowLeft, ArrowRight, CircleAlert, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cagir, type Hata, hataOl, masaustundeMi } from '../../baglanti/tasima';
import { oturumlar } from '../../masaustu/durum';

const acik = new Set<string>();
export const tarayiciKapat = (id: string) => { if (acik.delete(id)) void cagir('tarayici_islem', { kimlik: id, islem: 'kapat' }).catch(() => {}); };
/** Web görünümü HTML'in üstünde çizilir; menü, pencere veya sürükleme sırasında gizlenmesi gerekir. */
const ortuVar = () => !!document.querySelector('.perde, .menu, .ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden)') || document.body.dataset.surukleniyor === '1';

export default function Tarayici({ sekme }: { sekme: string }) {
  const [url, urlKoy] = useState(() => oturumlar.get(sekme)?.url ?? '');
  const [metin, metinKoy] = useState(url);
  const [yukleniyor, yukleniyorKoy] = useState(false);
  const [hata, hataKoy] = useState<Hata>();
  const yuzey = useRef<HTMLDivElement>(null);
  const kutu = () => { const r = yuzey.current!.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const git = async (adres: string) => {
    const u = /^[a-z]+:/i.test(adres) ? adres : `https://${adres}`;
    try { await cagir('tarayici_ac', { kimlik: sekme, url: u, kutu: kutu() }); acik.add(sekme); urlKoy(u); metinKoy(u); hataKoy(undefined); oturumlar.set(sekme, { url: u }); } catch (e) { hataKoy(hataOl(e)); }
  };
  useEffect(() => {
    if (!masaustundeMi()) return;
    const birak = listen<{ kimlik: string; url: string; yukleniyor: boolean }>('tarayici', ({ payload: p }) => { if (p.kimlik === sekme) { yukleniyorKoy(p.yukleniyor); metinKoy(p.url); oturumlar.set(sekme, { url: p.url }); } });
    let onceki = '';
    const z = setInterval(() => {
      if (!acik.has(sekme) || !yuzey.current) return;
      const k = kutu();
      const gorunur = k.w > 4 && k.h > 4 && !ortuVar();
      const s = gorunur ? JSON.stringify(k) : 'gizli';
      if (s === onceki) return;
      if (!gorunur) void cagir('tarayici_islem', { kimlik: sekme, islem: 'gizle' });
      else { void cagir('tarayici_yerlestir', { kimlik: sekme, kutu: k }); if (onceki === 'gizli' || onceki === '') void cagir('tarayici_islem', { kimlik: sekme, islem: 'goster' }); }
      onceki = s;
    }, 80);
    return () => { clearInterval(z); void birak.then((f) => f()); if (acik.has(sekme)) void cagir('tarayici_islem', { kimlik: sekme, islem: 'gizle' }); };
  }, [sekme]);
  const islem = (i: string) => void cagir('tarayici_islem', { kimlik: sekme, islem: i }).catch((e) => hataKoy(hataOl(e)));
  return (
    <div className="tarayici" data-panel="tarayici">
      <form onSubmit={(e) => { e.preventDefault(); if (metin.trim()) void git(metin.trim()); }}>
        <button type="button" className="dugme simge" aria-label="Geri" disabled={!url} onClick={() => islem('geri')}><ArrowLeft /></button>
        <button type="button" className="dugme simge" aria-label="İleri" disabled={!url} onClick={() => islem('ileri')}><ArrowRight /></button>
        <button type="button" className="dugme simge" aria-label="Yenile" disabled={!url} onClick={() => islem('yenile')}><RotateCw /></button>
        <Input aria-label="Adres" value={metin} placeholder="https:// adresi yazın" onChange={(e) => metinKoy(e.target.value)} suffix={yukleniyor ? 'yükleniyor' : undefined} />
      </form>
      <div className="yuzey izgara-zemin" ref={yuzey}>{hata ? <div style={{ padding: 16 }}><div className="not hata" role="alert"><CircleAlert />{hata.neden}</div></div> : !url && <div className="karsilama"><p>Adres yazıp Enter’a basın. Yalnız https adresleri açılır; indirme ve açılır pencere kapalıdır.</p></div>}</div>
    </div>
  );
}
