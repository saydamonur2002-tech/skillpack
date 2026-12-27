//! Harici aplikasyon başlatıcısı. Liste derleme sırasında gömülür; arayüz yalnız `kimlik` gönderir.
//! Kabuk kullanılmaz ve tek olası parametre, kullanıcının yerel dosya penceresinde seçtiği dosyadır.
use serde::{Deserialize, Serialize};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use crate::hata::{hata, Hata, Sonuc};

#[derive(Debug, Clone, Deserialize)]
struct Liste { aplikasyonlar: Vec<Harici> }

#[derive(Debug, Clone, Deserialize)]
pub struct Harici {
    pub kimlik: String,
    pub ad: String,
    pub ikili: Vec<String>,
    pub flatpak: String,
    pub uzantilar: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Kurulum { pub kimlik: String, pub kurulu: bool, pub kaynak: Option<&'static str>, pub yol: Option<PathBuf> }

pub fn liste() -> Vec<Harici> {
    serde_json::from_str::<Liste>(include_str!("../../src/harici/harici-aplikasyonlar.json")).expect("gömülü liste").aplikasyonlar
}

pub fn bul(kimlik: &str) -> Sonuc<Harici> {
    match liste().into_iter().find(|h| h.kimlik == kimlik) {
        Some(h) => Ok(h),
        None => hata("HARICI_LISTEDE_YOK", kimlik),
    }
}

/// PATH değişkeni kullanılmaz; yalnız sistem dizinlerine bakılır.
pub fn dizinler() -> Vec<(&'static str, PathBuf)> {
    let mut d = vec![
        ("sistem", "/usr/bin".into()), ("sistem", "/usr/local/bin".into()), ("snap", "/snap/bin".into()),
        ("flatpak", "/var/lib/flatpak/exports/bin".into()),
    ];
    if let Some(ev) = std::env::var_os("HOME") {
        d.push(("flatpak", Path::new(&ev).join(".local/share/flatpak/exports/bin")));
    }
    d
}

fn calistirilabilir(p: &Path) -> bool {
    p.metadata().is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
}

pub fn kurulum(h: &Harici, dizinler: &[(&'static str, PathBuf)]) -> Kurulum {
    for (kaynak, d) in dizinler {
        let adlar: Vec<&String> = if *kaynak == "flatpak" { vec![&h.flatpak] } else { h.ikili.iter().collect() };
        if let Some(yol) = adlar.iter().map(|a| d.join(a)).find(|p| calistirilabilir(p)) {
            return Kurulum { kimlik: h.kimlik.clone(), kurulu: true, kaynak: Some(kaynak), yol: Some(yol) };
        }
    }
    Kurulum { kimlik: h.kimlik.clone(), kurulu: false, kaynak: None, yol: None }
}

pub fn dosya_denetle(h: &Harici, dosya: &Path) -> Sonuc<()> {
    let uzanti = dosya.extension().and_then(|u| u.to_str()).unwrap_or_default();
    if !dosya.is_absolute() || !dosya.is_file() { return hata("DOSYA_YOK", dosya.display().to_string()); }
    if !h.uzantilar.iter().any(|u| u.eq_ignore_ascii_case(uzanti)) {
        return hata("DOSYA_TURU_DESTEKLENMIYOR", format!("{} .{uzanti} dosyası açmaz", h.ad));
    }
    Ok(())
}

pub fn baslat(h: &Harici, dizinler: &[(&'static str, PathBuf)], dosya: Option<&Path>) -> Sonuc<u32> {
    let Some(yol) = kurulum(h, dizinler).yol else { return hata("HARICI_KURULU_DEGIL", h.ad.clone()) };
    if let Some(d) = dosya { dosya_denetle(h, d)?; }
    let mut cocuk = Command::new(yol).args(dosya)
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null())
        .spawn().map_err(Hata::yeni("HARICI_BASLAMADI"))?;
    let no = cocuk.id();
    std::thread::spawn(move || cocuk.wait());
    Ok(no)
}

#[cfg(test)]
mod test {
    use super::*;

    fn sahte(ad: &str, govde: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("skp-{}-{ad}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let p = d.join("blender");
        std::fs::write(&p, govde).unwrap();
        std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755)).unwrap();
        d
    }

    #[test]
    fn liste_yedi_aplikasyondur_ve_disina_cikilamaz() {
        assert_eq!(liste().len(), 7);
        for k in ["bash", "sh", "../blender", "blender;ls", ""] { assert_eq!(bul(k).unwrap_err().kod, "HARICI_LISTEDE_YOK"); }
        for h in liste() { for i in &h.ikili { assert!(i.bytes().all(|b| b.is_ascii_alphanumeric()), "{i}"); } }
    }

    #[test]
    fn kurulu_degilse_baslatilmaz_ve_calistirma_izni_aranir() {
        let h = bul("blender").unwrap();
        assert_eq!(baslat(&h, &[("sistem", "/yok".into())], None).unwrap_err().kod, "HARICI_KURULU_DEGIL");
        let d = sahte("izin", "");
        std::fs::set_permissions(d.join("blender"), std::fs::Permissions::from_mode(0o644)).unwrap();
        assert!(!kurulum(&h, &[("sistem", d)]).kurulu);
    }

    #[test]
    fn dosya_tek_parametre_olarak_kabuksuz_gecer() {
        let d = sahte("arg", "#!/bin/sh\nprintf '%s|' \"$#\" \"$1\" > \"$(dirname \"$0\")/cikti\"\n");
        let dosya = d.join("a b;$(touch kotu).blend");
        std::fs::write(&dosya, "").unwrap();
        let h = bul("blender").unwrap();
        baslat(&h, &[("sistem", d.clone())], Some(&dosya)).unwrap();
        let bekle = std::time::Instant::now();
        let yazilan = loop {
            let s = std::fs::read_to_string(d.join("cikti")).unwrap_or_default();
            if !s.is_empty() || bekle.elapsed().as_secs() > 5 { break s; }
            std::thread::sleep(std::time::Duration::from_millis(20));
        };
        assert_eq!(yazilan, format!("1|{}|", dosya.display()));
        assert!(!d.join("kotu").exists());
    }

    #[test]
    fn yanlis_dosya_turu_reddedilir() {
        let d = sahte("tur", "#!/bin/sh\n");
        let b = d.join("x.sh");
        std::fs::write(&b, "").unwrap();
        let h = bul("blender").unwrap();
        assert_eq!(dosya_denetle(&h, &b).unwrap_err().kod, "DOSYA_TURU_DESTEKLENMIYOR");
        assert_eq!(dosya_denetle(&h, Path::new("--python-expr")).unwrap_err().kod, "DOSYA_YOK");
    }
}
