import { Button } from 'antd';
import { CircleAlert, ExternalLink, FolderOpen, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dizinYukle } from '../../baglanti/katalog';
import { cagir, type Hata, hataOl } from '../../baglanti/tasima';
import liste from '../../harici/harici-aplikasyonlar.json';

interface Kurulum { kimlik: string; kurulu: boolean; kaynak: string | null; yol: string | null }
export default function HariciPanel() {
  const [k, kKoy] = useState<Kurulum[]>([]);
  const [hata, hataKoy] = useState<Hata>();
  const [not, notKoy] = useState<string>();
  const [paket, paketKoy] = useState(0);
  const al = () => { cagir<Kurulum[]>('harici_listele').then((v) => { kKoy(v); hataKoy(undefined); }, (e) => hataKoy(hataOl(e))); };
  useEffect(() => { al(); dizinYukle().then((d) => paketKoy(d.desteklenmeyen.length), () => {}); }, []);
  const ac = (kimlik: string, ad: string, dosyaSec: boolean) => {
    notKoy(undefined);
    cagir<number | null>('harici_baslat', { kimlik, dosyaSec }).then((no) => { if (no) notKoy(`${ad} başlatıldı (süreç ${no})`); hataKoy(undefined); }, (e) => hataKoy(hataOl(e)));
  };
  return (
    <div className="app-govde" data-panel="harici">
      <div className="satir"><h2>Harici aplikasyonlar</h2><Button icon={<RefreshCw />} onClick={al}>Yeniden denetle</Button></div>
      <p className="sessiz">Bilgisayarınızda kurulu programlar kendi penceresinde açılır. Dosyayı siz seçersiniz; başka parametre geçirilmez.</p>
      {hata && <div className="not hata" role="alert"><CircleAlert />{hata.neden}</div>}
      {not && <div className="not" role="status">{not}</div>}
      <div className="is-listesi">{liste.aplikasyonlar.map((h) => {
        const d = k.find((x) => x.kimlik === h.kimlik);
        return (
          <div className="is" key={h.kimlik} data-harici={h.kimlik} data-kurulu={d?.kurulu ?? false}>
            <div><strong>{h.ad}</strong> <span className="sessiz">{h.aciklama} · {h.lisans}</span><div className="sessiz">{d?.kurulu ? `Kurulu (${d.kaynak}): ${d.yol}` : 'Kurulu değil. Dağıtımınızın yazılım merkezinden veya Flatpak ile kurabilirsiniz.'}</div></div>
            <Button icon={<FolderOpen />} disabled={!d?.kurulu} onClick={() => ac(h.kimlik, h.ad, true)}>Dosya ile aç</Button>
            <Button type="primary" icon={<ExternalLink />} disabled={!d?.kurulu} onClick={() => ac(h.kimlik, h.ad, false)}>Aç</Button>
          </div>);
      })}</div>
      <p className="sessiz">Katalogdaki {paket} M ve G serisi paket Runner’ın function profili dışında olduğundan çalıştırılamaz ve aplikasyon listesinde yer almaz.</p>
    </div>
  );
}
