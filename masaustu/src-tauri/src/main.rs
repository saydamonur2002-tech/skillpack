#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // WebKitGTK'nin DMABUF çizicisi NVIDIA sürücüsünde boş pencereye veya açılışta çökmeye yol açabiliyor.
    // İş parçacığı başlamadan ayarlanır; kullanıcının kendi değeri korunur.
    #[cfg(target_os = "linux")]
    if std::path::Path::new("/proc/driver/nvidia/version").exists() && std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        unsafe { std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1") };
    }
    skillpack_masaustu::calistir();
}
