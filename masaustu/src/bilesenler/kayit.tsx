/** Açık kaynak bileşen kaydı: eşleyicinin verdiği kimlik → ilk kullanımda yüklenen bileşen. */
import { type ComponentType, lazy } from 'react';
import type { CiktiOzellikleri } from './cikti/tur';
import type { GirdiOzellikleri } from './girdi/tur';

const g = <M extends Record<string, any>>(yukle: () => Promise<M>, ad: keyof M) => lazy(async () => ({ default: (await yukle())[ad] as ComponentType<GirdiOzellikleri> }));
const c = <M extends Record<string, any>>(yukle: () => Promise<M>, ad: keyof M) => lazy(async () => ({ default: (await yukle())[ad] as ComponentType<CiktiOzellikleri> }));

const gBasit = () => import('./girdi/basit');
const gTablo = () => import('./girdi/tablo');
const gDosya = () => import('./girdi/dosya');
const gKod = () => import('./girdi/kod');
export const GIRDI: Record<string, ComponentType<GirdiOzellikleri>> = {
  metin: g(gBasit, 'Metin'), metin_alani: g(gBasit, 'MetinAlani'), sayi: g(gBasit, 'Sayi'), anahtar: g(gBasit, 'Anahtar'), secim: g(gBasit, 'Secim'), sabit: g(gBasit, 'Sabit'), tarih: g(gBasit, 'Tarih'),
  liste: g(gBasit, 'Liste'), sutun_secici: g(gBasit, 'SutunSecici'), sutun_secici_coklu: g(gBasit, 'SutunSeciciCoklu'), grup: g(gBasit, 'Grup'),
  ortak_tablo: g(gTablo, 'OrtakTablo'), kayit_tablosu: g(gTablo, 'KayitTablosu'), matris: g(gTablo, 'Matris'),
  dosya_metin: g(gDosya, 'DosyaMetin'), dosya_base64: g(gDosya, 'DosyaBase64'), dosya_hex: g(gDosya, 'DosyaHex'), dosya_listesi: g(gDosya, 'DosyaListesi'),
  json: g(gKod, 'Json'), kod: g(gKod, 'Kod'), belge: g(() => import('./girdi/belge'), 'Belge'),
};

const cBasit = () => import('./cikti/basit');
const cTablo = () => import('./cikti/tablo');
const cCizge = () => import('./cikti/cizge');
const cCizim = () => import('./cikti/cizim');
const cDosya = () => import('./cikti/dosya');
export const CIKTI: Record<string, ComponentType<CiktiOzellikleri>> = {
  deger: c(cBasit, 'Deger'), ayrinti: c(cBasit, 'Ayrinti'), metin: c(cBasit, 'Metin'), liste: c(cBasit, 'Liste'), json: c(cBasit, 'Json'), kod: c(cBasit, 'Kod'), belge: c(cBasit, 'Belge'),
  ortak_tablo: c(cTablo, 'Tablo'), kayit_tablosu: c(cTablo, 'Tablo'), matris: c(cTablo, 'Tablo'),
  grafik: c(cCizge, 'Grafik'), zaman_cizgisi: c(cCizge, 'ZamanCizgisi'), dalga: c(cCizge, 'Dalga'), harita: c(() => import('./cikti/harita'), 'Harita'),
  svg: c(cCizim, 'Svg'), svg_yolu: c(cCizim, 'SvgYolu'), goruntu: c(cCizim, 'Goruntu'), resim: c(cCizim, 'Resim'), kareler: c(cCizim, 'Kareler'), kutular: c(cCizim, 'Kutular'), ses: c(cCizim, 'Ses'),
  dosya: c(cDosya, 'Dosya'), dosyalar: c(cDosya, 'Dosyalar'),
};
export const CIKTI_ADI: Record<string, string> = {
  deger: 'Değer', ayrinti: 'Ayrıntı', metin: 'Metin', liste: 'Liste', json: 'JSON', kod: 'Kaynak', belge: 'Belge', ortak_tablo: 'Tablo', kayit_tablosu: 'Tablo', matris: 'Tablo', grafik: 'Grafik',
  zaman_cizgisi: 'Çizelge', dalga: 'Dalga', harita: 'Harita', svg: 'Çizim', svg_yolu: 'Çizim', goruntu: 'Görüntü', resim: 'Görüntü', kareler: 'Kareler', kutular: 'Yerleşim', ses: 'Ses', dosya: 'Dosya', dosyalar: 'Dosyalar',
};

/** Özel çalışma alanları: ozel-kayit.json içindeki kimlikler. */
export const OZEL: Record<string, ComponentType<{ sekme: string }>> = { hesap_makinesi: lazy(() => import('./widget/HesapMakinesi')) };
