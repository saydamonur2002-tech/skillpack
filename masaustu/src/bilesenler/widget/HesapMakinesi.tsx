/** Hesap makinesi yüzü. Hesabı kendisi yapmaz: ifadeyi "Temel aritmetik" (gorev-5-1) aplikasyonuna gönderir. */
import { Button, Input } from 'antd';
import { useState } from 'react';
import { suruyorMu } from '../../baglanti/kosular';
import { appBaslat, kosular, merkez } from '../../baglanti/merkez';
import { DurumRozeti } from '../../ortak/simge';
import { HataNotu } from '../AppEkrani';

const TUSLAR = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '(', ')'];
export default function HesapMakinesi({ sekme }: { sekme: string }) {
  const [ifade, ifadeKoy] = useState('');
  const m = merkez.kullan();
  const son = kosular.kullan().find((k) => k.sekme === sekme);
  const surer = !!son && suruyorMu(son);
  const hesapla = () => ifade.trim() && !surer && appBaslat('gorev-5-1', { decimals: 6, expression_column: 'ifade', result_column: 'sonuc', rounding: 'half_up', table: { columns: ['ifade'], rows: [[ifade]] } }, sekme, false);
  const t = (son?.ciktilar as any)?.table;
  return (
    <div className="bolum" data-widget="hesap">
      <Input aria-label="İfade" value={ifade} placeholder="12.5*(3+4)" onChange={(e) => ifadeKoy(e.target.value)} onPressEnter={hesapla} />
      <div className="satir" style={{ justifyContent: 'space-between', minHeight: 30 }}>{t ? <strong className="secilir" data-sonuc style={{ fontSize: 'var(--yazi-baslik)' }}>{t.rows[0][t.columns.indexOf('sonuc')]}</strong> : <span className="sessiz">{m.hal === 'acik' ? 'Sonuç' : 'Merkez bağlı değil'}</span>}{son && <DurumRozeti durum={son.durum} />}</div>
      {son && <HataNotu kosu={son} />}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
        {TUSLAR.map((x) => <Button key={x} onClick={() => ifadeKoy(ifade + x)}>{x}</Button>)}
        <Button onClick={() => ifadeKoy('')}>C</Button><Button onClick={() => ifadeKoy(ifade + '+')}>+</Button>
        <Button type="primary" style={{ gridColumn: 'span 2' }} aria-label="Hesapla" disabled={m.hal !== 'acik' || surer} onClick={hesapla}>=</Button>
      </div>
    </div>
  );
}
