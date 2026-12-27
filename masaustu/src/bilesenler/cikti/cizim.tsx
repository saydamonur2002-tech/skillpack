/** Çizim, görüntü, kare dizisi, kutu yerleşimi ve ses gösterimi. SVG daima <img> içinde açılır: betik çalışmaz, dış kaynak yüklenmez. */
import { Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { base64Bayt, baytBase64, hexBayt, metinBase64 } from '../../ortak/bayt';
import { etiket } from '../../ortak/etiket';
import { b } from '../../tasarim/tema';
import type { CiktiOzellikleri as C } from './tur';

export const Svg = ({ alan, deger }: C) => <div className="cizim"><img className="vektor" alt={etiket(alan)} src={`data:image/svg+xml;base64,${metinBase64(String(deger))}`} /></div>;

export function SvgYolu({ alan, deger }: C) {
  const kaynak = useMemo(() => {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', String(deger));
    s.append(p);
    s.style.cssText = 'position:absolute;visibility:hidden';
    document.body.append(s);
    const k = p.getBBox();
    s.remove();
    const pay = Math.max(k.width, k.height, 1) * 0.06;
    s.removeAttribute('style');
    s.setAttribute('viewBox', [k.x - pay, k.y - pay, k.width + 2 * pay, k.height + 2 * pay].join(' '));
    s.setAttribute('width', '420'); s.setAttribute('height', '300');
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', b('vurgu-koyu')); p.setAttribute('stroke-width', '2'); p.setAttribute('vector-effect', 'non-scaling-stroke');
    return new XMLSerializer().serializeToString(s);
  }, [deger]);
  return <Svg alan={alan} deger={kaynak} sema={{}} tumu={{}} girdi={{}} />;
}

function Piksel({ hex, w, h, ad }: { hex: string; w: number; h: number; ad: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    const kaynak = hexBayt(hex);
    const g = c.createImageData(w, h);
    for (let i = 0; i < w * h; i += 1) { g.data.set(kaynak.subarray(i * 3, i * 3 + 3), i * 4); g.data[i * 4 + 3] = 255; }
    c.putImageData(g, 0, 0);
  }, [hex, w, h]);
  const kat = Math.max(1, Math.floor(320 / Math.max(w, h)));
  return <canvas ref={ref} width={w} height={h} style={{ width: w * kat, height: h * kat }} role="img" aria-label={`${ad}, ${w}×${h} piksel`} />;
}
export function Goruntu({ alan, deger, tumu }: C) {
  const g = typeof deger === 'string' ? { rgb_hex: deger, width: tumu.width, height: tumu.height } : deger;
  return <div className="cizim"><Piksel hex={g.rgb_hex} w={g.width} h={g.height} ad={etiket(alan)} /><span className="sessiz">{g.width} × {g.height} piksel (büyütülmüş)</span></div>;
}
export const Resim = ({ alan, deger }: C) => <div className="cizim"><img alt={etiket(alan)} style={{ minWidth: 160 }} src={`data:image/gif;base64,${baytBase64(hexBayt(deger))}`} /></div>;

export function Kareler({ alan, deger, tumu }: C) {
  const [i, iKoy] = useState(0);
  const [oynuyor, oynuyorKoy] = useState(false);
  const l: string[] = deger ?? [];
  useEffect(() => {
    if (!oynuyor || l.length < 2) return;
    const z = setInterval(() => iKoy((x) => (x + 1) % l.length), 1000 / Math.max(1, tumu.fps ?? 5));
    return () => clearInterval(z);
  }, [oynuyor, l.length, tumu.fps]);
  const kare = l[Math.min(i, l.length - 1)];
  if (!kare) return <p className="sessiz">Kare yok</p>;
  return (
    <div className="cizim">
      <Piksel hex={kare} w={tumu.width} h={tumu.height} ad={etiket(alan)} />
      <div className="satir">
        <button type="button" className="dugme simge" aria-label={oynuyor ? 'Duraklat' : 'Oynat'} onClick={() => oynuyorKoy(!oynuyor)}>{oynuyor ? <Pause /> : <Play />}</button>
        <input type="range" aria-label="Kare" min={0} max={l.length - 1} value={Math.min(i, l.length - 1)} onChange={(e) => iKoy(Number(e.target.value))} />
        <span className="sessiz">{Math.min(i, l.length - 1) + 1} / {l.length}{tumu.fps ? `, ${tumu.fps} kare/sn` : ''}</span>
      </div>
    </div>
  );
}

export function Kutular({ alan, deger, tumu, girdi }: C) {
  const l: { x: number; y: number; width: number; height: number }[] = deger ?? [];
  const w = tumu.width ?? girdi.width ?? Math.max(1, ...l.map((k) => k.x + k.width));
  const h = tumu.height ?? girdi.height ?? Math.max(1, ...l.map((k) => k.y + k.height));
  return (
    <div className="cizim">
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', maxHeight: 360 }} role="img" aria-label={`${etiket(alan)}: ${l.length} kutu`}>
        <rect width={w} height={h} fill="var(--zemin-derin)" stroke="var(--cizgi)" vectorEffect="non-scaling-stroke" />
        {l.map((k, i) => <rect key={i} x={k.x} y={k.y} width={k.width} height={k.height} fill="var(--lacivert)" stroke="var(--vurgu)" vectorEffect="non-scaling-stroke"><title>{`${i + 1}: ${k.x}, ${k.y}, ${k.width}×${k.height}`}</title></rect>)}
      </svg>
    </div>
  );
}

/** Ham PCM'e yalnız WAV başlığı eklenir; ses verisi değişmez. */
export function wavYap(pcm: Uint8Array, hiz: number): Uint8Array {
  const b2 = new Uint8Array(44 + pcm.length);
  const d = new DataView(b2.buffer);
  const yaz = (o: number, s: string) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  yaz(0, 'RIFF'); d.setUint32(4, 36 + pcm.length, true); yaz(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, hiz, true); d.setUint32(28, hiz * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); yaz(36, 'data'); d.setUint32(40, pcm.length, true);
  b2.set(pcm, 44);
  return b2;
}
export function Ses({ alan, deger, tumu }: C) {
  const kaynak = useMemo(() => {
    const ham = /_hex$/.test(alan) ? hexBayt(deger) : base64Bayt(deger);
    const wav = String.fromCharCode(...ham.slice(0, 4)) === 'RIFF' ? ham : wavYap(ham, tumu.sample_rate ?? 16000);
    return `data:audio/wav;base64,${baytBase64(wav)}`;
  }, [alan, deger, tumu.sample_rate]);
  return <audio controls src={kaynak} aria-label={etiket(alan)} />;
}
