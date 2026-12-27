import { useEffect, useState } from 'react';
import { VeriTablosu } from '../cikti/tablo';
interface Katalog { npm: { ad: string; surum: string; lisans: string; dogrudan: boolean }[]; cargo: Katalog['npm']; calisma: Katalog['npm'] }
export default function Lisanslar() {
  const [k, kKoy] = useState<Katalog>();
  useEffect(() => { fetch('/lisans-katalogu.json').then((y) => y.json()).then(kKoy, () => {}); }, []);
  if (!k) return <div className="app-govde"><p className="sessiz">Lisans kataloğu yüklenemedi.</p></div>;
  const satir = [...k.npm.map((x) => ['npm', x] as const), ...k.cargo.map((x) => ['cargo', x] as const), ...k.calisma.map((x) => ['çalışma ortamı', x] as const)].sort((a, b) => Number(b[1].dogrudan) - Number(a[1].dogrudan)).map(([t, x]) => [x.ad, x.surum, x.lisans, t, x.dogrudan ? 'doğrudan' : 'dolaylı']);
  return <div className="app-govde"><h2>Açık kaynak lisansları</h2><VeriTablosu ad="Lisanslar" sutunlar={['Paket', 'Sürüm', 'Lisans', 'Kaynak', 'Bağımlılık']} satirlar={satir} /></div>;
}
