# Skillpack Masaüstü

Skillpack aplikasyonlarını tek bir masaüstünde gösteren Tauri 2 arayüzü. 1.347 aplikasyonun hiçbiri için ayrı ekran kodu yoktur: ekran, aplikasyonun JSON tanımından kurulur. Beceri, plan ve koordinatör üretmez veya değiştirmez; yapay zekâ modeli kullanmaz.

## Nasıl çalışır

```
Tauri kabuğu (Rust)          dosya, süreç, web görünümü ve ağ yetkisi yalnız burada
 └ masaüstü (CSS Grid)       yuvalar, sekmeler, yüzen pencereler, widget alanı
    └ JSON arayüz eşleyici   src/esleyici: aplikasyon tanımı → arayüz planı
       └ bileşen kaydı       src/bilesenler: plan → açık kaynak bileşenler
          └ XState bağlantısı  src/baglanti: komut gönderir, olayı yazar
             └ ../aplikasyon   mevcut merkez, koordinatörler, planlar, Runner
```

Arayüz yalnız yedi komut gönderebilir: `baslat`, `durdur`, `devam`, `iptal`, `onayla`, `reddet`, `durum`. Beceri sırası, yeniden deneme ve durum geçişi merkezdedir.

| Katalog alanı | Arayüzdeki karşılığı |
|---|---|
| `task_id` | aplikasyon kimliği |
| `ui_kind` | yerleşim: widget, form, çalışma alanı, konsol, arka plan |
| `ui_template` | sonucun ana görünümü (uymuyorsa nedeniyle reddedilir) |
| `input_schema` / `output_schema` | girdi bileşenleri / çıktı görünümleri |
| `coordinator`, `plan` | koşunun bağlandığı makine ve plan (arayüz yalnız gösterir) |
| `permission` | izin denetimi ve onay penceresi |

Aynı tanım her zaman aynı planı verir; alan sırası sonucu etkilemez. Sonuç özeti: `raporlar/esleme-raporu.json`.

## Kurulum

Ubuntu 22.04 veya 24.04 (amd64), ya da systemd ve glibc 2.35+ kullanan uyumlu bir dağıtım:

```bash
sudo apt install ./skillpack-masaustu_0.2.1_amd64.deb
```

Paket her şeyi içerir: arayüz, merkez, katalog, Runner, Python ve Node. Ayar gerekmez; uygulama menüsünden **Skillpack Masaustu** açılır. Kaldırmak için `sudo apt remove skillpack-masaustu`.

### Neden bir sistem servisi var?

Runner, beceriyi yalıtan kafesi (ad alanı ve cgroup) kurmak için kök yetkisi ister. Pencereyi kökle açmak yerine bu yetki tek bir küçük parçada tutulur:

```
pencere + merkez (sizin kullanıcınız) → /run/skillpack/runner.sock → Runner köprüsü (kök) → beceri (nobody, ağsız kafes)
```

`skillpack-runner.socket` yalnız istek gelince köprü başlatır. Köprü yol veya komut kabul etmez; yalnız paketteki katalogda bulunan ve özeti doğrulanan becerileri çalıştırır. Makinedeki her yerel kullanıcı bu becerileri çağırabilir. İzin seçimi ve onay merkezde denetlenir, servis bunları tekrar denetlemez.

## Derleme

Gerekenler: Node.js 22.18+, Rust, `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `git`, `curl`.

```bash
npm ci && npm run paket
```

`uretim/paket-kok.mjs` Python, Node ve Runner'ı `paket/surumler.json` içindeki sabit sürüm ve özetlerle toplar. Çıktı: `src-tauri/target/release/bundle/deb/`.

Paket, üzerinde derlendiği sistemin glibc sürümünü ister. Dağıtılacak paket bu yüzden desteklenen en eski sistemde (Ubuntu 22.04) derlenir; CI bunu denetler.

### Geliştirme deposuna bağlanmak

`~/.config/org.skillpack.masaustu/baglanti.json` yazılırsa paketli parçalar yerine bu yollar kullanılır. Bu durumda servis devre dışıdır ve Runner kök yetkisini aplikasyondan bekler:

```json
{
  "depo": "/tam/yol/skillpack",
  "runner": "/tam/yol/skillpack-factory/chain",
  "python": "/tam/yol/venv/bin/python",
  "node": "/usr/bin/node",
  "ev": { "adres": "http://homeassistant.local:8123", "belirtec_dosyasi": "/tam/yol/ha-belirtec" }
}
```

`ev` tek başına da yazılabilir; o zaman paketli kurulum kullanılmaya devam eder. Arayüz bu yolları gösterir ama değiştiremez. Aynı değerler `SKILLPACK_DEPO`, `SKILLPACK_RUNNER`, `SKILLPACK_PYTHON`, `SKILLPACK_NODE` ile de verilebilir.

## Güvenlik sınırları

- Kabuk komutu çalıştırılamaz. Harici aplikasyonlar `src/harici/harici-aplikasyonlar.json` içindeki kapalı listeden, en çok bir dosya parametresiyle açılır; dosyayı kullanıcı yerel pencereden seçer.
- Merkez yalnız kullanıcının seçtiği izinlerle başlar; çalışırken izin yükseltilemez.
- Tarayıcı sekmesindeki sayfa yerel komut çağıramaz. Yalnız https (ve yerel http) açılır; indirme ve açılır pencere kapalıdır.
- İçerik güvenliği ilkesi `unsafe-eval` içermez. SVG çıktıları `<img>` içinde, HTML çıktıları Tiptap şemasından geçerek gösterilir.
- Girdiler diske yazılmaz; yalnız yerleşim saklanır. Gizli çıktı sekme kapanınca bellekten silinir.

## Test

```bash
npm test
```

```bash
npm run test:yerel
```

Uçtan uca test gerçek ikiliyi, gerçek merkezi ve gerçek becerileri kullanır (`webkit2gtk-driver`, `xvfb`, `imagemagick`, `x11-utils` gerekir):

```bash
SKILLPACK_RUNNER=/tam/yol/skillpack-factory/chain SKILLPACK_PYTHON=/tam/yol/python npm run test:uctan
```

`toplu-*` senaryoları örnek girdisi olan 237 görevin hepsini arayüzden çalıştırır. `public/ornek-girdiler.json` yalnız girdi içerir; sonuç her zaman merkezden gelir ve ekranda "örnek girdiyle üretildi" diye işaretlenir.

## Yeni bileşen eklemek

1. Bileşeni `src/bilesenler/` altına yazın, `kayit.tsx` ve `src/esleyici/bilesen-kaydi.json` içine aynı kimlikle ekleyin.
2. Özel çalışma alanıysa `src/esleyici/ozel-kayit.json` içinde aplikasyon kimliğine bağlayın.
3. Renk ve boyutu `src/tasarim/belirtec.css` değişkenlerinden alın. Test başka yerde renk kodu bulursa durur.

## Lisanslar

`npm run katalog`, npm ve cargo bağımlılıklarını `lisanslar/katalog.json` dosyasına yazar; izinli listede olmayan bir lisans derlemeyi durdurur. Lisans metinleri pakete girer. WebKitGTK ve GTK (LGPL) sistemden dinamik olarak bağlanır, pakete girmez.

## Bilinen sınırlar

- Harita altlığı yok: koordinatlar 10°'lik ızgara üzerinde gösterilir.
- Üç boyutlu model (OBJ, DXF) ve PDF önizlemesi yok; dosya olarak kaydedilir.
- Sesli komut yalnız İngilizce, en çok 1,5 saniyelik ses tanır: mevcut `speech-transcribe` becerisinin sınırıdır.
- Home Assistant bağlantısı yalnız okur.
- M ve G serisi 61 paket Runner'ın function profili dışında olduğundan çalıştırılamaz.
- 72 aplikasyon yalnız veriyi hazırlar; gerçek ortam işlemini yapmaz. Ekran bunu açıkça yazar.
- Görüntüden metin okuma (1.15) Ubuntu 22.04'te çalışmaz: `image-ocr` becerisinin hazır ikilisi glibc 2.38 ister. 24.04'te çalışır.
