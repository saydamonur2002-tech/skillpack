export const IZIN: Record<string, [string, string]> = {
  ag: ['Ağ', 'Ağ verisi işleyen görevler'], ag_yonetimi: ['Ağ yönetimi', 'Ağ ayarı ve güvenlik duvarı verisi'], cihaz: ['Cihaz', 'Cihaz ve donanım verisi'], dosya: ['Dosya', 'Belge ve dosya içeriği'],
  dosya_sistemi: ['Dosya sistemi', 'Dosya listeleri ve disk verisi'], iletisim: ['İletişim', 'E-posta, mesaj ve görüşme verisi'], kisisel_veri: ['Kişisel veri', 'Rehber, takvim, günlük'],
  kod_calistirma: ['Kod çalıştırma', 'Derleme ve betik görevleri'], konum: ['Konum', 'Koordinat ve rota'], mali_kayit: ['Mali kayıt', 'Muhasebe, fatura, bütçe'], medya: ['Medya', 'Görüntü, ses, video'],
  saglik_verisi: ['Sağlık verisi', 'Sağlık kayıtları ve ölçümleri'], veri: ['Veri', 'Tablo ve veri kümeleri'],
};
export const izinAdi = (i: string) => IZIN[i]?.[0] ?? i;
