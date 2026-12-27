//! Merkezi tarayıcı: ana pencerenin içine yerleşen ayrı web görünümleri. Bu görünümlerin
//! yerel komut yetkisi yoktur (capabilities yalnız "ana" görünümünü kapsar).
use serde::Deserialize;
use tauri::{webview::NewWindowResponse, AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl};

use crate::hata::{hata, Hata, Sonuc};

#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Kutu { x: f64, y: f64, w: f64, h: f64 }

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Islem { Geri, Ileri, Yenile, Goster, Gizle, Kapat }

fn tauri_hatasi(e: impl std::fmt::Display) -> Hata { Hata { kod: "TARAYICI_HATASI", neden: e.to_string() } }

pub fn etiket(kimlik: &str) -> Sonuc<String> {
    if kimlik.is_empty() || kimlik.len() > 48 || !kimlik.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
        return hata("KIMLIK_GECERSIZ", "tarayıcı kimliği");
    }
    Ok(format!("tarayici-{kimlik}"))
}

fn yerel_mi(u: &Url) -> bool { matches!(u.host_str(), Some("localhost" | "127.0.0.1" | "[::1]")) }

/// https zorunludur; http yalnız bu bilgisayardaki adresler içindir. file:, data:, javascript: açılmaz.
pub fn adres(s: &str) -> Sonuc<Url> {
    match Url::parse(s) {
        Ok(u) if u.scheme() == "https" || (u.scheme() == "http" && yerel_mi(&u)) => Ok(u),
        _ => hata("ADRES_DESTEKLENMIYOR", "yalnız https adresleri açılır"),
    }
}

fn gorunum(app: &AppHandle, kimlik: &str) -> Sonuc<Webview> {
    match app.get_webview(&etiket(kimlik)?) { Some(w) => Ok(w), None => hata("TARAYICI_YOK", kimlik) }
}

pub fn ac(app: &AppHandle, kimlik: &str, url: &str, k: Kutu) -> Sonuc<()> {
    let (etiket, url) = (etiket(kimlik)?, adres(url)?);
    if let Some(w) = app.get_webview(&etiket) { return w.navigate(url).map_err(tauri_hatasi); }
    let Some(pencere) = app.get_window("ana") else { return hata("TARAYICI_HATASI", "ana pencere yok") };
    let (uyg, kim) = (app.clone(), kimlik.to_owned());
    let yapici = tauri::webview::WebviewBuilder::new(&etiket, WebviewUrl::External(url))
        .incognito(true)
        .on_navigation(|u| adres(u.as_str()).is_ok())
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .on_page_load(move |w, y| {
            let _ = uyg.emit_to("ana", "tarayici", serde_json::json!({
                "kimlik": kim, "url": w.url().map(|u| u.to_string()).unwrap_or_default(),
                "yukleniyor": matches!(y.event(), tauri::webview::PageLoadEvent::Started),
            }));
        });
    pencere.add_child(yapici, LogicalPosition::new(k.x, k.y), LogicalSize::new(k.w.max(1.0), k.h.max(1.0))).map_err(tauri_hatasi)?;
    Ok(())
}

pub fn yerlestir(app: &AppHandle, kimlik: &str, k: Kutu) -> Sonuc<()> {
    let w = gorunum(app, kimlik)?;
    w.set_position(LogicalPosition::new(k.x, k.y)).map_err(tauri_hatasi)?;
    w.set_size(LogicalSize::new(k.w.max(1.0), k.h.max(1.0))).map_err(tauri_hatasi)
}

pub fn islem(app: &AppHandle, kimlik: &str, i: Islem) -> Sonuc<()> {
    let w = gorunum(app, kimlik)?;
    match i {
        Islem::Geri => w.eval("history.back()"),
        Islem::Ileri => w.eval("history.forward()"),
        Islem::Yenile => w.reload(),
        Islem::Goster => w.show(),
        Islem::Gizle => w.hide(),
        Islem::Kapat => w.close(),
    }.map_err(tauri_hatasi)
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn yalniz_guvenli_adresler() {
        for u in ["https://example.org/a", "http://localhost:8123/", "http://127.0.0.1:9/"] { assert!(adres(u).is_ok(), "{u}"); }
        for u in ["http://example.org", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "tauri://localhost", "http://localhost.kotu.org", "x"] {
            assert!(adres(u).is_err(), "{u}");
        }
        assert!(etiket("a-1").is_ok() && etiket("../ana").is_err() && etiket("").is_err());
    }
}
