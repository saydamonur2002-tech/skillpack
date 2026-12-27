/** Bütün kütüphane temaları belirtec.css değişkenlerinden kurulur. */
import type { ThemeConfig } from 'antd';
import { theme } from 'antd';

const onbellek = new Map<string, string>();
/** CSS değişkenini okur; bulunamazsa sessizce başka renk uydurmaz, hata verir. */
export function b(ad: string): string {
  let v = onbellek.get(ad);
  if (v === undefined) {
    v = getComputedStyle(document.documentElement).getPropertyValue(`--${ad}`).trim();
    if (!v) throw new Error(`tasarım belirteci yok: --${ad}`);
    onbellek.set(ad, v);
  }
  return v;
}

export const antTema = (): ThemeConfig => ({
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: b('vurgu-koyu'), colorInfo: b('vurgu'), colorSuccess: b('iyi'), colorWarning: b('uyari'), colorError: b('hata'), colorLink: b('vurgu'),
    colorBgBase: b('zemin'), colorBgContainer: b('zemin-derin'), colorBgElevated: b('yuzey-2'), colorBorder: b('kontrol-cizgi'), colorBorderSecondary: b('cizgi'),
    colorText: b('metin'), colorTextSecondary: b('metin-2'), colorTextTertiary: b('metin-3'), colorTextPlaceholder: b('metin-3'), colorTextDescription: b('metin-2'),
    controlItemBgActive: b('lacivert'), borderRadius: parseInt(b('kose')), fontSize: parseInt(b('yazi-normal')), fontFamily: b('yazi'), fontFamilyCode: b('yazi-sabit'),
    controlHeight: parseInt(b('kontrol-boyu')), motion: false, wireframe: false,
  },
  components: { Button: { primaryShadow: 'none', defaultShadow: 'none', defaultBg: b('yuzey-2') }, Select: { optionSelectedBg: b('lacivert') }, Radio: { colorPrimary: b('vurgu') }, Calendar: { fullBg: 'transparent', fullPanelBg: 'transparent', itemActiveBg: b('lacivert') } },
});

export const vegaTema = () => ({
  background: 'transparent', font: b('yazi'), padding: 4,
  axis: { labelColor: b('metin-2'), titleColor: b('metin-2'), gridColor: b('cizgi'), gridWidth: 1, domainColor: b('cizgi'), tickColor: b('cizgi'), labelFontSize: 11, titleFontSize: 11, titleFontWeight: 500 },
  legend: { labelColor: b('metin-2'), titleColor: b('metin-2') },
  view: { stroke: null },
  bar: { color: b('seri') }, line: { color: b('seri'), strokeWidth: 2 }, point: { color: b('seri'), size: 64 }, rule: { color: b('metin-3') },
});
