import { Button, Descriptions, message } from 'antd';
import { Copy } from 'lucide-react';
import { etiket } from '../../ortak/etiket';
import KodEditoru from '../KodEditoru';
import { HtmlBelgesi } from '../BelgeEditoru';
import { kodDili } from '../../esleyici/girdi';
import type { CiktiOzellikleri as C } from './tur';

export const goster = (v: unknown): string => (v === null || v === undefined ? 'yok' : v === true ? 'evet' : v === false ? 'hayır' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export const Deger = ({ alan, deger }: C) => <div className="deger-kutusu secilir"><span>{etiket(alan)}</span><strong>{deger === '' ? '(boş)' : goster(deger)}</strong></div>;
export const Ayrinti = ({ deger }: C) => <Descriptions size="small" bordered column={1} items={Object.entries(deger ?? {}).map(([k, v]) => ({ key: k, label: etiket(k), children: <span className="secilir">{goster(v)}</span> }))} />;
export const Metin = ({ alan, deger }: C) => (
  <div className="alan">
    <pre className="metin-cikti" tabIndex={0} aria-label={etiket(alan)}>{deger === '' ? '(boş metin)' : deger}</pre>
    <div><Button size="small" icon={<Copy />} onClick={() => navigator.clipboard.writeText(String(deger)).then(() => message.success('Kopyalandı'), () => message.error('Kopyalanamadı'))}>Kopyala</Button></div>
  </div>
);
export const Liste = ({ deger }: C) => {
  const l: unknown[] = deger ?? [];
  if (!l.length) return <p className="sessiz">Boş liste</p>;
  return <ol className="metin-cikti" style={{ paddingLeft: 40 }}>{l.slice(0, 500).map((v, i) => <li key={i}>{goster(v)}</li>)}{l.length > 500 && <li className="sessiz">… {l.length - 500} öğe daha (JSON olarak indirin)</li>}</ol>;
};
export const Json = ({ alan, deger }: C) => <KodEditoru ad={alan} salt dil="json" deger={JSON.stringify(deger, null, 2)} />;
export const Kod = ({ alan, deger }: C) => <KodEditoru ad={alan} salt dil={kodDili(alan) ?? 'plaintext'} deger={String(deger)} />;
export const Belge = ({ alan, deger }: C) => <HtmlBelgesi ad={etiket(alan)} html={String(deger)} />;
