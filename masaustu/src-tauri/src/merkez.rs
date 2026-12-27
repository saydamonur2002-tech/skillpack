//! XState merkezine giden tek kapı. Bu katman yalnız sabit bir programı sabit parametrelerle
//! başlatır ve standart komutları satır satır iletir; beceri sırası ve durum mantığı burada yoktur.
use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};

use crate::ayar::Baglanti;
use crate::hata::{hata, Hata, Sonuc};

pub const IZINLER: [&str; 13] = [
    "ag", "ag_yonetimi", "cihaz", "dosya", "dosya_sistemi", "iletisim", "kisisel_veri", "kod_calistirma", "konum",
    "mali_kayit", "medya", "saglik_verisi", "veri",
];
const EN_BUYUK_KOMUT: usize = 1 << 20;
const EN_UZUN_SATIR: u64 = 64 << 20;

#[derive(Debug, Clone, Copy, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum KomutTuru { Baslat, Durdur, Devam, Iptal, Onayla, Reddet, Durum }

/// Arayüzden gelen komut. Bilinmeyen alan reddedilir; `bicim` alanını bu katman yazar.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Komut {
    pub komut: KomutTuru,
    pub kosu_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub girdi: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub onaylayan: Option<String>,
}

fn kimlik_mi(s: &str) -> bool {
    !s.starts_with('-') && (1..=64).contains(&s.len())
        && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Komutu denetler ve NDJSON satırına çevirir.
pub fn satir(k: &Komut) -> Sonuc<String> {
    if !kimlik_mi(&k.kosu_id) { return hata("KOMUT_GECERSIZ", "kosu_id"); }
    let baslat = k.komut == KomutTuru::Baslat;
    if baslat != k.app_id.is_some() || baslat != k.girdi.is_some() { return hata("KOMUT_GECERSIZ", "app_id/girdi"); }
    if k.app_id.as_deref().is_some_and(|a| a.len() > 128 || !kimlik_mi(&a[..a.len().min(64)])) {
        return hata("KOMUT_GECERSIZ", "app_id");
    }
    let onayla = k.komut == KomutTuru::Onayla;
    if onayla != k.onaylayan.as_ref().is_some_and(|o| !o.trim().is_empty()) { return hata("KOMUT_GECERSIZ", "onaylayan"); }
    let mut v = serde_json::to_value(k).expect("komut serileşir");
    v["bicim"] = "skillpack-komut/0.1".into();
    let s = v.to_string();
    if s.len() > EN_BUYUK_KOMUT { return hata("KOMUT_COK_BUYUK", format!("{} bayt", s.len())); }
    Ok(s + "\n")
}

pub fn izin_denetle(izinler: &[String]) -> Sonuc<String> {
    let mut l: Vec<&str> = Vec::new();
    for i in izinler {
        match IZINLER.iter().find(|x| *x == i) {
            Some(x) => l.push(x),
            None => return hata("IZIN_GECERSIZ", i.clone()),
        }
    }
    l.sort_unstable();
    l.dedup();
    Ok(l.join(","))
}

/// Merkezden arayüze giden ileti.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "tip", rename_all = "snake_case")]
pub enum Ileti {
    /// Merkezin yazdığı satır, değiştirilmeden.
    Olay { satir: String },
    Gunluk { satir: String },
    Kapandi { kod: Option<i32> },
}

struct Surec { cocuk: Arc<Mutex<Child>>, giris: ChildStdin }

#[derive(Default)]
pub struct Merkez(Mutex<Option<Surec>>);

impl Merkez {
    pub fn calisiyor(&self) -> bool {
        self.0.lock().unwrap().as_ref().is_some_and(|s| matches!(s.cocuk.lock().unwrap().try_wait(), Ok(None)))
    }

    pub fn baslat<F>(&self, b: &Baglanti, kosular: &Path, izinler: &[String], ilet: F) -> Sonuc<()>
    where F: Fn(Ileti) + Send + Sync + 'static {
        if self.calisiyor() { return hata("MERKEZ_ACIK", "merkez zaten çalışıyor"); }
        let izin = izin_denetle(izinler)?;
        std::fs::create_dir_all(kosular).map_err(Hata::yeni("DEPO_YAZILAMADI"))?;
        let mut cocuk = Command::new(&b.node)
            .arg(b.depo.join("aplikasyon/bin/skillpack-app.mjs"))
            .arg("--katalog").arg(b.depo.join("katalog"))
            .arg("--depo").arg(kosular)
            .args(["--es-zamanli", "4"])
            .arg(format!("--izin={izin}"))
            .current_dir(&b.depo)
            .env_clear()
            .envs(["HOME", "LANG", "TMPDIR", "XDG_RUNTIME_DIR"].iter().filter_map(|a| std::env::var_os(a).map(|v| (a, v))))
            .env("PATH", "/usr/local/bin:/usr/bin:/bin")
            .env("SKILLPACK_RUNNER", &b.runner)
            .env("SKILLPACK_PYTHON", &b.python)
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped())
            .spawn().map_err(Hata::yeni("MERKEZ_BASLAMADI"))?;
        let giris = cocuk.stdin.take().expect("stdin");
        let cikis = cocuk.stdout.take().expect("stdout");
        let gunluk = cocuk.stderr.take().expect("stderr");
        let cocuk = Arc::new(Mutex::new(cocuk));
        let ilet = Arc::new(ilet);
        let g = ilet.clone();
        std::thread::spawn(move || {
            for satir in BufReader::new(gunluk).lines().map_while(Result::ok) {
                g(Ileti::Gunluk { satir: satir.chars().take(2000).collect() });
            }
        });
        let c = cocuk.clone();
        std::thread::spawn(move || {
            let mut okur = BufReader::new(cikis);
            loop {
                let mut s = String::new();
                match okur.by_ref().take(EN_UZUN_SATIR).read_line(&mut s) {
                    Ok(n) if n > 0 => ilet(Ileti::Olay { satir: s.trim_end().to_owned() }),
                    _ => break,
                }
            }
            let kod = loop {
                match c.lock().unwrap().try_wait() {
                    Ok(Some(d)) => break d.code(),
                    Err(_) => break None,
                    Ok(None) => {}
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            };
            ilet(Ileti::Kapandi { kod });
        });
        *self.0.lock().unwrap() = Some(Surec { cocuk, giris });
        Ok(())
    }

    fn yaz(&self, s: &str) -> Sonuc<()> {
        match self.0.lock().unwrap().as_mut() {
            None => hata("MERKEZ_KAPALI", "merkez çalışmıyor"),
            Some(p) => p.giris.write_all(s.as_bytes()).and_then(|()| p.giris.flush()).map_err(Hata::yeni("MERKEZ_KAPALI")),
        }
    }

    pub fn gonder(&self, k: &Komut) -> Sonuc<()> { self.yaz(&satir(k)?) }

    /// Merkeze kapanma komutu verir; `hemen` süren koşuları iptal eder. Bitiş `Kapandi` iletisiyle gelir.
    pub fn durdur(&self, hemen: bool) -> Sonuc<()> {
        self.yaz(&format!("{{\"bicim\":\"skillpack-komut/0.1\",\"komut\":\"kapat\",\"hemen\":{hemen}}}\n"))
    }

    /// Pencere kapanırken: yarım koşular diskteki kontrol noktasından sonraki açılışta sürer.
    pub fn oldur(&self) {
        if let Some(s) = self.0.lock().unwrap().take() {
            let mut c = s.cocuk.lock().unwrap();
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use serde_json::json;

    fn komut(v: serde_json::Value) -> Result<String, String> {
        let k: Komut = serde_json::from_value(v).map_err(|e| e.to_string())?;
        satir(&k).map_err(|h| h.kod.into())
    }

    #[test]
    fn gecerli_komut_tek_satir_olur() {
        let s = komut(json!({"komut":"baslat","kosu_id":"k-1","app_id":"gorev-5-1","girdi":{"a":"x\ny"}})).unwrap();
        assert_eq!(s.matches('\n').count(), 1);
        assert!(s.contains("skillpack-komut/0.1"));
    }

    #[test]
    fn keyfi_komut_ve_alan_reddedilir() {
        for v in [
            json!({"komut":"kabuk","kosu_id":"k-1"}),
            json!({"komut":"iptal","kosu_id":"k-1","izinler":["ag"]}),
            json!({"komut":"iptal","kosu_id":"../k"}),
            json!({"komut":"iptal","kosu_id":"-k"}),
            json!({"komut":"iptal","kosu_id":"k","app_id":"a"}),
            json!({"komut":"baslat","kosu_id":"k-1","app_id":"gorev-5-1"}),
            json!({"komut":"baslat","kosu_id":"k-1","app_id":"../../x","girdi":{}}),
            json!({"komut":"onayla","kosu_id":"k-1"}),
            json!({"komut":"onayla","kosu_id":"k-1","onaylayan":" "}),
        ] { assert!(komut(v.clone()).is_err(), "{v}"); }
    }

    #[test]
    fn izin_listesi_kapali_kumedir() {
        assert_eq!(izin_denetle(&["veri".into(), "ag".into(), "veri".into()]).unwrap(), "ag,veri");
        assert_eq!(izin_denetle(&["veri,ag".into()]).unwrap_err().kod, "IZIN_GECERSIZ");
        assert_eq!(izin_denetle(&["--depo".into()]).unwrap_err().kod, "IZIN_GECERSIZ");
    }
}
