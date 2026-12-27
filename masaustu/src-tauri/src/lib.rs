//! Skillpack masaüstünün yerel katmanı. Arayüzün yapabildiği her şey aşağıdaki kapalı komut
//! listesidir; genel amaçlı dosya, kabuk veya ağ komutu yoktur.
mod ayar;
mod cihaz;
mod harici;
mod hata;
mod merkez;
mod tarayici;

use base64::Engine;
use hata::{hata, Hata, Sonuc};
use merkez::{Ileti, Komut, Merkez};
use serde::Serialize;
use std::path::PathBuf;
use tauri::{ipc::Channel, AppHandle, Manager, RunEvent, State, WebviewUrl};
use tauri_plugin_dialog::DialogExt;

const AYAR_DOSYASI: &str = "baglanti.json";

fn ayar_yolu(app: &AppHandle) -> Sonuc<PathBuf> {
    app.path().app_config_dir().map(|d| d.join(AYAR_DOSYASI)).map_err(|e| Hata { kod: "AYAR_OKUNAMADI", neden: e.to_string() })
}

#[derive(Serialize)]
struct BaglantiDurumu {
    ayar_dosyasi: PathBuf,
    hazir: bool,
    calisiyor: bool,
    eksikler: Vec<Hata>,
    depo: Option<PathBuf>,
    runner: Option<PathBuf>,
    kayit_sha256: Option<String>,
    izinler: [&'static str; 13],
}

#[tauri::command]
fn baglanti_durumu(app: AppHandle, m: State<Merkez>) -> Sonuc<BaglantiDurumu> {
    let ayar_dosyasi = ayar_yolu(&app)?;
    let (a, eksikler) = match ayar::oku(&ayar_dosyasi) {
        Ok(a) => { let e = ayar::dogrula(&a).err().unwrap_or_default(); (a, e) }
        Err(h) => (ayar::Ayar::default(), vec![h]),
    };
    Ok(BaglantiDurumu {
        ayar_dosyasi, hazir: eksikler.is_empty(), calisiyor: m.calisiyor(), eksikler,
        kayit_sha256: a.depo.as_deref().and_then(ayar::kayit_ozeti), depo: a.depo, runner: a.runner, izinler: merkez::IZINLER,
    })
}

#[tauri::command]
fn merkez_baslat(app: AppHandle, m: State<Merkez>, izinler: Vec<String>, kanal: Channel<Ileti>) -> Sonuc<()> {
    let b = ayar::dogrula(&ayar::oku(&ayar_yolu(&app)?)?).map_err(|e| e.into_iter().next().expect("en az bir eksik"))?;
    let kosular = app.path().app_data_dir().map_err(|e| Hata { kod: "DEPO_YAZILAMADI", neden: e.to_string() })?.join("kosular");
    m.baslat(&b, &kosular, &izinler, move |i| { let _ = kanal.send(i); })
}

#[tauri::command]
fn merkez_komut(m: State<Merkez>, komut: Komut) -> Sonuc<()> { m.gonder(&komut) }

#[tauri::command]
fn merkez_durdur(m: State<Merkez>, hemen: bool) -> Sonuc<()> { m.durdur(hemen) }

#[tauri::command]
fn harici_listele() -> Vec<harici::Kurulum> {
    let d = harici::dizinler();
    harici::liste().iter().map(|h| harici::kurulum(h, &d)).collect()
}

/// `dosya_sec` doğruysa dosyayı kullanıcı yerel pencereden seçer; arayüz yol gönderemez.
#[tauri::command]
async fn harici_baslat(app: AppHandle, kimlik: String, dosya_sec: bool) -> Sonuc<Option<u32>> {
    let h = harici::bul(&kimlik)?;
    let dosya = if dosya_sec {
        let uzantilar: Vec<&str> = h.uzantilar.iter().map(String::as_str).collect();
        match app.dialog().file().add_filter(&h.ad, &uzantilar).blocking_pick_file().and_then(|f| f.into_path().ok()) {
            Some(d) => Some(d),
            None => return Ok(None),
        }
    } else { None };
    harici::baslat(&h, &harici::dizinler(), dosya.as_deref()).map(Some)
}

/// Çıktıyı kullanıcının yerel pencerede seçtiği yere yazar. Vazgeçilirse `None` döner.
#[tauri::command]
async fn cikti_kaydet(app: AppHandle, ad: String, base64: String) -> Sonuc<Option<PathBuf>> {
    let bayt = base64::engine::general_purpose::STANDARD.decode(base64).map_err(|e| Hata { kod: "CIKTI_GECERSIZ", neden: e.to_string() })?;
    let Some(yol) = app.dialog().file().set_file_name(guvenli_ad(&ad)?).blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    std::fs::write(&yol, bayt).map_err(Hata::yeni("DOSYA_YAZILAMADI"))?;
    Ok(Some(yol))
}

fn guvenli_ad(ad: &str) -> Sonuc<&str> {
    if ad.is_empty() || ad.len() > 120 || ad.starts_with('.') || ad.contains(['/', '\\', '\0']) { return hata("DOSYA_ADI_GECERSIZ", ad); }
    Ok(ad)
}

#[tauri::command]
fn sistem_durumu() -> Sonuc<cihaz::SistemDurumu> { cihaz::sistem() }

#[tauri::command]
async fn ev_durumlari(app: AppHandle) -> Sonuc<Vec<cihaz::Varlik>> { cihaz::ev(ayar::oku(&ayar_yolu(&app)?)?.ev.as_ref()) }

#[tauri::command]
async fn tarayici_ac(app: AppHandle, kimlik: String, url: String, kutu: tarayici::Kutu) -> Sonuc<()> { tarayici::ac(&app, &kimlik, &url, kutu) }

#[tauri::command]
async fn tarayici_yerlestir(app: AppHandle, kimlik: String, kutu: tarayici::Kutu) -> Sonuc<()> { tarayici::yerlestir(&app, &kimlik, kutu) }

#[tauri::command]
async fn tarayici_islem(app: AppHandle, kimlik: String, islem: tarayici::Islem) -> Sonuc<()> { tarayici::islem(&app, &kimlik, islem) }

pub fn calistir() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Merkez::default())
        .invoke_handler(tauri::generate_handler![
            baglanti_durumu, merkez_baslat, merkez_komut, merkez_durdur, harici_listele, harici_baslat, cikti_kaydet,
            sistem_durumu, ev_durumlari, tarayici_ac, tarayici_yerlestir, tarayici_islem
        ])
        .setup(|app| {
            tauri::WebviewWindowBuilder::new(app, "ana", WebviewUrl::default())
                .title("Skillpack Masaüstü").inner_size(1440.0, 900.0).min_inner_size(960.0, 600.0)
                .decorations(false).background_color(tauri::window::Color(18, 21, 27, 255))
                .on_navigation(|u| matches!(u.scheme(), "tauri") || (cfg!(debug_assertions) && u.host_str() == Some("localhost")))
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("arayüz başlatılamadı")
        .run(|app, olay| if let RunEvent::Exit = olay { app.state::<Merkez>().oldur(); });
}

#[cfg(test)]
mod test {
    #[test]
    fn kayit_adi_dizin_iceremez() {
        assert!(super::guvenli_ad("rapor.xlsx").is_ok());
        for a in ["", "../x", "/etc/x", ".bashrc", "a\0b"] { assert!(super::guvenli_ad(a).is_err()); }
    }
}
