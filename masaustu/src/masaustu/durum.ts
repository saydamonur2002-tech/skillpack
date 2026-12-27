/** Masaüstü yerleşimi: ekranlar, sekmeler, yuvalar ve widget'lar. Yerleşim kaydedilir; kullanıcı girdisi kaydedilmez. */
import { Actions, DockLocation, type IJsonModel, Model } from 'flexlayout-react';
import type { LayoutItem } from 'react-grid-layout';
import { sekmeKapandi } from '../baglanti/merkez';
import { cagirSakli, depo, sakla } from '../ortak/depo';

export type SekmeTuru = 'app' | 'tarayici' | 'gorevler' | 'harici' | 'baglanti' | 'ev' | 'ses' | 'lisanslar';
export interface Ekran { id: string; ad: string; model: IJsonModel }
export interface Widget { id: string; tip: 'saat' | 'takvim' | 'sistem' | 'bildirim' | 'ev' | 'app'; app_id?: string; ad?: string }
interface Masa { ekranlar: Ekran[]; etkin: string; widgetlar: Widget[]; yerlesim: LayoutItem[]; widgetAcik: boolean; yuvalar: (string | null)[] }

export const YUVA_SAYISI = 10;
const bosModel = (): IJsonModel => ({
  global: { tabEnableRename: false, tabSetEnableMaximize: true, tabSetEnableDeleteWhenEmpty: true, tabEnableFloat: true, tabEnableFloatIcon: true, tabEnablePopout: false, tabSetMinWidth: 220, tabSetMinHeight: 160, splitterEnableHandle: false } as IJsonModel['global'],
  layout: { type: 'row', children: [{ type: 'tabset', id: 'ana', active: true, children: [] }] },
});
const ILK: Masa = {
  ekranlar: [{ id: 'e1', ad: '1', model: bosModel() }, { id: 'e2', ad: '2', model: bosModel() }], etkin: 'e1',
  widgetlar: [{ id: 'w-saat', tip: 'saat' }, { id: 'w-hesap', tip: 'app', app_id: 'gorev-5-1', ad: 'Hesap makinesi' }, { id: 'w-sistem', tip: 'sistem' }, { id: 'w-bildirim', tip: 'bildirim' }],
  yerlesim: [{ i: 'w-saat', x: 0, y: 0, w: 4, h: 4 }, { i: 'w-hesap', x: 0, y: 4, w: 4, h: 9 }, { i: 'w-sistem', x: 0, y: 13, w: 4, h: 5 }, { i: 'w-bildirim', x: 0, y: 18, w: 4, h: 5 }],
  widgetAcik: true,
  yuvalar: ['gorev-1-1', 'gorev-1-10', 'gorev-4-1', 'gorev-5-1', 'gorev-8-1', 'gorev-9-11', 'gorev-10-1', 'gorev-16-5', null, null],
};
const gecerli = (m: any) => Array.isArray(m?.ekranlar) && m.ekranlar.length > 0 && Array.isArray(m.yuvalar) && m.yuvalar.length === YUVA_SAYISI && Array.isArray(m.widgetlar) && Array.isArray(m.yerlesim) && m.ekranlar.some((e: Ekran) => e.id === m.etkin);

export const masa = depo<Masa>(cagirSakli('masa', ILK, gecerli));
masa.dinle(() => sakla('masa', masa.al()));

const modeller = new Map<string, Model>();
export function ekranModeli(id: string): Model {
  let m = modeller.get(id);
  if (!m) {
    const j = masa.al().ekranlar.find((e) => e.id === id)!.model;
    try { m = Model.fromJson(j); } catch { m = Model.fromJson(bosModel()); }
    modeller.set(id, m);
  }
  return m;
}
export const modelDegisti = (id: string) => masa.koy((x) => ({ ...x, ekranlar: x.ekranlar.map((e) => (e.id === id ? { ...e, model: ekranModeli(id).toJson() } : e)) }));

/** Sekme içeriği ekran değişince sökülür; girdiler bu bellekte kalır, diske yazılmaz. */
export interface Oturum { girdi?: Record<string, any>; ornek?: boolean; url?: string }
export const oturumlar = new Map<string, Oturum>();
export function sekmeSilindi(id: string) { oturumlar.delete(id); sekmeKapandi(id); }

let no = 0;
const yeniId = (on: string) => `${on}-${Date.now().toString(36)}-${(no += 1)}`;

export function sekmeAc(tur: SekmeTuru, ad: string, ayar: Record<string, unknown> = {}, tekil = tur !== 'tarayici') {
  const { etkin } = masa.al();
  const m = ekranModeli(etkin);
  const anahtar = tur === 'app' ? `app:${ayar.app_id}` : tur;
  let var_: string | undefined;
  if (tekil) m.visitNodes((n) => { if (n.getType() === 'tab' && (n as any).getConfig()?.anahtar === anahtar) var_ = n.getId(); });
  if (var_) { m.doAction(Actions.selectTab(var_)); modelDegisti(etkin); return var_; }
  const id = yeniId('s');
  let hedef = m.getActiveTabset()?.getId();
  if (!hedef) m.visitNodes((n) => { if (!hedef && n.getType() === 'tabset') hedef = n.getId(); });
  m.doAction(Actions.addTab({ type: 'tab', id, name: ad, component: tur, config: { ...ayar, anahtar } }, hedef ?? m.getRootRow()!.getId(), DockLocation.CENTER, -1, true));
  modelDegisti(etkin);
  return id;
}
export const appAc = (app_id: string, ad: string) => sekmeAc('app', ad, { app_id });

export function ekranSec(id: string) { masa.koy((m) => ({ ...m, etkin: id })); }
export function ekranEkle() { const id = yeniId('e'); masa.koy((m) => ({ ...m, etkin: id, ekranlar: [...m.ekranlar, { id, ad: String(m.ekranlar.length + 1), model: bosModel() }] })); }
export function ekranSil(id: string) {
  if (masa.al().ekranlar.length < 2) return;
  ekranModeli(id).visitNodes((n) => { if (n.getType() === 'tab') sekmeSilindi(n.getId()); });
  modeller.delete(id);
  masa.koy((m) => { const l = m.ekranlar.filter((e) => e.id !== id).map((e, i) => ({ ...e, ad: String(i + 1) })); return { ...m, ekranlar: l, etkin: m.etkin === id ? l[0].id : m.etkin }; });
}
export const ekranKaydir = (y: number) => { const { ekranlar, etkin } = masa.al(); const i = ekranlar.findIndex((e) => e.id === etkin); ekranSec(ekranlar[(i + y + ekranlar.length) % ekranlar.length].id); };
export const yuvaKoy = (i: number, app_id: string | null) => masa.koy((m) => ({ ...m, yuvalar: m.yuvalar.with(i, app_id) }));
export function widgetEkle(w: Omit<Widget, 'id'>) {
  const id = yeniId('w');
  masa.koy((m) => ({ ...m, widgetAcik: true, widgetlar: [...m.widgetlar, { ...w, id }], yerlesim: [...m.yerlesim, { i: id, x: 0, y: 0, w: 4, h: w.tip === 'app' ? 9 : w.tip === 'takvim' ? 12 : 5 }] }));
}
export function widgetSil(id: string) { sekmeSilindi(id); masa.koy((m) => ({ ...m, widgetlar: m.widgetlar.filter((w) => w.id !== id), yerlesim: m.yerlesim.filter((y) => y.i !== id) })); }

/** Açık pencereler: katalog, yuva seçimi, onay. */
export const pencere = depo<null | { tur: 'katalog'; yuva?: number } | { tur: 'widget' } | { tur: 'kisayollar' } | { tur: 'cikis' } | { tur: 'onay'; kosu_id: string }>(null);
