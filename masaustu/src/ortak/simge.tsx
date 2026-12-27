import { AudioLines, BookOpen, Box, Briefcase, Calculator, CalendarDays, CircleCheck, CircleX, CirclePause, Clock3, Code2, Database, FileText, Folder, Globe, HeartPulse, House, Languages, LoaderCircle, type LucideIcon, Map as MapIcon, Palette, Ruler, ShieldCheck, ShieldQuestion } from 'lucide-react';
import type { Durum } from '../baglanti/kosular';

export const KATEGORI: Record<string, LucideIcon> = {
  'Ofis ve Belge İşleri': FileText, 'Dosya ve Cihaz Yönetimi': Folder, 'İnternet ve Bilgi': Globe, 'Dil ve İletişim': Languages, 'Matematik ve Hesaplama': Calculator, 'Görsel Tasarım': Palette,
  'Ses ve Video': AudioLines, 'Yazılım Geliştirme': Code2, 'Veri Yönetimi': Database, 'Kişisel Organizasyon': CalendarDays, 'Ekonomi ve İşletme': Briefcase, 'Eğitim': BookOpen,
  'Mühendislik ve Bilim': Ruler, 'Sağlık ve Erişilebilirlik': HeartPulse, 'Ağ ve Güvenlik': ShieldCheck, 'Coğrafya ve Ulaşım': MapIcon, 'Akıllı Cihazlar': House,
};
export const KategoriSimgesi = ({ kategori }: { kategori: string }) => { const S = KATEGORI[kategori] ?? Box; return <S />; };

const DURUM: Record<Durum, [LucideIcon, string]> = {
  gonderildi: [LoaderCircle, 'Gönderildi'], baslat: [LoaderCircle, 'Başlıyor'], bekliyor: [Clock3, 'Bekliyor'], calisiyor: [LoaderCircle, 'Çalışıyor'], onay_gerekiyor: [ShieldQuestion, 'Onay gerekiyor'],
  tamamlandi: [CircleCheck, 'Tamamlandı'], basarisiz: [CircleX, 'Başarısız'], iptal: [CirclePause, 'İptal edildi'],
};
export const durumAdi = (d: Durum) => DURUM[d][1];
export function DurumRozeti({ durum }: { durum: Durum }) { const [S, ad] = DURUM[durum]; return <span className={`durum ${durum}`} role="status"><S />{ad}</span>; }
