import { Button, Input, Select } from 'antd';
import { CircleAlert, Info } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { type Dizin, dizinYukle } from '../baglanti/katalog';
import { suruyorMu } from '../baglanti/kosular';
import { kosular, kosuKomutu, onayla } from '../baglanti/merkez';
import { hataOl } from '../baglanti/tasima';
import { useApp } from '../bilesenler/AppEkrani';
import { izinAdi } from '../ortak/izinler';
import { sade } from '../ortak/harf';
import { Pencere } from '../ortak/Pencere';
import { KategoriSimgesi } from '../ortak/simge';
import { appAc, pencere, widgetEkle, yuvaKoy } from './durum';

const kapat = () => pencere.koy(null);
const TUR = { gorev: 'Görevler', sektor: 'Sektör aplikasyonları', beceri: 'Tekil beceriler' };

function Katalog({ yuva }: { yuva?: number }) {
  const [d, dKoy] = useState<Dizin>();
  const [hata, hataKoy] = useState<string>();
  const [q, qKoy] = useState('');
  const [tur, turKoy] = useState<'gorev' | 'sektor' | 'beceri'>('gorev');
  const [kat, katKoy] = useState<string>();
  const ara = useDeferredValue(sade(q.trim()));
  useEffect(() => { dizinYukle().then(dKoy, (e) => hataKoy(String(e))); }, []);
  const l = useMemo(() => (d?.aplikasyonlar ?? []).filter((a) => (ara ? true : a.tur === tur) && (!kat || a.kategori === kat) && ara.split(/\s+/).every((p) => sade(`${a.ad} ${a.aciklama} ${a.kategori} ${a.sektor ?? ''} ${a.app_id}`).includes(p)))
    .sort((a, b) => Number(sade(b.ad).startsWith(ara)) - Number(sade(a.ad).startsWith(ara))), [d, ara, tur, kat]);
  const sec = (id: string, ad: string) => { if (yuva !== undefined) yuvaKoy(yuva, id); else appAc(id, ad); kapat(); };
  return (
    <Pencere acik kapat={kapat} baslik={yuva !== undefined ? `${yuva + 1}. yuvaya aplikasyon seç` : 'Aplikasyonlar'} en={760}>
      <Input autoFocus aria-label="Aplikasyon ara" placeholder="Ad, konu veya sektör ara" value={q} onChange={(e) => qKoy(e.target.value)} onPressEnter={() => l[0] && sec(l[0].app_id, l[0].ad)} />
      <div className="satir">{(Object.keys(TUR) as (keyof typeof TUR)[]).map((t) => <button key={t} type="button" className="dugme" data-secili={!ara && t === tur} disabled={!!ara} onClick={() => turKoy(t)}>{TUR[t]}</button>)}
        <Select allowClear placeholder="Bütün kategoriler" style={{ minWidth: 220, marginLeft: 'auto' }} value={kat} onChange={katKoy} options={[...new Set((d?.aplikasyonlar ?? []).map((a) => a.kategori))].sort((a, b) => a.localeCompare(b, 'tr')).map((k) => ({ value: k, label: k }))} /></div>
      {hata && <p className="hata-metni">{hata}</p>}
      <span className="sessiz" role="status">{l.length} aplikasyon{l.length > 80 ? ', ilk 80 gösteriliyor' : ''}</span>
      <div className="app-listesi">{l.slice(0, 80).map((a) => <button type="button" className="app-satiri" key={a.app_id} data-app-id={a.app_id} onClick={() => sec(a.app_id, a.ad)}><KategoriSimgesi kategori={a.kategori} /><span>{a.ad}<small>{a.sektor ? `${a.sektor} · ` : ''}{a.aciklama || a.kategori}</small></span><small>{a.onay === 'acik_onay' ? 'onay ister' : ''}</small></button>)}</div>
    </Pencere>
  );
}

function Onay({ kosu_id }: { kosu_id: string }) {
  const k = kosular.kullan().find((x) => x.kosu_id === kosu_id);
  const [ad, adKoy] = useState('');
  const [hata, hataKoy] = useState<string>();
  const { y } = useApp(k?.app_id ?? 'gorev-1-1');
  useEffect(() => { if (!k || k.durum !== 'onay_gerekiyor') kapat(); }, [k]);
  if (!k || !y) return null;
  return (
    <Pencere acik kapat={kapat} baslik={`${y.app.ad}: onay`} aciklama="Bu iş, siz onaylayana kadar bekliyor. Girdiyi değiştirmek için reddedip yeniden çalıştırın." en={560}>
      <div>Çalışacak adımlar: {y.app.beceriler.map((b) => `${b.ad} ${b.surum}`).join(' → ')}</div>
      <div>Kullandığı izinler: {y.plan.baglanti.izinler.map(izinAdi).join(', ') || 'yok'}</div>
      {y.plan.yapmadiklari.length > 0 && <div className="not"><Info /><div>Onay yalnız veri hazırlama adımını kapsar; şu işlemler yapılmaz: {y.plan.yapmadiklari.join(', ')}</div></div>}
      <label className="alan"><span className="etiket">Onaylayan</span><Input value={ad} placeholder="Adınız" onChange={(e) => adKoy(e.target.value)} /><span className="yardim">Koşu kaydına yazılır.</span></label>
      {hata && <p className="hata-metni">{hata}</p>}
      <div className="satir" style={{ justifyContent: 'flex-end' }}>
        <Button danger onClick={() => { void kosuKomutu('reddet', kosu_id); kapat(); }}>Reddet</Button>
        <Button type="primary" disabled={!ad.trim()} onClick={() => onayla(kosu_id, ad.trim()).then(kapat, (e) => hataKoy(hataOl(e).neden))}>Onayla ve çalıştır</Button>
      </div>
    </Pencere>
  );
}

const WIDGETLAR = [['saat', 'Saat'], ['takvim', 'Takvim'], ['sistem', 'Sistem durumu'], ['bildirim', 'Bildirimler'], ['ev', 'Home Assistant']] as const;
function WidgetSec() {
  const [d, dKoy] = useState<Dizin>();
  useEffect(() => { dizinYukle().then(dKoy, () => {}); }, []);
  const l = d?.aplikasyonlar.filter((a) => a.ui_kind === 'widget' && a.tur === 'gorev') ?? [];
  return (
    <Pencere acik kapat={kapat} baslik="Widget ekle" en={560}>
      <h3>Yerel</h3><div className="satir">{WIDGETLAR.map(([tip, ad]) => <Button key={tip} onClick={() => { widgetEkle({ tip }); kapat(); }}>{ad}</Button>)}</div>
      <h3>Skillpack widget’ları</h3>
      <div className="app-listesi">{l.map((a) => <button type="button" className="app-satiri" key={a.app_id} onClick={() => { widgetEkle({ tip: 'app', app_id: a.app_id, ad: a.ad }); kapat(); }}><KategoriSimgesi kategori={a.kategori} /><span>{a.ad}<small>{a.aciklama}</small></span></button>)}</div>
    </Pencere>
  );
}

export const KISAYOLLAR: [string, string][] = [['Ctrl+K', 'Aplikasyon ara ve aç'], ['Alt+1 … Alt+0', 'Yuvadaki aplikasyonu aç'], ['Ctrl+Alt+← / →', 'Ekranlar arasında geç'], ['Ctrl+J', 'Görev yöneticisi'], ['Ctrl+T', 'Yeni tarayıcı sekmesi'], ['Ctrl+B', 'Widget alanını aç veya kapat'], ['Ctrl+M', 'Kod editöründe Tab tuşu odağı taşısın'], ['Shift+F10', 'Yuvada seçenekler menüsü']];
export default function Pencereler() {
  const p = pencere.kullan();
  const suren = kosular.kullan().filter(suruyorMu).length;
  if (!p) return null;
  if (p.tur === 'katalog') return <Katalog yuva={p.yuva} />;
  if (p.tur === 'onay') return <Onay kosu_id={p.kosu_id} />;
  if (p.tur === 'widget') return <WidgetSec />;
  if (p.tur === 'kisayollar') return <Pencere acik kapat={kapat} baslik="Klavye kısayolları" en={460}><table className="tablo"><tbody>{KISAYOLLAR.map(([t, a]) => <tr key={t}><th scope="row">{t}</th><td>{a}</td></tr>)}</tbody></table></Pencere>;
  return (
    <Pencere acik kapat={kapat} baslik="Süren işler var" en={460}>
      <div className="not uyari"><CircleAlert /><div>{suren} iş sürüyor. Kapatırsanız kontrol noktasından bir sonraki açılışta sürer; gizli girdi taşıyan işler sürdürülemez.</div></div>
      <div className="satir" style={{ justifyContent: 'flex-end' }}><Button onClick={kapat}>Vazgeç</Button><Button danger onClick={() => void pencereyiKapat()}>Yine de kapat</Button></div>
    </Pencere>
  );
}
export async function pencereyiKapat() { const { getCurrentWindow } = await import('@tauri-apps/api/window'); await getCurrentWindow().close(); }
