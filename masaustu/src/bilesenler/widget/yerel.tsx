/** Skillpack'e bağlı olmayan yerel widget'lar: bu bilgisayarın saati, takvimi ve /proc verisi. */
import { Button, Calendar } from 'antd';
import { useEffect, useState } from 'react';
import { suruyorMu } from '../../baglanti/kosular';
import { bitenleriTemizle, kosular } from '../../baglanti/merkez';
import { dizinYukle } from '../../baglanti/katalog';
import { cagir, type Hata, hataOl } from '../../baglanti/tasima';
import { DurumRozeti } from '../../ortak/simge';

export function Saat() {
  const [t, tKoy] = useState(() => new Date());
  useEffect(() => { const z = setInterval(() => tKoy(new Date()), 1000); return () => clearInterval(z); }, []);
  return <div><div className="saat">{t.toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' })}</div><div className="sessiz">{t.toLocaleDateString('tr', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div></div>;
}
export const Takvim = () => <Calendar fullscreen={false} />;

interface Sistem { islemci_mesgul: number; islemci_toplam: number; bellek_toplam_kib: number; bellek_bos_kib: number; acik_kalma_sn: number; yuk_1dk: number }
export function SistemDurumu() {
  const [s, sKoy] = useState<{ once?: Sistem; simdi: Sistem }>();
  const [hata, hataKoy] = useState<Hata>();
  useEffect(() => {
    let c = true;
    const al = () => cagir<Sistem>('sistem_durumu').then((v) => { if (c) sKoy((e) => ({ once: e?.simdi, simdi: v })); }, (e) => { if (c) { hataKoy(hataOl(e)); clearInterval(z); } });
    const z = setInterval(al, 3000);
    al();
    return () => { c = false; clearInterval(z); };
  }, []);
  if (hata) return <p className="sessiz">{hata.neden}</p>;
  if (!s) return <p className="sessiz">Okunuyor</p>;
  const { once, simdi: v } = s;
  const islemci = once && v.islemci_toplam > once.islemci_toplam ? ((v.islemci_mesgul - once.islemci_mesgul) / (v.islemci_toplam - once.islemci_toplam)) * 100 : null;
  const bellek = (1 - v.bellek_bos_kib / v.bellek_toplam_kib) * 100;
  const Olcer = ({ ad, y, ek }: { ad: string; y: number | null; ek?: string }) => <div className="olcer"><div className="satir" style={{ justifyContent: 'space-between' }}><span>{ad}</span><span className="sessiz">{y === null ? 'ölçülüyor' : `%${y.toFixed(0)}`}{ek}</span></div><div className="cubuk" role="meter" aria-label={ad} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(y ?? 0)}><i style={{ width: `${y ?? 0}%` }} /></div></div>;
  return <div className="bolum"><Olcer ad="İşlemci" y={islemci} /><Olcer ad="Bellek" y={bellek} ek={` / ${(v.bellek_toplam_kib / 1048576).toFixed(1)} GB`} /><span className="sessiz">Açık: {Math.floor(v.acik_kalma_sn / 3600)} sa {Math.floor((v.acik_kalma_sn % 3600) / 60)} dk · yük {v.yuk_1dk.toFixed(2)}</span></div>;
}

export function useAdlar() {
  const [a, aKoy] = useState<Map<string, string>>(new Map());
  useEffect(() => { dizinYukle().then((d) => aKoy(new Map(d.aplikasyonlar.map((x) => [x.app_id, x.ad]))), () => {}); }, []);
  return a;
}
export function Bildirimler() {
  const l = kosular.kullan();
  const adlar = useAdlar();
  if (!l.length) return <p className="sessiz">Çalıştırdığınız işlerin sonucu burada görünür.</p>;
  return <div className="bolum" style={{ gap: 6 }}>{l.slice(0, 8).map((k) => <div key={k.kosu_id} className="satir" style={{ justifyContent: 'space-between' }}><span>{adlar.get(k.app_id) ?? k.app_id}</span><DurumRozeti durum={k.durum} /></div>)}{l.some((k) => !suruyorMu(k)) && <div><Button size="small" onClick={bitenleriTemizle}>Bitenleri temizle</Button></div>}</div>;
}
