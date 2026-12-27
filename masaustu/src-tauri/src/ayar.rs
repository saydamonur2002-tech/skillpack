//! Bağlantı ayarı. Ayar dosyası yoksa paketin kendi merkezi, Runner servisi, Python'u ve Node'u
//! kullanılır; dosya yalnız geliştirme deposuna bağlanmak içindir. Çalıştırılabilir yollar yalnız kullanıcının ayar dosyasından veya ortamdan
//! gelir; arayüz (web görünümü) bu yolları okuyabilir ama değiştiremez.
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

use crate::hata::{hata, Hata, Sonuc};

const PAKET: &str = "/usr/lib/skillpack-masaustu";
const ISTEMCI: &str = "bin/skillpack-runner-istemci";
const SOKET: &str = "/run/skillpack/runner.sock";

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields, default)]
pub struct Ayar {
    /// skillpack deposu (içinde `aplikasyon/` ve `katalog/`)
    pub depo: Option<PathBuf>,
    /// Runner: skillpack-factory/chain dizini
    pub runner: Option<PathBuf>,
    pub python: Option<PathBuf>,
    pub node: Option<PathBuf>,
    pub ev: Option<EvAyari>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct EvAyari {
    pub adres: String,
    /// Home Assistant uzun ömürlü erişim belirtecini tutan dosya (yalnız sahibi okuyabilmeli)
    pub belirtec_dosyasi: PathBuf,
}

pub fn oku(dosya: &Path) -> Sonuc<Ayar> {
    let mut ayar = match std::fs::read(dosya) {
        Ok(b) => serde_json::from_slice(&b).map_err(|e| Hata { kod: "AYAR_GECERSIZ", neden: e.to_string() })?,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ayar::default(),
        Err(e) => return hata("AYAR_OKUNAMADI", e.to_string()),
    };
    let ortam = |ad: &str| std::env::var_os(ad).map(PathBuf::from);
    ayar.depo = ortam("SKILLPACK_DEPO").or(ayar.depo);
    ayar.runner = ortam("SKILLPACK_RUNNER").or(ayar.runner);
    paketi_uygula(&mut ayar, Path::new(PAKET));
    ayar.python = ortam("SKILLPACK_PYTHON").or(ayar.python).or_else(|| ilk(&["/usr/bin/python3"]));
    ayar.node = ortam("SKILLPACK_NODE").or(ayar.node).or_else(|| ilk(&["/usr/bin/node", "/usr/local/bin/node"]));
    Ok(ayar)
}

/// Depo ve Runner hiç ayarlanmamışsa paketli kurulum kullanılır; parçalar iki kurulum arasında karışmaz.
fn paketi_uygula(ayar: &mut Ayar, paket: &Path) {
    if ayar.depo.is_some() || ayar.runner.is_some() || !paket.join(ISTEMCI).is_file() { return; }
    ayar.depo = Some(paket.into());
    ayar.runner = Some(paket.join("runner"));
    ayar.python = Some(paket.join(ISTEMCI));
    ayar.node = Some(paket.join("node/bin/node"));
}

fn ilk(adaylar: &[&str]) -> Option<PathBuf> {
    adaylar.iter().map(PathBuf::from).find(|p| p.is_file())
}

/// Bütün yolları doğrulanmış bağlantı.
#[derive(Debug, Clone)]
pub struct Baglanti {
    pub depo: PathBuf,
    pub runner: PathBuf,
    pub python: PathBuf,
    pub node: PathBuf,
}

/// Eksiklerin hepsini birlikte bildirir; ilk hatada durmaz.
pub fn dogrula(ayar: &Ayar) -> Result<Baglanti, Vec<Hata>> {
    let mut eksik = Vec::new();
    let mut yol = |deger: &Option<PathBuf>, kod: &'static str, ad: &str, alt: &str| -> PathBuf {
        match deger {
            None => eksik.push(Hata { kod, neden: format!("{ad} ayarlanmamış") }),
            Some(p) if !p.is_absolute() => eksik.push(Hata { kod, neden: format!("{ad} tam yol olmalı") }),
            Some(p) => {
                // join("") yolun sonuna "/" ekler ve dosyayı bulunamaz kılar.
                let aranan = if alt.is_empty() { p.clone() } else { p.join(alt) };
                if aranan.exists() { return p.clone(); }
                eksik.push(Hata { kod, neden: format!("bulunamadı: {}", aranan.display()) });
            }
        }
        PathBuf::new()
    };
    let b = Baglanti {
        depo: yol(&ayar.depo, "DEPO_YOK", "skillpack deposu", "aplikasyon/bin/skillpack-app.mjs"),
        runner: yol(&ayar.runner, "RUNNER_YOK", "Runner dizini", "skillchain"),
        python: yol(&ayar.python, "PYTHON_YOK", "Python yorumlayıcısı", ""),
        node: yol(&ayar.node, "NODE_YOK", "Node.js", ""),
    };
    if eksik.is_empty() && !b.depo.join("aplikasyon/node_modules/xstate").is_dir() {
        eksik.push(Hata { kod: "BAGIMLILIK_YOK", neden: "aplikasyon dizininde `npm ci` çalıştırılmamış".into() });
    }
    if b.python.ends_with(ISTEMCI) && !Path::new(SOKET).exists() {
        eksik.push(Hata { kod: "RUNNER_SERVISI_KAPALI", neden: "Runner servisi çalışmıyor. Uçbirimde açın: sudo systemctl enable --now skillpack-runner.socket".into() });
    }
    if eksik.is_empty() { Ok(b) } else { Err(eksik) }
}

/// Arayüzün paketlediği katalogla bağlı deponun kataloğu aynı mı sorusuna yanıt verir.
pub fn kayit_ozeti(depo: &Path) -> Option<String> {
    let bayt = std::fs::read(depo.join("aplikasyon/kayitlar.json")).ok()?;
    Some(Sha256::digest(bayt).iter().map(|b| format!("{b:02x}")).collect())
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn eksiklerin_hepsi_bildirilir() {
        let kodlar: Vec<_> = dogrula(&Ayar::default()).unwrap_err().iter().map(|h| h.kod).collect();
        assert_eq!(kodlar, ["DEPO_YOK", "RUNNER_YOK", "PYTHON_YOK", "NODE_YOK"]);
    }

    #[test]
    fn var_olan_yorumlayici_dosyasi_bulunur() {
        let a = Ayar { python: Some(std::env::current_exe().unwrap()), ..Default::default() };
        assert!(dogrula(&a).unwrap_err().iter().all(|h| h.kod != "PYTHON_YOK"));
    }

    #[test]
    fn paketli_kurulum_ayarsiz_calisir_ama_ayari_ezmez() {
        let d = std::env::temp_dir().join(format!("skillpack-paket-{}", std::process::id()));
        std::fs::create_dir_all(d.join("bin")).unwrap();
        let mut a = Ayar::default();
        paketi_uygula(&mut a, &d);
        assert!(a.depo.is_none(), "eksik paket kullanılmaz");
        std::fs::write(d.join(ISTEMCI), "").unwrap();
        paketi_uygula(&mut a, &d);
        assert_eq!((a.depo.as_deref(), a.python), (Some(d.as_path()), Some(d.join(ISTEMCI))));
        let mut a = Ayar { depo: Some("/gelistirme".into()), ..Default::default() };
        paketi_uygula(&mut a, &d);
        assert!(a.depo == Some("/gelistirme".into()) && a.python.is_none() && a.runner.is_none());
        std::fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn goreli_yol_ve_bilinmeyen_alan_reddedilir() {
        let a = Ayar { depo: Some("depo".into()), ..Default::default() };
        assert!(dogrula(&a).unwrap_err()[0].neden.contains("tam yol"));
        assert!(serde_json::from_str::<Ayar>(r#"{"komut":"rm"}"#).is_err());
    }
}
