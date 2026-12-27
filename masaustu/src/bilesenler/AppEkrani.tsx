/** Her aplikasyonun ortak ekranı. Ne göstereceğini arayüz planı söyler; aplikasyona özel ekran kodu yoktur. */
import { type ControlProps, type JsonSchema, type LayoutProps, rankWith, type UISchemaElement } from '@jsonforms/core';
import { JsonForms, JsonFormsDispatch, withJsonFormsControlProps, withJsonFormsLayoutProps } from '@jsonforms/react';
import { Button, Segmented, Spin } from 'antd';
import { CircleAlert, FlaskConical, Info, Pin, Play, ShieldQuestion, Square, TriangleAlert } from 'lucide-react';
import { createContext, type ReactNode, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { appYukle, ornekYukle, type Yuklenen } from '../baglanti/katalog';
import { type Kosu, suruyorMu } from '../baglanti/kosular';
import { appBaslat, kosuKomutu, kosular, merkez } from '../baglanti/merkez';
import type { ArayuzPlani, Sema } from '../esleyici/turler';
import { oturumlar, pencere, sekmeAc, widgetEkle } from '../masaustu/durum';
import { baslangicGirdisi, dogrula } from '../ortak/dogrula';
import { etiket } from '../ortak/etiket';
import { izinAdi } from '../ortak/izinler';
import { DurumRozeti } from '../ortak/simge';
import { HataSiniri } from '../ortak/HataSiniri';
import { CIKTI, CIKTI_ADI, GIRDI, OZEL } from './kayit';

/** Veri tek yerde (Ekran) durur. JSON Forms yalnız şemadan düzen kurar; kendi gecikmeli veri kopyası kullanılsaydı hızlı yazımda harf kaybolurdu. */
interface FormBaglami { hatalar: Record<string, string>; veri: Record<string, any>; koy: (alan: string, v: unknown) => void; on: string; aciklamalar: Record<string, string> }
const Form = createContext<FormBaglami>({ hatalar: {}, veri: {}, koy: () => {}, on: '', aciklamalar: {} });

const Alan = withJsonFormsControlProps(({ path, schema, uischema }: ControlProps) => {
  const { hatalar, veri, koy, on, aciklamalar } = useContext(Form);
  const o = uischema.options as { bilesen: string; hassas: boolean; tablo?: string };
  const B = GIRDI[o.bilesen];
  const id = `${on}-${path}`;
  const hata = hatalar[path];
  const yardim = aciklamalar[path];
  return (
    <div className="alan" data-alan={path} data-bilesen={o.bilesen}>
      <label htmlFor={id}>{etiket(path)}<code>{path}</code></label>
      <Suspense fallback={<Spin size="small" />}>
        <B alan={path} id={id} sema={schema as Sema} deger={veri[path]} koy={(v) => koy(path, v)} hassas={o.hassas} hatali={!!hata} sutunlar={(o.tablo ? veri[o.tablo]?.columns ?? [] : []).filter(Boolean)} />
      </Suspense>
      {yardim && <span className="yardim">{yardim}</span>}
      {hata && <span className="hata" role="alert">{hata}</span>}
    </div>
  );
});
const Yerlesim = withJsonFormsLayoutProps(({ uischema, schema, path, enabled, renderers, cells }: LayoutProps) => (
  <section className={`bolum ${uischema.options?.sinif ?? ''}`} style={uischema.options?.kok ? { display: 'contents' } : undefined}>
    {(uischema as any).elements.map((e: UISchemaElement, i: number) => <JsonFormsDispatch key={i} uischema={e} schema={schema} path={path} enabled={enabled} renderers={renderers} cells={cells} />)}
  </section>
));
const CIZERLER = [{ tester: rankWith(1, (u) => u.type === 'Control'), renderer: Alan }, { tester: rankWith(1, (u) => u.type === 'VerticalLayout'), renderer: Yerlesim }];
const HUCRELER: never[] = [];

/** Ayar sütunu + geniş çalışma alanı düzeni, yalnız iki tür girdi birlikteyse anlamlıdır. */
const ikiBolmeli = (p: ArayuzPlani) => p.yerlesim === 'calisma_alani' && p.girdiler.some((g) => g.genis) && p.girdiler.some((g) => !g.genis);
/** Arayüz planı → JSON Forms ekran şeması. */
export function formSemasi(plan: ArayuzPlani): UISchemaElement {
  const kontrol = (g: ArayuzPlani['girdiler'][number]) => ({ type: 'Control', scope: `#/properties/${g.alan}`, options: { bilesen: g.bilesen, hassas: g.hassas, tablo: g.tablo } });
  const grup = (genis: boolean) => ({ type: 'VerticalLayout', options: { sinif: genis ? 'form-genis' : 'form-dar' }, elements: plan.girdiler.filter((g) => g.genis === genis).map(kontrol) });
  return (ikiBolmeli(plan) ? { type: 'VerticalLayout', options: { kok: true }, elements: [grup(false), grup(true)] }
    : { type: 'VerticalLayout', options: { sinif: 'form-tum' }, elements: [...plan.girdiler].sort((a, b) => Number(b.genis) - Number(a.genis)).map(kontrol) }) as unknown as UISchemaElement;
}

function Gorunum({ gorunumler, alan, deger, sema, tumu, girdi, baslikli = true }: { gorunumler: string[]; alan: string; deger: any; sema: Sema; tumu: Record<string, any>; girdi: Record<string, any>; baslikli?: boolean }) {
  const [g, gKoy] = useState(gorunumler[0]);
  const B = CIKTI[g] ?? CIKTI.json;
  const adlar = [...new Map(gorunumler.map((x) => [CIKTI_ADI[x], x])).entries()];
  return (
    <div className="alan" data-cikti={alan} data-gorunum={g}>
      {(baslikli || adlar.length > 1) && <div className="satir"><span className="etiket">{alan === '*' ? 'Konum' : etiket(alan)}</span>{adlar.length > 1 && <Segmented size="small" value={g} onChange={(v) => gKoy(String(v))} options={adlar.map(([label, value]) => ({ label, value }))} />}</div>}
      <HataSiniri key={g}><Suspense fallback={<Spin size="small" />}><B alan={alan} deger={deger} sema={sema} tumu={tumu} girdi={girdi} /></Suspense></HataSiniri>
    </div>
  );
}

const KOD_ACIKLAMA: Record<string, string> = {
  IZIN_YOK: 'Merkeze gereken izin verilmedi. Bağlantı ve izinler ekranından verip merkezi yeniden başlatın.', ZAMAN_ASIMI: 'İşlem süre sınırını aştı.', GIRDI_GECERSIZ: 'Merkez girdiyi kabul etmedi.', REDDEDILDI: 'İşlem onaylanmadı.',
};
export function HataNotu({ kosu }: { kosu: Kosu }) {
  if (!kosu.hata) return null;
  return <div className="not hata" role="alert"><CircleAlert /><div>{KOD_ACIKLAMA[kosu.hata.kod] ?? 'Aplikasyon bu girdiyle tamamlanamadı.'}<div className="sessiz secilir">{kosu.hata.kod} · {kosu.hata.yer}{kosu.hata.neden ? ` · ${kosu.hata.neden}` : ''}</div></div></div>;
}

export function Sonuc({ kosu, y, girdi }: { kosu: Kosu; y: Yuklenen; girdi: Record<string, any> }) {
  const { app, plan } = y;
  const [acik, acikKoy] = useState(false);
  if (kosu.durum !== 'tamamlandi') return <HataNotu kosu={kosu} />;
  if (!kosu.ciktilar) return <p className="sessiz">{kosu.gizli ? 'Gizli çıktı bellekte tutulmuyor.' : 'Bu koşunun çıktısı yok.'}</p>;
  const c = kosu.ciktilar as Record<string, any>;
  if (kosu.gizli && !acik) return <div className="not uyari"><TriangleAlert /><div>Çıktı gizli olarak işaretli. <Button size="small" onClick={() => acikKoy(true)}>Göster</Button></div></div>;
  // Planın ana görünümü önce, tekil değerler yan yana en sonda.
  const sira = [...plan.ciktilar].sort((a, b) => Number(b.alan === plan.ana?.alan) - Number(a.alan === plan.ana?.alan));
  const deger = sira.filter((e) => e.gorunumler[0] === 'deger');
  return (
    <>
      {kosu.ornek && <div className="not"><FlaskConical /><div>Bu sonuç örnek girdiyle üretildi. İşlem gerçekten çalıştı, ancak veri size ait değil.</div></div>}
      {sira.filter((e) => e.gorunumler[0] !== 'deger').map((e) => <Gorunum key={e.alan} gorunumler={e.gorunumler} alan={e.alan} deger={e.alan === '*' ? c : c[e.alan]} sema={app.cikti_semasi.properties[e.alan] ?? {}} tumu={c} girdi={girdi} />)}
      {deger.length > 0 && <div className="satir" data-cikti="degerler">{deger.map((e) => { const B = CIKTI.deger; return <Suspense key={e.alan} fallback={null}><B alan={e.alan} deger={c[e.alan]} sema={{}} tumu={c} girdi={girdi} /></Suspense>; })}</div>}
    </>
  );
}

export function useApp(app_id: string) {
  const [y, yKoy] = useState<Yuklenen>();
  const [hata, hataKoy] = useState<string>();
  useEffect(() => { let c = true; appYukle(app_id).then((v) => c && yKoy(v), (e) => c && hataKoy(String(e.message ?? e))); return () => { c = false; }; }, [app_id]);
  return { y, hata };
}

export default function AppEkrani({ app_id, sekme, kucuk }: { app_id: string; sekme: string; kucuk?: boolean }) {
  const { y, hata } = useApp(app_id);
  if (hata) return <div className="app-govde"><div className="not hata"><CircleAlert />Aplikasyon tanımı yüklenemedi: {hata}</div></div>;
  if (!y) return <div className="app-govde"><Spin /></div>;
  if (y.plan.ozel && kucuk) { const O = OZEL[y.plan.ozel]; return <Suspense fallback={<Spin />}><O sekme={sekme} /></Suspense>; }
  return <Ekran y={y} sekme={sekme} kucuk={kucuk} />;
}

function Ekran({ y, sekme, kucuk }: { y: Yuklenen; sekme: string; kucuk?: boolean }) {
  const { app, plan } = y;
  const o = oturumlar.get(sekme);
  const [veri, veriKoy] = useState<Record<string, any>>(() => o?.girdi ?? baslangicGirdisi(app.girdi_semasi));
  const [ornek, ornekKoy] = useState(o?.ornek ?? false);
  const [denendi, denendiKoy] = useState(false);
  const [ornekVar, ornekVarKoy] = useState<Record<string, unknown> | null>(null);
  const m = merkez.kullan();
  const benim = kosular.kullan().filter((k) => k.sekme === sekme);
  const son: Kosu | undefined = benim[0];
  const gonderilen = useRef(new Map<string, Record<string, any>>());
  const uischema = useMemo(() => formSemasi(plan), [plan]);
  const hatalar = useMemo(() => (denendi ? dogrula(app.girdi_semasi, veri) : {}), [denendi, veri, app]);
  const eksikIzin = plan.baglanti.izinler.filter((i) => !m.verilen.includes(i));
  const on = useMemo(() => sekme.replace(/\W/g, ''), [sekme]);
  useEffect(() => { oturumlar.set(sekme, { girdi: veri, ornek }); }, [sekme, veri, ornek]);
  useEffect(() => { ornekYukle(app.app_id).then(ornekVarKoy, () => ornekVarKoy(null)); }, [app]);

  /** Tanımsız değer alanı siler. Örnek girdi değiştirildiği anda sonuç artık örnek sayılmaz. */
  const alanKoy = useCallback((alan: string, v: unknown) => {
    veriKoy((e) => { if (e[alan] === v) return e; const y = { ...e }; if (v === undefined) delete y[alan]; else y[alan] = v; return y; });
    ornekKoy(false);
  }, []);
  const calistir = async () => {
    denendiKoy(true);
    if (Object.keys(dogrula(app.girdi_semasi, veri)).length) return;
    const id = await appBaslat(app.app_id, veri, sekme, ornek);
    if (!plan.girdiler.some((g) => g.hassas)) gonderilen.current.set(id, veri);
  };
  const surer = !!son && suruyorMu(son);
  const engel = m.hal !== 'acik' ? 'Merkez bağlı değil' : eksikIzin.length ? `İzin gerekli: ${eksikIzin.map(izinAdi).join(', ')}` : null;
  const anaGirdi = plan.ana?.kaynak === 'girdi' && !['ortak_tablo', 'kayit_tablosu', 'matris', 'metin', 'kod', 'dosya', 'belge'].includes(plan.ana.gorunum) ? plan.ana : null;
  const hataSayisi = Object.keys(hatalar).length;

  const sonuclar: ReactNode = !son ? <p className="sessiz">Henüz çalıştırılmadı. Sonuç, merkez işlemi tamamlayınca burada görünür.</p>
    : plan.yerlesim === 'konsol' ? <div className="konsol">{benim.slice(0, 20).map((k) => <article key={k.kosu_id}><DurumRozeti durum={k.durum} /><Sonuc kosu={k} y={y} girdi={gonderilen.current.get(k.kosu_id) ?? {}} /></article>)}</div>
      : <Sonuc key={son.kosu_id} kosu={son} y={y} girdi={gonderilen.current.get(son.kosu_id) ?? {}} />;

  return (
    <div className="app" data-app={app.app_id} data-sablon={plan.sablon.uygulanan} data-durum={son?.durum ?? 'yok'} data-kosu={son?.kosu_id}>
      <div className="app-baslik">
        {!kucuk && <h2>{app.ad}</h2>}
        {son && <DurumRozeti durum={son.durum} />}
        {son && surer && son.adim !== null && <span className="sessiz">adım: {son.adim}{son.deneme > 1 ? `, ${son.deneme}. deneme` : ''}</span>}
        <span className="esnek" />
        {son?.durum === 'onay_gerekiyor' && <Button type="primary" icon={<ShieldQuestion />} onClick={() => pencere.koy({ tur: 'onay', kosu_id: son.kosu_id })}>İncele ve onayla</Button>}
        {surer && <Button icon={<Square />} onClick={() => kosuKomutu('iptal', son.kosu_id)}>İptal et</Button>}
        {ornekVar && !surer && <Button icon={<FlaskConical />} onClick={() => { veriKoy(ornekVar); ornekKoy(true); }}>Örnek girdi</Button>}
        {!kucuk && plan.yerlesim === 'widget' && <Button icon={<Pin />} aria-label="Widget alanına ekle" title="Widget alanına ekle" onClick={() => widgetEkle({ tip: 'app', app_id: app.app_id, ad: app.ad })} />}
        {!surer && <Button type="primary" icon={<Play />} disabled={!!engel} title={engel ?? undefined} onClick={calistir}>Çalıştır</Button>}
      </div>
      <div className="app-govde">
        {engel && <div className="not uyari"><TriangleAlert /><div>{engel}. <Button size="small" onClick={() => sekmeAc('baglanti', 'Bağlantı ve izinler')}>Bağlantı ve izinler</Button></div></div>}
        {plan.yapmadiklari.length > 0 && <div className="not"><Info /><div>Bu aplikasyon yalnız veriyi hazırlar. Gerçek ortamdaki işlemi yapmaz: <span className="secilir">{plan.yapmadiklari.join(', ')}</span></div></div>}
        {plan.isaretsiz_gizli.length > 0 && <div className="not uyari"><TriangleAlert /><div>{plan.isaretsiz_gizli.map(etiket).join(', ')} alanı mevcut planda gizli işaretli değil: merkez bu değeri koşu kaydıyla birlikte diske yazar. Gerçek bir anahtar girmeyin.</div></div>}
        <div className={`app-ic ${ikiBolmeli(plan) ? 'calisma_alani' : 'form'}`}>
          <Form.Provider value={{ hatalar, veri, koy: alanKoy, on, aciklamalar: app.arayuz.aciklamalar }}>
            <JsonForms data={veri} schema={app.girdi_semasi as JsonSchema} uischema={uischema} renderers={CIZERLER} cells={HUCRELER} validationMode="NoValidation" />
          </Form.Provider>
          <section className="bolum sonuc" aria-label="Sonuç">
            {hataSayisi > 0 && <div className="not hata"><CircleAlert />{hataSayisi} alan düzeltilmeli</div>}
            {anaGirdi && <div><Gorunum gorunumler={[anaGirdi.gorunum]} alan={anaGirdi.alan} deger={veri[anaGirdi.alan]} sema={{}} tumu={veri} girdi={veri} baslikli={false} /><span className="yardim sessiz">Girdinizin önizlemesi</span></div>}
            <h3>Sonuç</h3>
            {sonuclar}
          </section>
        </div>
        {!kucuk && <details className="sessiz"><summary>Bağlantı ayrıntısı</summary><div className="secilir">Koordinatör: {plan.baglanti.koordinator} ({app.koordinator.alan}) · plan: {plan.baglanti.plan} {app.plan.surum} · beceriler: {app.beceriler.map((b) => b.ad).join(' → ')} · şablon: {plan.sablon.uygulanan}{plan.sablon.neden ? ` (katalog önerisi ${plan.sablon.katalog} uygulanmadı: ${plan.sablon.neden})` : ''}</div></details>}
      </div>
    </div>
  );
}
