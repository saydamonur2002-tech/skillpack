import { getCurrentWindow } from '@tauri-apps/api/window';
import { Actions, type ITabRenderValues, Layout, Rect, type TabNode } from 'flexlayout-react';
import { Bot, Copy, Gauge, Globe, House, LayoutGrid, ListTodo, Maximize2, Mic, Minus, PanelRight, PictureInPicture2, Plug, Plus, Search, Square, X } from 'lucide-react';
import { ContextMenu, Menubar, Tooltip } from 'radix-ui';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import GridLayout, { useContainerWidth } from 'react-grid-layout';
import { type Dizin, dizinYukle } from '../baglanti/katalog';
import { suruyorMu } from '../baglanti/kosular';
import { kontrolEt, kosular, merkez, merkeziBaslat } from '../baglanti/merkez';
import { masaustundeMi } from '../baglanti/tasima';
import AppEkrani from '../bilesenler/AppEkrani';
import Tarayici, { tarayiciKapat } from '../bilesenler/calisma/Tarayici';
import { Bildirimler, Saat, SistemDurumu, Takvim } from '../bilesenler/widget/yerel';
import { HataSiniri } from '../ortak/HataSiniri';
import { KategoriSimgesi } from '../ortak/simge';
import { appAc, ekranEkle, ekranKaydir, ekranModeli, ekranSec, ekranSil, masa, modelDegisti, pencere, sekmeAc, sekmeSilindi, type SekmeTuru, type Widget, widgetSil, yuvaKoy } from './durum';
import { CEVIRI } from './ceviri';
import Pencereler, { pencereyiKapat } from './Pencereler';

const PANEL = {
  gorevler: lazy(() => import('../bilesenler/calisma/GorevYoneticisi')), harici: lazy(() => import('../bilesenler/calisma/HariciPanel')), baglanti: lazy(() => import('../bilesenler/calisma/BaglantiPaneli')),
  ev: lazy(() => import('../bilesenler/calisma/EvPaneli')), ses: lazy(() => import('../bilesenler/calisma/SesliKomut')), lisanslar: lazy(() => import('../bilesenler/calisma/Lisanslar')),
};
const HAL_ADI = { kontrol: 'Denetleniyor', eksik: 'Kurulum eksik', kapali: 'Merkez kapalı', baslatiliyor: 'Başlatılıyor', acik: 'Bağlı', kapaniyor: 'Kapanıyor' };

async function kapatIste() { if (kosular.al().some(suruyorMu)) pencere.koy({ tur: 'cikis' }); else await pencereyiKapat(); }
const widgetDegistir = () => masa.koy((m) => ({ ...m, widgetAcik: !m.widgetAcik }));
const ac = (t: SekmeTuru, ad: string) => () => { sekmeAc(t, ad); };

function SistemMenusu() {
  const Oge = ({ s: S, ad, kisa, sec, kapali }: { s: typeof X; ad: string; kisa?: string; sec: () => void; kapali?: boolean }) => <Menubar.Item disabled={kapali} onSelect={sec}><S />{ad}{kisa && <kbd>{kisa}</kbd>}</Menubar.Item>;
  const Menu = ({ ad, children }: { ad: string; children: React.ReactNode }) => <Menubar.Menu><Menubar.Trigger className="dugme">{ad}</Menubar.Trigger><Menubar.Portal><Menubar.Content className="menu" align="start" sideOffset={4}>{children}</Menubar.Content></Menubar.Portal></Menubar.Menu>;
  const { ekranlar, etkin } = masa.kullan();
  return (
    <Menubar.Root className="menu-cubugu" aria-label="Sistem menüsü">
      <Menu ad="Skillpack">
        <Oge s={Search} ad="Aplikasyonlar" kisa="Ctrl+K" sec={() => pencere.koy({ tur: 'katalog' })} />
        <Oge s={ListTodo} ad="Görev yöneticisi" kisa="Ctrl+J" sec={ac('gorevler', 'Görev yöneticisi')} />
        <Oge s={Plug} ad="Bağlantı ve izinler" sec={ac('baglanti', 'Bağlantı ve izinler')} />
        <Menubar.Separator className="ayrac" />
        <Oge s={Copy} ad="Açık kaynak lisansları" sec={ac('lisanslar', 'Lisanslar')} />
        <Oge s={Gauge} ad="Klavye kısayolları" sec={() => pencere.koy({ tur: 'kisayollar' })} />
        <Oge s={X} ad="Kapat" sec={() => void kapatIste()} />
      </Menu>
      <Menu ad="Görünüm">
        <Oge s={PanelRight} ad="Widget alanı" kisa="Ctrl+B" sec={widgetDegistir} />
        <Oge s={Plus} ad="Widget ekle" sec={() => pencere.koy({ tur: 'widget' })} />
        <Menubar.Separator className="ayrac" />
        <Oge s={Plus} ad="Yeni ekran" sec={ekranEkle} />
        <Oge s={X} ad="Bu ekranı sil" kapali={ekranlar.length < 2} sec={() => ekranSil(etkin)} />
      </Menu>
      <Menu ad="Bağlantılar">
        <Oge s={Globe} ad="Tarayıcı" kisa="Ctrl+T" sec={ac('tarayici', 'Tarayıcı')} />
        <Oge s={Bot} ad="Harici aplikasyonlar" sec={ac('harici', 'Harici aplikasyonlar')} />
        <Oge s={Mic} ad="Sesli komut" sec={ac('ses', 'Sesli komut')} />
        <Oge s={House} ad="Home Assistant" sec={ac('ev', 'Home Assistant')} />
      </Menu>
    </Menubar.Root>
  );
}

function BaslikCubugu() {
  const { ekranlar, etkin, widgetAcik } = masa.kullan();
  const m = merkez.kullan();
  const suren = kosular.kullan().filter(suruyorMu).length;
  const [buyuk, buyukKoy] = useState(false);
  const p = masaustundeMi() ? getCurrentWindow() : null;
  return (
    <header className="baslik">
      <SistemMenusu />
      <div className="ekranlar" role="tablist" aria-label="Ekranlar">{ekranlar.map((e) => <button type="button" role="tab" key={e.id} aria-selected={e.id === etkin} aria-label={`${e.ad}. ekran`} onClick={() => ekranSec(e.id)}>{e.ad}</button>)}</div>
      <div className="surukle" data-tauri-drag-region />
      <button type="button" className="dugme" data-hal={m.hal} onClick={ac('baglanti', 'Bağlantı ve izinler')}><Plug color={m.hal === 'acik' ? 'var(--iyi)' : 'var(--uyari)'} />{HAL_ADI[m.hal]}</button>
      <button type="button" className="dugme" aria-label={`Görev yöneticisi, ${suren} süren iş`} onClick={ac('gorevler', 'Görev yöneticisi')}><ListTodo />{suren > 0 && <span className="rozet">{suren}</span>}</button>
      <button type="button" className="dugme simge" aria-label="Sesli komut" onClick={ac('ses', 'Sesli komut')}><Mic /></button>
      <button type="button" className="dugme simge" aria-label="Widget alanı" data-secili={widgetAcik} onClick={widgetDegistir}><PanelRight /></button>
      {p && <div className="pencere-dugmeleri">
        <button type="button" aria-label="Küçült" onClick={() => void p.minimize()}><Minus /></button>
        <button type="button" aria-label={buyuk ? 'Geri al' : 'Büyüt'} onClick={async () => { await p.toggleMaximize(); buyukKoy(await p.isMaximized()); }}>{buyuk ? <Copy /> : <Square />}</button>
        <button type="button" className="kapat" aria-label="Kapat" onClick={() => void kapatIste()}><X /></button>
      </div>}
    </header>
  );
}

function Yuvalar({ dizin }: { dizin: Map<string, Dizin['aplikasyonlar'][number]> }) {
  const { yuvalar, etkin } = masa.kullan();
  const acik = new Set<string>();
  ekranModeli(etkin).visitNodes((n) => { if (n.getType() === 'tab') { const a = (n as TabNode).getConfig()?.app_id; if (a) acik.add(a); } });
  return (
    <nav className="yuvalar" aria-label="Aplikasyon yuvaları">
      <Tooltip.Provider delayDuration={300}>
        {yuvalar.map((id, i) => {
          const a = id ? dizin.get(id) : undefined;
          const ad = a ? a.ad : `${i + 1}. yuva boş`;
          return (
            <ContextMenu.Root key={i}>
              <Tooltip.Root>
                <Tooltip.Trigger asChild><ContextMenu.Trigger asChild>
                  <button type="button" className={`yuva ${a ? '' : 'bos'} ${id && acik.has(id) ? 'acik' : ''}`} data-yuva={i + 1} aria-label={ad} onClick={() => (a ? appAc(a.app_id, a.ad) : pencere.koy({ tur: 'katalog', yuva: i }))}>{a ? <KategoriSimgesi kategori={a.kategori} /> : <Plus />}</button>
                </ContextMenu.Trigger></Tooltip.Trigger>
                <Tooltip.Portal><Tooltip.Content className="ipucu" side="right" sideOffset={6}>{ad} <span className="sessiz">Alt+{(i + 1) % 10}</span></Tooltip.Content></Tooltip.Portal>
              </Tooltip.Root>
              <ContextMenu.Portal><ContextMenu.Content className="menu">
                <ContextMenu.Item onSelect={() => pencere.koy({ tur: 'katalog', yuva: i })}><LayoutGrid />{a ? 'Aplikasyonu değiştir' : 'Aplikasyon seç'}</ContextMenu.Item>
                <ContextMenu.Item disabled={!a} onSelect={() => yuvaKoy(i, null)}><X />Yuvayı boşalt</ContextMenu.Item>
              </ContextMenu.Content></ContextMenu.Portal>
            </ContextMenu.Root>);
        })}
      </Tooltip.Provider>
      <div className="bosluk" />
      <button type="button" className="yuva" aria-label="Bütün aplikasyonlar" onClick={() => pencere.koy({ tur: 'katalog' })}><LayoutGrid /></button>
    </nav>
  );
}

const SIMGELER = {
  close: <span className="kapat-simgesi"><X /></span>, closeTabset: <span className="kapat-simgesi"><X /></span>, closeFloatPopout: <span className="kapat-simgesi"><X /></span>,
  maximize: <Maximize2 />, restore: <Copy />, popoutFloat: <PictureInPicture2 />, more: <Plus />,
};

function CalismaAlani({ ekran }: { ekran: string }) {
  const model = ekranModeli(ekran);
  const [, yenile] = useState(0);
  const fabrika = useCallback((n: TabNode) => {
    const tur = n.getComponent() as SekmeTuru;
    const id = n.getId();
    if (tur === 'app') return <HataSiniri><AppEkrani app_id={n.getConfig().app_id} sekme={id} /></HataSiniri>;
    if (tur === 'tarayici') return <Tarayici sekme={id} />;
    const P = PANEL[tur] as React.ComponentType<{ sekme: string }> | undefined;
    return P ? <HataSiniri><Suspense fallback={null}><P sekme={id} /></Suspense></HataSiniri> : null;
  }, []);
  const kutu = useRef<HTMLDivElement>(null);
  /** Kitaplık yüzen pencereyi sekmenin tam üstüne aynı boyda açar; taşınabildiği görülsün diye küçültülüp ortaya alınır. */
  const yuzdur = (sekme: string) => queueMicrotask(() => {
    const yer = (model.getNodeById(sekme) as TabNode | undefined)?.getLayoutId();
    const { clientWidth: w, clientHeight: h } = kutu.current!;
    if (yer) model.doAction(Actions.moveFloat(yer, new Rect(Math.round(w * 0.18), Math.round(h * 0.12), Math.max(320, Math.round(w * 0.64)), Math.max(260, Math.round(h * 0.72)))));
  });
  let bos = true;
  model.visitNodes((n) => { if (n.getType() === 'tab') bos = false; });
  return (
    <main className="calisma izgara-zemin">
      <div ref={kutu} style={{ position: 'absolute', inset: 6 }}>
        <Layout model={model} factory={fabrika} icons={SIMGELER} supportsPopout={false} realtimeResize i18nTranslator={(k) => CEVIRI[k as keyof typeof CEVIRI] ?? k}
          onRenderTab={(n: TabNode, r: ITabRenderValues) => { r.content = <span title={n.getName()}>{n.getName()}</span>; }}
          onAction={(a) => {
            const kapanan = a.type === Actions.DELETE_TAB ? [String((a.data as any).node)] : [];
            if (a.type === Actions.DELETE_TABSET) (model.getNodeById(String((a.data as any).node))?.getChildren() ?? []).forEach((c) => kapanan.push(c.getId()));
            kapanan.forEach((id) => { tarayiciKapat(id); sekmeSilindi(id); });
            return a;
          }}
          onModelChange={(_, a) => { if (a.type === Actions.POPOUT_TAB) yuzdur(String((a.data as any).node)); modelDegisti(ekran); yenile((x) => x + 1); }}
          onTabSetPlaceHolder={() => <span />} />
      </div>
      {bos && <div className="karsilama izgara-zemin"><h1>Ne yapmak istiyorsunuz?</h1><p>Soldaki yuvalardan bir aplikasyon açın veya bütün listede arayın.</p><div className="sira"><button type="button" className="dugme" data-secili="true" onClick={() => pencere.koy({ tur: 'katalog' })}><Search />Aplikasyon ara <kbd>Ctrl+K</kbd></button><button type="button" className="dugme" onClick={ac('tarayici', 'Tarayıcı')}><Globe />Tarayıcı aç</button></div></div>}
    </main>
  );
}

const Ev = PANEL.ev;
const WIDGET_ADI = { saat: 'Saat', takvim: 'Takvim', sistem: 'Sistem durumu', bildirim: 'Bildirimler', ev: 'Home Assistant', app: 'Aplikasyon' };
function WidgetIcerigi({ w }: { w: Widget }) {
  if (w.tip === 'app') return <AppEkrani app_id={w.app_id!} sekme={w.id} kucuk />;
  if (w.tip === 'ev') return <Suspense fallback={null}><Ev kucuk /></Suspense>;
  const B = { saat: Saat, takvim: Takvim, sistem: SistemDurumu, bildirim: Bildirimler }[w.tip];
  return <B />;
}
function WidgetAlani() {
  const { widgetlar, yerlesim } = masa.kullan();
  const { width, containerRef, mounted } = useContainerWidth();
  return (
    <aside className="widget-alani izgara-zemin" aria-label="Widget alanı" ref={containerRef}>
      <header><span>Widget’lar</span><button type="button" className="dugme simge" aria-label="Widget ekle" onClick={() => pencere.koy({ tur: 'widget' })}><Plus /></button></header>
      {mounted && <GridLayout width={width} layout={yerlesim} gridConfig={{ cols: 4, rowHeight: 28, margin: [10, 10] }} dragConfig={{ handle: '.kart > header', cancel: 'button' }} onLayoutChange={(l) => masa.koy((m) => ({ ...m, yerlesim: l.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })) }))}>
        {widgetlar.map((w) => (
          <div key={w.id} data-widget-id={w.id}><section className="kart" aria-label={w.ad ?? WIDGET_ADI[w.tip]}><header><h3>{w.ad ?? WIDGET_ADI[w.tip]}</h3><button type="button" className="dugme simge kapat-dugmesi" aria-label={`${w.ad ?? WIDGET_ADI[w.tip]} widget’ını kaldır`} onClick={() => widgetSil(w.id)}><X /></button></header>
            <div className="govde"><HataSiniri><WidgetIcerigi w={w} /></HataSiniri></div></section></div>))}
      </GridLayout>}
    </aside>
  );
}

export default function Masaustu() {
  const { etkin, widgetAcik } = masa.kullan();
  const [dizin, dizinKoy] = useState<Map<string, Dizin['aplikasyonlar'][number]>>(new Map());
  useEffect(() => {
    dizinYukle().then((d) => dizinKoy(new Map(d.aplikasyonlar.map((a) => [a.app_id, a]))), () => {});
    void kontrolEt().then(() => { if (merkez.al().bilgi?.hazir && merkez.al().hal === 'kapali') void merkeziBaslat(); });
  }, []);
  useEffect(() => {
    const tus = (e: KeyboardEvent) => {
      const y = (f: () => void) => { e.preventDefault(); f(); };
      if (e.ctrlKey && e.altKey && e.key === 'ArrowRight') y(() => ekranKaydir(1));
      else if (e.ctrlKey && e.altKey && e.key === 'ArrowLeft') y(() => ekranKaydir(-1));
      else if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key === 'k') y(() => pencere.koy({ tur: 'katalog' }));
      else if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key === 'j') y(ac('gorevler', 'Görev yöneticisi'));
      else if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key === 't') y(ac('tarayici', 'Tarayıcı'));
      else if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key === 'b' && !(e.target as Element).closest?.('.ProseMirror')) y(widgetDegistir);
      else if (e.altKey && !e.ctrlKey && /^Digit\d$/.test(e.code)) y(() => { const i = (Number(e.code.slice(5)) + 9) % 10; const a = dizin.get(masa.al().yuvalar[i] ?? ''); if (a) appAc(a.app_id, a.ad); else pencere.koy({ tur: 'katalog', yuva: i }); });
    };
    const bas = () => { document.body.dataset.surukleniyor = '1'; };
    const bit = () => { delete document.body.dataset.surukleniyor; };
    addEventListener('keydown', tus); addEventListener('dragstart', bas); addEventListener('dragend', bit); addEventListener('drop', bit);
    return () => { removeEventListener('keydown', tus); removeEventListener('dragstart', bas); removeEventListener('dragend', bit); removeEventListener('drop', bit); };
  }, [dizin]);
  return (
    <div className={`masaustu ${widgetAcik ? 'widgetli' : ''}`}>
      <BaslikCubugu />
      <Yuvalar dizin={dizin} />
      <CalismaAlani key={etkin} ekran={etkin} />
      {widgetAcik && <WidgetAlani />}
      <Pencereler />
    </div>
  );
}
