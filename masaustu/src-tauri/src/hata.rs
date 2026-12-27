use serde::Serialize;

/// Arayüze giden tek hata biçimi: makinenin okuduğu kod ve insanın okuduğu neden.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Hata {
    pub kod: &'static str,
    pub neden: String,
}

pub type Sonuc<T> = Result<T, Hata>;

pub fn hata<T>(kod: &'static str, neden: impl Into<String>) -> Sonuc<T> {
    Err(Hata { kod, neden: neden.into() })
}

impl Hata {
    pub fn yeni(kod: &'static str) -> impl Fn(std::io::Error) -> Hata {
        move |e| Hata { kod, neden: e.to_string() }
    }
}
