fn main() {
    // Listelenen her komut izin gerektirir; izinler yalnız "ana" penceresine verilir (capabilities/ana.json).
    let komutlar = &[
        "baglanti_durumu", "merkez_baslat", "merkez_komut", "merkez_durdur", "harici_listele", "harici_baslat",
        "cikti_kaydet", "sistem_durumu", "ev_durumlari", "tarayici_ac", "tarayici_yerlestir", "tarayici_islem",
    ];
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(komutlar)),
    )
    .expect("tauri yapı adımı");
}
