/** ASCII yazılmış Türkçe tablo adlarının okunur hali (uretim_csv → Üretim CSV). */
export const HARF: Record<string, string> = {
  uretim: 'üretim', olcum: 'ölçüm', tuketim: 'tüketim', kayit: 'kayıt', gonderi: 'gönderi', satis: 'satış', recete: 'reçete', siparis: 'sipariş', sayim: 'sayım', ucret: 'ücret', gunluk: 'günlük', islem: 'işlem', is: 'iş', emri: 'emri',
  basvuru: 'başvuru', calisan: 'çalışan', gerceklesen: 'gerçekleşen', butce: 'bütçe', urun: 'ürün', portfoy: 'portföy', gorev: 'görev', police: 'poliçe', parca: 'parça', bakim: 'bakım', sayac: 'sayaç', atik: 'atık', arac: 'araç', yakit: 'yakıt',
  sozlesme: 'sözleşme', sozlesmeler: 'sözleşmeler', odeme: 'ödeme', ucus: 'uçuş', danisan: 'danışan', agaci: 'ağacı', agac: 'ağaç', kalip: 'kalıp', karisim: 'karışım', direnc: 'direnç', ariza: 'arıza', hiz: 'hız', tartim: 'tartım', aylik: 'aylık',
  bolge: 'bölge', hakedis: 'hakediş', kullanim: 'kullanım', cagri: 'çağrı', borc: 'borç', donem: 'dönem', varlik: 'varlık', sonuc: 'sonuç', calisma: 'çalışma', kitabi: 'kitabı', sinav: 'sınav', sinif: 'sınıf', sicaklik: 'sıcaklık', dis: 'dış',
  bilesen: 'bileşen', cozelti: 'çözelti', formul: 'formül', ozellik: 'özellik', ilac: 'ilaç', donusum: 'dönüşüm', sira: 'sıra', yuk: 'yük', aritma: 'arıtma', kiraci: 'kiracı', sinir: 'sınır', yagis: 'yağış', olum: 'ölüm', kumes: 'kümes', asi: 'aşı',
  once: 'önce', etkilesim: 'etkileşim', demirbas: 'demirbaş', surus: 'sürüş', yukleme: 'yükleme', konsimento: 'konşimento', basarisiz: 'başarısız', plani: 'planı', binis: 'biniş', kiymet: 'kıymet', deger: 'değer', ucgen: 'üçgen', sigortali: 'sigortalı',
  acik: 'açık', akis: 'akış', olcut: 'ölçüt', hemsire: 'hemşire', ogun: 'öğün', devamsizlik: 'devamsızlık', ogrenci: 'öğrenci', alinan: 'alınan', secim: 'seçim', onkosul: 'önkoşul', tasinmaz: 'taşınmaz', gerceklesme: 'gerçekleşme', odenek: 'ödenek',
  bagisci: 'bağışçı', gorusme: 'görüşme', yanit: 'yanıt', kalkis: 'kalkış', giris: 'giriş', katilimci: 'katılımcı', sure: 'süre', durusma: 'duruşma', cikis: 'çıkış', egitim: 'eğitim', takim: 'takım', kagit: 'kâğıt', sikayet: 'şikâyet', satin: 'satın',
};

const SADE: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export const sade = (s: string) => s.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => SADE[h]);

/**
 * "001-03-durus-pareto" → "Duruş pareto". Türkçe harfler aplikasyonun kendi açıklamasından alınır
 * ("duruş kayıtlarını…"); orada yoksa sözlüğe bakılır, o da yoksa yazım değiştirilmez.
 */
export function okunurAd(ad: string, aciklama: string): string {
  const sozcukler = (aciklama.match(/\p{L}+/gu) ?? []).map((s) => [sade(s), s.length > 1 && s === s.toLocaleUpperCase('tr') ? s : s.toLocaleLowerCase('tr')]);
  const l = ad.replace(/^[0-9]{3}-[0-9]{2}-/, '').split('-').map((k) => (sozcukler.find(([d]) => d === k) ?? (k.length > 3 ? sozcukler.find(([d]) => d.startsWith(k)) : undefined))?.[1].slice(0, k.length) ?? HARF[k] ?? k);
  const s = l.join(' ');
  // İlk sözcük kısaltmaysa (IBAN) harfleri aynen kalır.
  return s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
}
