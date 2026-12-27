import { Button } from 'antd';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { cagir, hataOl } from '../../baglanti/tasima';
import { base64Bayt, baytBase64, boyut, hexBayt, uzanti } from '../../ortak/bayt';
import type { CiktiOzellikleri as C } from './tur';

export function Kaydet({ ad, bayt, children = 'Kaydet' }: { ad: string; bayt: () => Uint8Array; children?: string }) {
  const [not, notKoy] = useState<{ iyi: boolean; m: string }>();
  const kaydet = async () => {
    try {
      const yol = await cagir<string | null>('cikti_kaydet', { ad, base64: baytBase64(bayt()) });
      notKoy(yol ? { iyi: true, m: `Kaydedildi: ${yol}` } : undefined);
    } catch (e) { notKoy({ iyi: false, m: hataOl(e).neden }); }
  };
  return <span className="satir"><Button icon={<Download />} onClick={kaydet}>{children}</Button>{not && <span className={not.iyi ? 'sessiz' : 'hata-metni'} role="status">{not.m}</span>}</span>;
}
export function dosyaAdi(alan: string, b: Uint8Array) {
  const u = uzanti(b);
  // XLSX ve DOCX de ZIP'tir; hangisi olduğunu iç dosya adı söyler.
  const ic = u === 'zip' ? new TextDecoder('latin1').decode(b) : '';
  const son = ic.includes('xl/workbook.xml') ? 'xlsx' : ic.includes('word/document.xml') ? 'docx' : ic.includes('ppt/presentation.xml') ? 'pptx' : u;
  return `${alan.replace(/_(base64|hex)$/, '')}.${son}`;
}
export function Dosya({ alan, deger }: C) {
  const b = /_hex$/.test(alan) ? hexBayt(deger) : base64Bayt(deger);
  const ad = dosyaAdi(alan, b);
  return <div className="satir"><span>{ad} <span className="sessiz">{boyut(b.length)}</span></span><Kaydet ad={ad} bayt={() => b} /></div>;
}
export function Dosyalar({ alan, deger }: C) {
  const l: any[] = deger ?? [];
  if (!l.length) return <p className="sessiz">Dosya yok</p>;
  return <div className="bolum">{l.map((d, i) => {
    const b = base64Bayt(typeof d === 'string' ? d : d.content_base64);
    const ad = typeof d === 'string' ? dosyaAdi(`${alan}-${i + 1}`, b) : String(d.name).split('/').pop() || `dosya-${i + 1}`;
    return <div className="satir" key={i}><span>{typeof d === 'string' ? ad : d.name} <span className="sessiz">{boyut(b.length)}</span></span><Kaydet ad={ad} bayt={() => b} /></div>;
  })}</div>;
}
