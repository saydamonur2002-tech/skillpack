//! Yerel, salt okunur bilgiler: sistem durumu ve Home Assistant varlıkları. Değer uydurulmaz;
//! okunamayan her şey hata olarak döner.
use serde::Serialize;
use std::os::unix::fs::PermissionsExt;
use std::time::Duration;

use crate::ayar::EvAyari;
use crate::hata::{hata, Hata, Sonuc};

#[derive(Debug, Serialize)]
pub struct SistemDurumu {
    pub islemci_mesgul: u64,
    pub islemci_toplam: u64,
    pub bellek_toplam_kib: u64,
    pub bellek_bos_kib: u64,
    pub acik_kalma_sn: u64,
    pub yuk_1dk: f64,
}

fn proc(yol: &str) -> Sonuc<String> { std::fs::read_to_string(yol).map_err(Hata::yeni("SISTEM_OKUNAMADI")) }

/// İşlemci sayaçları birikimlidir; yüzdeyi iki okuma arasındaki farktan arayüz hesaplar.
pub fn sistem() -> Sonuc<SistemDurumu> {
    coz(&proc("/proc/stat")?, &proc("/proc/meminfo")?, &proc("/proc/uptime")?, &proc("/proc/loadavg")?)
        .ok_or(Hata { kod: "SISTEM_OKUNAMADI", neden: "beklenmeyen /proc biçimi".into() })
}

fn coz(stat: &str, mem: &str, up: &str, load: &str) -> Option<SistemDurumu> {
    let s: Vec<u64> = stat.lines().next()?.split_whitespace().skip(1).take(8).map(|x| x.parse().ok()).collect::<Option<_>>()?;
    let toplam: u64 = s.iter().sum();
    let kib = |ad: &str| mem.lines().find(|l| l.starts_with(ad))?.split_whitespace().nth(1)?.parse().ok();
    Some(SistemDurumu {
        islemci_mesgul: toplam - s.get(3)? - s.get(4)?,
        islemci_toplam: toplam,
        bellek_toplam_kib: kib("MemTotal:")?,
        bellek_bos_kib: kib("MemAvailable:")?,
        acik_kalma_sn: up.split('.').next()?.parse().ok()?,
        yuk_1dk: load.split_whitespace().next()?.parse().ok()?,
    })
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Varlik { pub kimlik: String, pub ad: String, pub durum: String, pub birim: Option<String> }

/// Home Assistant REST ucu: GET /api/states. Yalnız okur; cihaz çalıştırmaz.
pub fn ev(ayar: Option<&EvAyari>) -> Sonuc<Vec<Varlik>> {
    let Some(a) = ayar else { return hata("EV_AYARLANMADI", "baglanti.json içinde `ev` bölümü yok") };
    if !a.adres.starts_with("http://") && !a.adres.starts_with("https://") { return hata("EV_ADRESI_GECERSIZ", "http(s) olmalı"); }
    let m = a.belirtec_dosyasi.metadata().map_err(Hata::yeni("EV_BELIRTECI_OKUNAMADI"))?;
    if m.permissions().mode() & 0o077 != 0 { return hata("EV_BELIRTECI_ACIKTA", "belirteç dosyasını yalnız sahibi okuyabilmeli (chmod 600)"); }
    let belirtec = std::fs::read_to_string(&a.belirtec_dosyasi).map_err(Hata::yeni("EV_BELIRTECI_OKUNAMADI"))?;
    let cagri = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(5))).max_redirects(0).build().new_agent()
        .get(format!("{}/api/states", a.adres.trim_end_matches('/')))
        .header("Authorization", format!("Bearer {}", belirtec.trim())).call();
    let ag = |e: ureq::Error| Hata { kod: "EV_BAGLANAMADI", neden: e.to_string() };
    let v: Vec<serde_json::Value> = cagri.map_err(ag)?.body_mut().with_config().limit(8 << 20).read_json().map_err(ag)?;
    let metin = |x: &serde_json::Value| x.as_str().map(str::to_owned);
    Ok(v.iter().filter_map(|e| {
        let kimlik = metin(&e["entity_id"])?;
        Some(Varlik {
            ad: metin(&e["attributes"]["friendly_name"]).unwrap_or_else(|| kimlik.clone()),
            durum: metin(&e["state"])?, birim: metin(&e["attributes"]["unit_of_measurement"]), kimlik,
        })
    }).collect())
}

#[cfg(test)]
mod test {
    use super::*;
    use std::io::{Read, Write};

    #[test]
    fn gercek_proc_okunur() {
        let s = sistem().unwrap();
        assert!(s.bellek_toplam_kib > s.bellek_bos_kib && s.islemci_toplam > s.islemci_mesgul);
        assert!(coz("bozuk", "", "", "").is_none());
    }

    /// Yerel bir HTTP ucuyla protokol denetimi; gerçek bir Home Assistant kurulumu denenmiş sayılmaz.
    #[test]
    fn ev_istegi_belirteci_gonderir_ve_yaniti_cozer() {
        let d = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let adres = format!("http://{}", d.local_addr().unwrap());
        let is = std::thread::spawn(move || {
            let (mut c, _) = d.accept().unwrap();
            let mut b = [0u8; 4096];
            let n = c.read(&mut b).unwrap();
            let g = r#"[{"entity_id":"sensor.oda","state":"21.5","attributes":{"friendly_name":"Oda","unit_of_measurement":"°C"}},{"bozuk":1}]"#;
            write!(c, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{g}", g.len()).unwrap();
            String::from_utf8_lossy(&b[..n]).into_owned()
        });
        let p = std::env::temp_dir().join(format!("skp-ev-{}", std::process::id()));
        std::fs::write(&p, "gizli\n").unwrap();
        std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o644)).unwrap();
        let a = EvAyari { adres, belirtec_dosyasi: p.clone() };
        assert_eq!(ev(Some(&a)).unwrap_err().kod, "EV_BELIRTECI_ACIKTA");
        std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o600)).unwrap();
        assert_eq!(ev(Some(&a)).unwrap(), [Varlik { kimlik: "sensor.oda".into(), ad: "Oda".into(), durum: "21.5".into(), birim: Some("°C".into()) }]);
        let istek = is.join().unwrap().to_lowercase();
        assert!(istek.starts_with("get /api/states ") && istek.contains("authorization: bearer gizli"));
        assert_eq!(ev(None).unwrap_err().kod, "EV_AYARLANMADI");
    }
}
