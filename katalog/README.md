# SkillPack beceri kataloğu ve arayüz tanımları

Bu dizin, fabrika deposundaki (`skillpack-factory`, `export/sp03-drive-categories` dalı) beceri arşivlerini 17 kategoriye ayrılmış olarak ve her biri için bir arayüz tanımıyla birlikte tutar. Mantık ve dil paketleri (`mantik-skillpack`, `dil-skillpack`) kapsam dışıdır.

## İçerik

| Yol | Ne var |
|---|---|
| `beceriler/<kategori>/` | 599 arşiv, 592 tekil beceri (Skillpack Standardı 3.0.0, `function` profili). Arşivler bayt bayt fabrika deposundakiyle aynıdır. |
| `planlar/100-sektor/` | 100 sektör kataloğunun 997 uygulama planı (`skillchain-plan/0.1`). |
| `planlar/sp03-otomasyonlar.json` | SP03 kabulünden geçen 241 otomasyonun beceri zinciri. |
| `planlar/gorevler/` | 241 görevin tam planı (`skillchain-plan/0.1`; bağlantılar ve sabit parametreler dahil). |
| `planlar/beceriler/` | Başka hiçbir planın kullanmadığı 109 beceri için tek adımlı plan. |
| `arayuz/gorevler.json` | 241 tekil görevin arayüz ve yürütme sözleşmesi. |
| `arayuz/beceriler.json` | 592 becerinin girdi/çıktı alanlarından türetilmiş arayüz tanımı. |
| `arayuz/uygulamalar-100-sektor.json` | 997 sektör uygulamasının arayüz tanımı. |
| `arayuz/harici-paketler.json` | M001–M049 ve G001–G012 paketleri için arayüz türü önerisi (61 paket). |
| `arayuz/arayuz.schema.json` | Yukarıdaki kayıtların JSON Schema tanımı. |

## Arayüz sözleşmesi

Tek ana uygulama vardır; her görev ortak kabukta altı yüzeyden birini açar. İşlerin dayanıklı çalıştırma ve takip katmanı Temporal değil, `../aplikasyon/` dizinindeki XState mekanizmasıdır. Kayıtlardaki `workflow_type` ve `activity_type` alanları eski tasarımdan kalmıştır; yürütme katmanı onları okumaz.

| `ui_kind` | Anlamı |
|---|---|
| `widget` | Tek iş, kısa etkileşim, küçük kart veya mini araç. |
| `uygulama` | Tam çalışma alanı: düzenleme, çok adımlı etkileşim veya yoğun veri. |
| `form` | Zorunlu alanlar, dosya seçimi, önizleme ve onay. |
| `arka_plan` | Kendi ana ekranı yok; ortak iş durum kartını kullanır. |
| `tarayici` | Yetkili web oturumu, kaynak ve sonuç gezinmesi. |
| `sohbet` | Komut veya ses; metin ya da terminal sonucu, özel ekran yok. |

`ui_template` yeniden kullanılan bileşeni seçer: `widget`, `form`, `tablo`, `belge`, `grafik`, `zaman_cizgisi`, `harita`, `tuval`, `konsol`, `dosya_secici`.

Her işin ortak durum kartı: başlat → bekliyor/çalışıyor → onay gerekiyor → tamamlandı/başarısız/iptal.

### Görev kaydı (`gorevler.json`)

Alanlar: `task_id`, `coordinator`, `queue`, `yonlendirme`, `workflow_type`, `activity_type`, `input_schema`, `output_schema`, `ui_kind`, `ui_template`, `ekran`, `permission`, `approval_policy`, `timeout_ms`, `retry_policy`, `version`, `plan`.

- Dokuz mantıksal kuyruk: `ofis`, `sistem`, `internet`, `iletisim`, `matematik`, `tasarim`, `yazilim`, `veri`, `diger`. `diger` kuyruğu işi `yonlendirme` listesindeki uzman kuyruklara aktarır.
- `plan.durum` `kabul` ise görev SP03 Runner kabulünden geçmiş bir beceri zincirine bağlıdır; `recete_yok` ise henüz bağlı zincir yoktur (bugün böyle görev kalmadı).
- `input_schema` zincirin ilk, `output_schema` son becerisinin arşiv içindeki şemasını gösterir.

### Beceri kaydı (`beceriler.json`)

Her becerinin `arayuz.girdi` listesi, arşivdeki `schema/input.schema.json` alanlarından üretilir: alan adı, zorunluluk, tip, sınırlar ve bir `kontrol` (`metin`, `metin_alani`, `sayi`, `anahtar`, `secim`, `tarih`, `liste`, `tablo`, `sutun_secici`, `dosya_secici`, `grup`, `json`). `arayuz.cikti` listesi çıktı şemasındaki her alan için bir `gorunum` verir (`sonuc_karti`, `tablo`, `liste`, `metin_blogu`, `onizleme`, `dosya_indirme`, `ayrinti_karti`).

## Sayılar

| # | Kategori | Kuyruk | Beceri | Görev | Kabul edilmiş plan | Sektör uygulaması |
|---|---|---|---:|---:|---:|---:|
| 01 | Ofis ve Belge İşleri | `ofis` | 50 | 18 | 18 | 10 |
| 02 | Dosya ve Cihaz Yönetimi | `sistem` | 30 | 16 | 16 | 0 |
| 03 | İnternet ve Bilgi | `internet` | 18 | 14 | 14 | 0 |
| 04 | Dil ve İletişim | `iletisim` | 26 | 15 | 15 | 10 |
| 05 | Matematik ve Hesaplama | `matematik` | 38 | 15 | 15 | 0 |
| 06 | Görsel Tasarım | `tasarim` | 26 | 16 | 16 | 10 |
| 07 | Ses ve Video | `tasarim` | 20 | 15 | 15 | 0 |
| 08 | Yazılım Geliştirme | `yazilim` | 21 | 18 | 18 | 20 |
| 09 | Veri Yönetimi | `veri` | 29 | 15 | 15 | 10 |
| 10 | Kişisel Organizasyon | `diger → ofis / sistem` | 28 | 12 | 12 | 0 |
| 11 | Ekonomi ve İşletme | `diger → veri / matematik / ofis` | 90 | 15 | 15 | 380 |
| 12 | Eğitim | `diger → ofis / matematik` | 9 | 12 | 12 | 40 |
| 13 | Mühendislik ve Bilim | `diger → matematik / tasarim / veri` | 129 | 16 | 16 | 357 |
| 14 | Sağlık ve Erişilebilirlik | `diger → veri / sistem` | 28 | 12 | 12 | 70 |
| 15 | Ağ ve Güvenlik | `sistem` | 20 | 14 | 14 | 20 |
| 16 | Coğrafya ve Ulaşım | `diger → veri / matematik` | 24 | 10 | 10 | 70 |
| 17 | Akıllı Cihazlar | `sistem` | 6 | 8 | 8 | 0 |
| | **Toplam** | | **592** | **241** | **241** | **997** |

Görevlerin birincil arayüz dağılımı: uygulama 120, widget 62, form 35, arka_plan 13, tarayici 6, sohbet 5.

Becerilerin arayüz dağılımı: form 504, widget 88.

## Neyin kesin, neyin öneri olduğu

- **Kesin:** arşivler, özetleri (`sha256`), girdi/çıktı alanları, sınırlar, SP03 kabul kayıtları ve plan zincirleri. Bunlar kaynak dosyalardan olduğu gibi alınmıştır.
- **Tasarım belgesinden:** 241 görevin adı, `ui_kind` değeri, `ekran` metni, koordinatörü ve kuyruğu *SkillPack Temporal Arayüz Kataloğu v1.0* (P-PAT-6, 27.12.2026) belgesinden alınmıştır.
- **Öneri:** `ui_template`, `permission`, `approval_policy`, `timeout_ms`, `retry_policy`, becerilerin ve sektör uygulamalarının `ui_kind` değeri, becerilerin ve sektörlerin 17 kategoriye atanması (SP03 dışındakiler ada göre). Bunlar kural tabanlı üretilmiştir ve gözden geçirilmelidir.
- Hiçbir paket yayın imzası taşımaz; arşivlerdeki `usta_onayi` değeri değiştirilmemiştir.
- Katalog ilk hazırlanırken hiçbir beceri yeniden test edilmedi. 27.12.2026'da SP03 Runner kabulü olmayan 240 becerinin güncel sürümü kendi sözleşme testleriyle koşturuldu: 9.406 vektörün tamamı geçti (Python 3.13, Linux).

## Kabul alanları (`beceriler.json` → `kabul`)

- `sp03_runner`: yalnız SP03 Runner kabul kaydından gelir; elle `true` yapılmaz.
- `sozlesme_testi`: paketin kendi `tests/test_contract.py` testinin sonucu, sürümü ve vektör sayısı.
- `sahip_onayi`: depo sahibinin onayı. Test sonucu veya usta onayı yerine geçmez.
- `hakem`: fabrika hakeminin kararı (`kayit/<ad>/hukum.json`). 592 becerinin 588'inde var, hepsi `PASS`. Kaydı olmayan dördü: `sales-xlsx-write`, `csv-select-columns`, `sales-csv-read`, `sales-monthly-total`.
- `usta_kaydi`: güncel arşivin SHA-256 özetine bağlı dış usta onayı (`chain/onay/usta/`). 218 becerinin güncel sürümünde var; kayıtlar imzasızdır.
- `usta_onayi`: künyedeki alan. Standart §9.2 gereği her zaman `pending` kalır; gerçek onay `usta_kaydi` alanındadır.

`kayit` yolları `skillpack-factory` deposuna göredir (`main`, 90cf66d). 1. kategorideki 16 yeni reçete henüz `main`'de değil, `claude/otomasyon-kategori-1` dalındadır (95c09845); 4.13, 4.14, 15.4 ve 16.3 ile altı yeni beceri `claude/kalan-dort-gorev` dalındadır.

## Son eklenen dört görev (4.13, 4.14, 15.4, 16.3)

Bu görevler Linear'da adı geçen kaynaklardan (baresip/re, aiortc, Apache Guacamole, pynmea2) üretilen altı beceriyle tamamlandı. Planları veriyi hazırlar veya okur; çağrı kurma, uzak oturum açma ve GPS okuma `eksik_islemler` altında yapılmamış olarak durur. Altı becerinin usta ve sahip onayı yoktur.

## Onay kuralı (`gorevler.json` → `approval_policy`)

Görev dış dünyada bir şeyi değiştiriyorsa (dosya taşıma, gönderim, paylaşım, mali kayıt, cihaz veya sanal ortam kontrolü) `acik_onay` kullanılır ve `maks_deneme` 1'dir. Yalnız okuyan, hesaplayan veya önizleyen görevlerde `yok` kalır.
