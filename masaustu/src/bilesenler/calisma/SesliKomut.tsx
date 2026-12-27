/** Sesli komut: ses "Sesli cihaz kontrolü" (gorev-14-9) aplikasyonuna gider; tanınan komut kullanıcı onayıyla uygulanır. */
import { Button } from 'antd';
import { CircleAlert, FileAudio, Mic, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { appYukle } from '../../baglanti/katalog';
import { suruyorMu } from '../../baglanti/kosular';
import { appBaslat, kosuKomutu, kosular, merkez } from '../../baglanti/merkez';
import { ekranKaydir, pencere, sekmeAc } from '../../masaustu/durum';
import { baytBase64 } from '../../ortak/bayt';
import { DurumRozeti } from '../../ortak/simge';
import { HataNotu } from '../AppEkrani';
import yollar from './ses-yollari.json';

const HIZ = 16000;
const EN_COK_ORNEK = 24000; // becerinin sınırı: 1,5 saniye
const UYGULA: Record<string, () => void> = {
  katalog: () => pencere.koy({ tur: 'katalog' }), gorevler: () => sekmeAc('gorevler', 'Görev yöneticisi'), tarayici: () => sekmeAc('tarayici', 'Tarayıcı'), sonraki_ekran: () => ekranKaydir(1),
  iptal: () => kosular.al().filter(suruyorMu).forEach((k) => void kosuKomutu('iptal', k.kosu_id)),
};
/** Kayıt biçimini becerinin istediği 16 kHz tek kanal 16 bit PCM'e çevirir. */
async function pcmYap(veri: ArrayBuffer): Promise<Uint8Array> {
  const c = new OfflineAudioContext(1, EN_COK_ORNEK, HIZ);
  const ham = await c.decodeAudioData(veri);
  const k = c.createBufferSource();
  k.buffer = ham;
  k.connect(c.destination);
  k.start();
  const s = (await c.startRendering()).getChannelData(0).subarray(0, Math.min(EN_COK_ORNEK, Math.ceil(ham.duration * HIZ)));
  const d = new DataView(new ArrayBuffer(s.length * 2));
  s.forEach((x, i) => d.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(x * 32767))), true));
  return new Uint8Array(d.buffer);
}

export default function SesliKomut({ sekme }: { sekme: string }) {
  const [hata, hataKoy] = useState<string>();
  const [kayit, kayitKoy] = useState(false);
  const dosya = useRef<HTMLInputElement>(null);
  const m = merkez.kullan();
  const son = kosular.kullan().find((k) => k.sekme === sekme);
  const mikrofon = !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;
  const izinVar = m.hal === 'acik' && m.verilen.includes('saglik_verisi');
  const gonder = async (b: ArrayBuffer) => {
    hataKoy(undefined);
    try {
      await appYukle('gorev-14-9');
      await appBaslat('gorev-14-9', { pcm_base64: baytBase64(await pcmYap(b)), default_route: yollar.varsayilan, routes: yollar.yollar.map(({ route, keywords }) => ({ route, keywords })) }, sekme, false);
    } catch (e) { hataKoy(`Ses okunamadı: ${(e as Error).message || 'desteklenmeyen biçim'}`); }
  };
  const dinle = async () => {
    try {
      const akis = await navigator.mediaDevices.getUserMedia({ audio: true });
      const k = new MediaRecorder(akis);
      const p: Blob[] = [];
      k.ondataavailable = (e) => p.push(e.data);
      k.onstop = async () => { akis.getTracks().forEach((t) => t.stop()); kayitKoy(false); await gonder(await new Blob(p).arrayBuffer()); };
      kayitKoy(true); k.start(); setTimeout(() => k.stop(), 1500);
    } catch (e) { kayitKoy(false); hataKoy(`Mikrofon açılamadı: ${(e as Error).message}`); }
  };
  const c = son?.ciktilar as { text: string; route: string } | null | undefined;
  const yol = yollar.yollar.find((y) => y.route === c?.route);
  return (
    <div className="app-govde" data-panel="ses">
      <h2>Sesli komut</h2>
      <p className="sessiz">En çok 1,5 saniyelik İngilizce komut tanınır. Ses bu bilgisayarda işlenir; tanınan komut siz onaylamadan uygulanmaz.</p>
      {!izinVar && <div className="not uyari"><TriangleAlert /><div>{m.hal !== 'acik' ? 'Merkez bağlı değil.' : 'Bu görev katalogda “Sağlık verisi” izni istiyor; verilmedi.'} <Button size="small" onClick={() => sekmeAc('baglanti', 'Bağlantı ve izinler')}>Bağlantı ve izinler</Button></div></div>}
      <div className="satir">
        <Button type="primary" icon={<Mic />} disabled={!izinVar || !mikrofon || kayit} onClick={dinle}>{kayit ? 'Dinleniyor' : 'Dinle'}</Button>
        <input ref={dosya} id="ses-dosyasi" type="file" accept="audio/*,.wav" hidden onChange={async (e) => { const d = e.target.files?.[0]; e.target.value = ''; if (d) await gonder(await d.arrayBuffer()); }} />
        <Button icon={<FileAudio />} disabled={!izinVar} onClick={() => dosya.current?.click()}>Ses dosyası seç</Button>
        {!mikrofon && <span className="sessiz">Bu web görünümü mikrofon kaydını desteklemiyor.</span>}
      </div>
      {hata && <div className="not hata"><CircleAlert />{hata}</div>}
      {son && <DurumRozeti durum={son.durum} />}
      {son?.durum === 'onay_gerekiyor' && <div><Button onClick={() => pencere.koy({ tur: 'onay', kosu_id: son.kosu_id })}>İncele ve onayla</Button></div>}
      {son && <HataNotu kosu={son} />}
      {c && <div className="not"><div>Duyulan: <strong>{c.text || '(sözcük yok)'}</strong><br />{yol ? <>Komut: {yol.ad} <Button size="small" type="primary" onClick={UYGULA[yol.route]}>Uygula</Button></> : 'Tanımlı bir komutla eşleşmedi.'}</div></div>}
      <div><h3>Tanımlı komutlar</h3><ul className="sessiz">{yollar.yollar.map((y) => <li key={y.route}>{y.ad}: {y.keywords.join(', ')}</li>)}</ul></div>
    </div>
  );
}
