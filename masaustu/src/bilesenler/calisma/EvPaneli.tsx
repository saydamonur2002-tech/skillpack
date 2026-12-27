import { Button } from 'antd';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cagir, type Hata, hataOl } from '../../baglanti/tasima';
import { VeriTablosu } from '../cikti/tablo';

interface Varlik { kimlik: string; ad: string; durum: string; birim: string | null }
/** Home Assistant varlıkları; salt okunur. */
export default function EvPaneli({ kucuk }: { kucuk?: boolean }) {
  const [v, vKoy] = useState<Varlik[]>();
  const [hata, hataKoy] = useState<Hata>();
  const al = () => { hataKoy(undefined); cagir<Varlik[]>('ev_durumlari').then(vKoy, (e) => { vKoy(undefined); hataKoy(hataOl(e)); }); };
  useEffect(al, []);
  return (
    <div className={kucuk ? 'bolum' : 'app-govde'}>
      {!kucuk && <div className="satir"><h2>Home Assistant</h2><Button icon={<RefreshCw />} onClick={al}>Yenile</Button></div>}
      {hata && <div className="not hata"><CircleAlert /><div>{hata.kod === 'EV_AYARLANMADI' ? <>Bağlı değil. Ayar dosyasına şu bölümü ekleyin; belirteç dosyasını yalnız siz okuyabilmelisiniz:<pre className="metin-cikti">{'"ev": { "adres": "http://homeassistant.local:8123",\n        "belirtec_dosyasi": "/home/…/ha-belirtec" }'}</pre></> : `Bağlanılamadı: ${hata.neden}`}</div></div>}
      {v && (kucuk ? v.slice(0, 6).map((x) => <div key={x.kimlik} className="satir" style={{ justifyContent: 'space-between' }}><span>{x.ad}</span><span>{x.durum} {x.birim}</span></div>)
        : <VeriTablosu ad="Varlıklar" sutunlar={['Ad', 'Durum', 'Birim', 'Kimlik']} satirlar={v.map((x) => [x.ad, x.durum, x.birim ?? '', x.kimlik])} />)}
      {!kucuk && <p className="sessiz">Bu ekran yalnız okur. Cihaz açıp kapatma, onay ve geri alma kuralları tanımlanmadan eklenmedi.</p>}
    </div>
  );
}
