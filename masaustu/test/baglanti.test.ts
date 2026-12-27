import { describe, expect, test } from 'vitest';
import { olayCoz, olayIsle, yeniKosu, type Olay } from '../src/baglanti/kosular';
import { geometriler } from '../src/bilesenler/cikti/geometri';
import { tabloyaCevir } from '../src/bilesenler/cikti/tabloBicimi';
import { okunurAd } from '../src/ortak/harf';
import { base64Bayt, baytBase64, baytHex, hexBayt, uzanti } from '../src/ortak/bayt';

const olay = (p: Partial<Olay>): Olay => ({ bicim: 'skillpack-olay/0.1', tur: 'app.durum', kosu_id: 'k1', app_id: 'gorev-1-1', sira: 1, ...p });
const durum = (d: Olay['durum']) => olay({ durum: d, makine_durumu: 'x', adim: null, deneme: 1 });

describe('XState bağlantı adaptörü', () => {
  const bas = [yeniKosu('k1', 'gorev-1-1', 's1', true, 1)];
  test('olayları sırayla işler, durum uydurmaz', () => {
    let l: ReturnType<typeof olayIsle> = bas;
    expect(l[0].durum).toBe('gonderildi');
    for (const d of ['bekliyor', 'calisiyor'] as const) { l = olayIsle(l, durum(d), 2); expect(l[0].durum).toBe(d); }
    l = olayIsle(l, olay({ tur: 'app.sonuc', durum: 'tamamlandi', ciktilar: { a: 1 }, gizli: false, hata: null }), 3);
    expect(l[0]).toMatchObject({ durum: 'tamamlandi', ciktilar: { a: 1 }, ornek: true, sekme: 's1' });
    expect(bas[0].durum).toBe('gonderildi');
  });
  test('geç kalan komutun reddi biten koşuyu bozmaz', () => {
    const l = olayIsle(olayIsle(bas, durum('calisiyor'), 2), olay({ tur: 'app.reddedildi', hata: { kod: 'GECERSIZ_KOMUT', yer: 'komut' } }), 3);
    expect(l[0].durum).toBe('calisiyor');
  });
  test('başlatma reddi koşuyu başarısız yapar', () => {
    expect(olayIsle(bas, olay({ tur: 'app.reddedildi', hata: { kod: 'IZIN_YOK', yer: 'yetki' } }), 3)[0]).toMatchObject({ durum: 'basarisiz', hata: { kod: 'IZIN_YOK' } });
  });
  test('kurtarılan bilinmeyen koşu listeye girer', () => {
    expect(olayIsle([], olay({ tur: 'app.kurtarildi', kosu_id: 'eski' }), 1)[0]).toMatchObject({ kosu_id: 'eski', kurtarildi: true });
  });
  test('sözleşmeye uymayan satır olay sayılmaz', () => {
    expect(olayCoz('{')).toHaveProperty('bozuk');
    expect(olayCoz('{"bicim":"skillpack-olay/0.1","tur":"app.sonuc"}')).toHaveProperty('bozuk');
  });
});

describe('gösterim dönüşümleri veri uydurmaz', () => {
  test('geçersiz koordinat haritaya konmaz, sayılır', () => {
    const { l, dis } = geometriler({ alan: 'table', deger: { columns: ['e', 'b'], rows: [['41', '29'], ['', '29'], ['95', '10']] }, girdi: { lat_column: 'e', lon_column: 'b' }, tumu: {} });
    expect(l.map((o) => (o.geometry as any).coordinates)).toEqual([[29, 41]]);
    expect(dis).toBe(2);
  });
  test('üç tablo biçimi aynı ızgaraya çevrilir', () => {
    expect(tabloyaCevir({ columns: ['a'], rows: [['1']] })).toEqual({ sutunlar: ['a'], satirlar: [['1']] });
    expect(tabloyaCevir([{ a: 1 }, { b: 2 }])).toEqual({ sutunlar: ['a', 'b'], satirlar: [[1, undefined], [undefined, 2]] });
    expect(tabloyaCevir([[1, 2], [3]])).toEqual({ sutunlar: ['1', '2'], satirlar: [[1, 2], [3]] });
  });
  test('ikili dönüşümler kayıpsızdır', () => {
    const b = Uint8Array.from({ length: 70000 }, (_, i) => i % 256);
    expect(base64Bayt(baytBase64(b))).toEqual(b);
    expect(hexBayt(baytHex(b.slice(0, 999)))).toEqual(b.slice(0, 999));
    expect(uzanti(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf');
  });
});

describe('okunur adlar', () => {
  test('Türkçe harfler açıklamadan alınır, bulunamayan sözcük değiştirilmez', () => {
    expect(okunurAd('001-03-durus-pareto', "duruş kayıtlarını CSV'den okur")).toBe('Duruş pareto');
    expect(okunurAd('001-02-xyzq-kayit', 'kayıtlarını toplar')).toBe('Xyzq kayıt');
  });
});
