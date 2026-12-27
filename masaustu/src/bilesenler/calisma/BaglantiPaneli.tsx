import { Button, Checkbox } from 'antd';
import { CircleAlert, CircleCheck, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dizinYukle } from '../../baglanti/katalog';
import { suruyorMu } from '../../baglanti/kosular';
import { izinSecimi, kontrolEt, kosular, merkez, merkeziDurdur, yenidenBaslat } from '../../baglanti/merkez';
import { sakla } from '../../ortak/depo';
import { IZIN } from '../../ortak/izinler';

const HAL = { kontrol: 'Denetleniyor', eksik: 'Kurulum eksik', kapali: 'Kapalı', baslatiliyor: 'Başlatılıyor', acik: 'Bağlı', kapaniyor: 'Süren işler bitince kapanacak' };
export default function BaglantiPaneli() {
  const m = merkez.kullan();
  const secim = izinSecimi.kullan();
  const suren = kosular.kullan().filter(suruyorMu).length;
  const [ozet, ozetKoy] = useState<string>();
  useEffect(() => { dizinYukle().then((d) => ozetKoy(d.kayit_sha256), () => {}); }, []);
  const degisti = m.hal === 'acik' && [...secim].sort().join() !== m.verilen.join();
  const sec = (l: string[]) => { izinSecimi.koy(l); sakla('izinler', l); };
  const b = m.bilgi;
  return (
    <div className="app-govde" data-panel="baglanti" data-hal={m.hal}>
      <div className="satir"><h2>Bağlantı ve izinler</h2><span className="durum">{m.hal === 'acik' ? <CircleCheck color="var(--iyi)" /> : <CircleAlert color="var(--uyari)" />}{HAL[m.hal]}</span></div>
      {b && b.eksikler.length > 0 && <div className="not uyari"><TriangleAlert /><div>Aplikasyonları çalıştırmak için kurulumu tamamlayın:
        <ul>{b.eksikler.map((e) => <li key={e.kod} className="secilir">{e.neden}</li>)}</ul>
        {b.eksikler.some((e) => e.kod === 'DEPO_YOK' || e.kod === 'RUNNER_YOK') && <>Geliştirme deposuna bağlanmak için ayar dosyası: <span className="secilir">{b.ayar_dosyasi}</span><pre className="metin-cikti">{'{ "depo": "/…/skillpack", "runner": "/…/skillpack-factory/chain", "python": "/…/python", "node": "/…/node" }'}</pre></>}</div></div>}
      {m.hata && !b?.eksikler.length && <div className="not hata"><CircleAlert /><div>{m.hata.neden}<div className="sessiz">{m.hata.kod}</div></div></div>}
      {b?.kayit_sha256 && ozet && b.kayit_sha256 !== ozet && <div className="not uyari"><TriangleAlert />Bağlı deponun aplikasyon kaydı bu arayüzün paketlediği katalogdan farklı. Ekranlar eski tanımı gösterebilir; arayüzü yeniden derleyin.</div>}
      <section className="bolum"><h3>Merkeze verilecek izinler</h3>
        <Checkbox.Group value={secim} onChange={(v) => sec(v as string[])} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 8 }}
          options={Object.entries(IZIN).map(([value, [ad, acik]]) => ({ value, label: <span>{ad} <span className="sessiz">{acik}</span></span> }))} />
        <p className="sessiz">Merkez yalnız burada seçilen izinlerle başlar; çalışan bir merkezin izni sonradan yükseltilemez.</p></section>
      <div className="satir">
        <Button type="primary" disabled={!b?.hazir || ['baslatiliyor', 'kapaniyor'].includes(m.hal)} onClick={yenidenBaslat}>{m.hal === 'acik' ? (degisti ? 'İzinleri uygula' : 'Yeniden başlat') : 'Merkezi başlat'}</Button>
        {m.hal === 'acik' && <Button onClick={() => merkeziDurdur(false)}>Merkezi kapat</Button>}
        <Button icon={<RefreshCw />} onClick={kontrolEt}>Yeniden denetle</Button>
        {m.hal === 'acik' && suren > 0 && <span className="sessiz">{suren} süren iş bitmeden merkez kapanmaz.</span>}
      </div>
      {b && <p className="sessiz secilir">Depo: {b.depo ?? 'yok'} · Runner: {b.runner ?? 'yok'}</p>}
      {m.gunluk.length > 0 && <details><summary>Merkez günlüğü</summary><pre className="metin-cikti">{m.gunluk.join('\n')}</pre></details>}
    </div>
  );
}
