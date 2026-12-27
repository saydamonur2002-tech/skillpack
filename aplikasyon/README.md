# Skillpack aplikasyonları

Katalogdaki her görev, sektör planı ve beceri burada bağımsız bir aplikasyondur. Aplikasyonları merkezi bir XState mekanizması başlatır, durdurur ve izler; beceriler mevcut Skillpack Runner'ın kafesinde çalışır. Grafik arayüz ve çalışma zamanında dil modeli yoktur.

```
XState merkezi (src/merkez.mjs, makineler/merkez.machine.json)
   ↓ JSON sözleşmesi (tanimlar/**, sozlesme/*.schema.json)
Koordinatör + plan (src/koordinator.mjs, ../katalog/planlar/**)
   ↓ adım isteği (src/kopru.mjs → kopru/runner_kopru.py)
Skillpack Runner (skillpack-factory/chain, değiştirilmedi)
```

## Sayılar

| Tür | Kaynak | Aplikasyon |
|---|---|---:|
| `gorev-*` | 241 görev, 17 kategori (`planlar/gorevler/`) | 241 |
| `sektor-*` | 100 sektör (`planlar/100-sektor/`) | 997 |
| `beceri-*` | Hiçbir planın kullanmadığı beceriler; tek adımlı plan üretildi (`planlar/beceriler/`) | 109 |
| | **Toplam** | **1347** |

592 becerinin hepsi en az bir aplikasyona bağlıdır. Aplikasyon bazında sonuçlar `dogrulama-raporu.json` dosyasındadır; `kayitlar.json` içindeki `durum` alanı oradan üretilir, elle yazılmaz.

`katalog/arayuz/harici-paketler.json` içindeki 61 paket (M001–M049, G001–G012) kapsam dışıdır: `function` profilinde değildir ve Runner onları çalıştırmaz.

### Eksik olan 20 görev zinciri

`main` dalında 241 görevin 221'inin planı kabul edilmişti. Kalan 20'si:

| Görevler | Nasıl tamamlandı |
|---|---|
| 1.1–1.9 ve 1.12–1.18 (16 görev) | Mevcut becerilerle eşleştirildi |
| 4.13, 4.14, 15.4, 16.3 | Mevcut beceri yetmedi; Linear'da adı geçen kaynaklardan altı beceri üretildi |

### Yapılmayan ortam işlemleri

Beceriler kafeste çalışır: ağa, cihaza ve dosya sistemine erişemez. 72 görevin bu yüzden yapılmayan bir ortam işlemi vardır ve tanımda `sinirlar.ortam_islemleri` altında yazar. Örneğin `gorev-4-13` sesi RTP paketine çevirir, çağrı kurmaz. Bu görevlerde `dogrulandi`, yalnız hesap ve veri bölümünün doğrulandığını gösterir.

## Çalıştırma

Node 22+, Skillpack Runner'ın bulunduğu `skillpack-factory/chain` dizini ve onun Python bağımlılıkları (`requirements-runtime.txt`) gerekir.

```bash
npm ci
export SKILLPACK_RUNNER=/yol/skillpack-factory/chain SKILLPACK_PYTHON=/yol/python
echo '{"bicim":"skillpack-komut/0.1","komut":"baslat","kosu_id":"k1","app_id":"gorev-16-3","girdi":{"sentence":"$GNRMC,093015.25,A,4100.500,N,02858.500,E,0.0,,271226,,,A,V*1D"}}' \
  | node bin/skillpack-app.mjs --izin konum --depo ./kosular
```

Giriş ve çıkış satır başına bir JSON'dur. Tauri, sesli komut, dinamik ekran veya harici API aynı uca bağlanır:

| Uç | Sözleşme | İçerik |
|---|---|---|
| Giriş | `sozlesme/komut.schema.json` | `baslat`, `durdur`, `devam`, `iptal`, `onayla`, `reddet`, `durum`, `kapat` |
| Çıkış ve olay | `sozlesme/olay.schema.json` | `app.durum`, `app.sonuc`, `app.reddedildi`, `app.kurtarildi` |
| Aplikasyon tanımı | `sozlesme/app.schema.json` | kimlik, koordinatör, plan, beceriler, şemalar, yetki, hata kuralları |

`durum` alanı katalogdaki ortak durum kartının yedi değerinden biridir. Arayüz türü (`ui_kind`) tanımda yalnız bilgi olarak durur; yürütmeyi etkilemez.

## Kurallar

- **Koordinatör** saf bir sınıftır ve beceri çağırmaz. Plan özeti, beceri sürümü veya arşiv özeti tanımla uyuşmazsa ya da bir bağlantı planda yoksa kurulmaz. Planda olmayan adımı üretemez.
- **Yetki:** İzinleri merkezi kuran süreç verir; komut izin isteyemez. `acik_onay` görevleri, onaylayan bildirilmeden hiçbir beceri çağırmaz.
- **Yeniden deneme:** Yalnız `TIMEOUT`, `INTERNAL_ERROR`, `RUNNER_UNAVAILABLE`; en çok 3 deneme, aralık 1 sn ve 2 sn. `acik_onay` görevlerinde tek deneme.
- **Durdurma** yürüyen adım bitince uygulanır ve çalışma yerini bırakır. **İptal** hemen uygulanır, işçi öldürülür.
- **Süre sınırı:** adım sayısı × (10 sn × deneme + beklemeler) + 5 sn. Sırada, onayda ve duraklatmada geçen süre sayılmaz; devam edince süre baştan başlar.
- **Kalıcılık:** Her durum değişimi, olay yayımlanmadan önce diske bölünmez biçimde yazılır (dizin 0700, dosya 0600). Süren koşunun girdisi kayıtta durur, bitince silinir; sonuç durur.
- **Kurtarma:** Merkez yeniden açılınca yarım koşu son biten adımdan sürer. Kesilen adım yeniden çalışır; beceriler dış dünyaya dokunmadığı için bu güvenlidir. Ortam işlemi eklenirse bu kural yeniden düşünülmelidir. Dördüncü kesintide koşu `KURTARMA_SINIRI` ile biter; plan değişmişse `PLAN_DEGISTI`.
- **Gizli girdi:** Planında `sensitive` alan olan koşunun girdisi ve sonucu diske yazılmaz. Böyle bir koşu kesilirse kurtarılamaz (`KURTARILAMAZ_GIZLI_GIRDI`).
- **İzolasyon:** Her koşu ayrı aktördür. Bir köprü süreci aynı anda tek adım yürütür; çökerse yalnız o adım etkilenir.

### Determinizmin sınırı

Aynı girdi, aynı komut sırası ve aynı adım sonuçlarıyla her koşunun olay dizisi aynıdır. Farklı koşuların olaylarının birbirine göre sırası, hangi adımın önce bittiğine bağlıdır. `TIMEOUT` ve süre sınırı da gerçek süreye bağlıdır: aşırı yüklü bir makinede aynı girdi hata verebilir, ama yanlış sonuç veremez.

## Durum makineleri ve Stately

İki makine düz XState JSON'udur ve Stately'de açılıp düzenlenebilir. Koşul ve eylem adları korunduğu sürece dosya koda dokunmadan geri konabilir; `npm test` uyuşmazlığı yakalar.

`zincir-app` bütün aplikasyonların ortak şablonudur. `makineler/zincir-app.kurallar.json` içindeki 10 kural Stately `check_machine` ile denetlendi: 120 yapılandırma, 262 geçiş, hepsi tuttu. Bunlar arasında "denetimsiz çalışmaz", "onaysız çalışmaz" ve "eksik adımla bitmez" vardır. Denetim koşulların soyut hâline dayanır; kodu ayrıca testler sınar.

XState 5.33.5 sabitlenmiştir. Sürüm 6 bu tarihte alfa/beta aşamasında olduğu için kullanılmadı.

## Testler ve üretim

```bash
npm test                     # şema, determinizm, eş zamanlılık, izolasyon, hata, kurtarma, gerçek Runner
npm run dogrula              # bütün aplikasyonlar gerçek kafeste; --parca 0/4 ile bölünür
python uretim/uret.py --denetle --gorev-planlari <otomasyon.uret çıktısı> --sp03 <sp03-katalog.json>
```

`SKILLPACK_RUNNER` tanımlı değilse gerçek Runner testleri atlanır ve raporda `skipped` görünür.
