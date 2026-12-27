import { Button } from 'antd';
import { Pause, Play, ShieldQuestion, Square } from 'lucide-react';
import { suruyorMu } from '../../baglanti/kosular';
import { bitenleriTemizle, kosuKomutu, kosular, merkez } from '../../baglanti/merkez';
import { appAc, pencere } from '../../masaustu/durum';
import { DurumRozeti } from '../../ortak/simge';
import { useAdlar } from '../widget/yerel';

export default function GorevYoneticisi() {
  const l = kosular.kullan();
  const m = merkez.kullan();
  const adlar = useAdlar();
  const suren = l.filter(suruyorMu);
  return (
    <div className="app-govde" data-panel="gorevler">
      <div className="satir"><h2>Görev yöneticisi</h2><span className="sessiz">{suren.length} süren, {l.length - suren.length} biten</span>{l.length > suren.length && <Button size="small" onClick={bitenleriTemizle}>Bitenleri temizle</Button>}</div>
      {!l.length && <p className="sessiz">{m.hal === 'acik' ? 'Bu oturumda çalıştırılan iş yok.' : 'Merkez bağlı değil.'}</p>}
      <div className="is-listesi">{l.map((k) => (
        <div className="is" key={k.kosu_id} data-kosu={k.kosu_id} data-durum={k.durum}>
          <div><button type="button" className="dugme" style={{ padding: 0, height: 'auto' }} onClick={() => appAc(k.app_id, adlar.get(k.app_id) ?? k.app_id)}>{adlar.get(k.app_id) ?? k.app_id}</button>
            <div className="sessiz">{new Date(k.zaman).toLocaleTimeString('tr')}{k.adim !== null ? ` · adım: ${k.adim}` : ''}{k.makine_durumu ? ` · ${k.makine_durumu}` : ''}{k.kurtarildi ? ' · önceki oturumdan sürdürüldü' : ''}{k.ornek ? ' · örnek girdi' : ''}{k.hata ? ` · ${k.hata.kod}` : ''}</div></div>
          <DurumRozeti durum={k.durum} />
          <div className="satir">
            {k.durum === 'onay_gerekiyor' && <Button size="small" type="primary" icon={<ShieldQuestion />} onClick={() => pencere.koy({ tur: 'onay', kosu_id: k.kosu_id })}>İncele</Button>}
            {k.durum === 'calisiyor' && <Button size="small" icon={<Pause />} aria-label="Durdur" onClick={() => kosuKomutu('durdur', k.kosu_id)} />}
            {k.durum === 'bekliyor' && k.makine_durumu?.includes('durdur') && <Button size="small" icon={<Play />} aria-label="Devam et" onClick={() => kosuKomutu('devam', k.kosu_id)} />}
            {suruyorMu(k) && <Button size="small" icon={<Square />} onClick={() => kosuKomutu('iptal', k.kosu_id)}>İptal</Button>}
          </div>
        </div>))}</div>
    </div>
  );
}
