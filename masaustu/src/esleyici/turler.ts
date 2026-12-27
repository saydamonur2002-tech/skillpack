export type Sema = { [k: string]: any };

export interface AppKaydi {
  app_id: string; tur: 'gorev' | 'beceri' | 'sektor'; ad: string; aciklama: string; kategori: string; kayit: string;
  koordinator: { kimlik: string; alan: string; kuyruk: string };
  plan: { ad: string; surum: string; sha256: string };
  beceriler: { ad: string; surum: string }[];
  girdi_semasi: Sema; cikti_semasi: Sema;
  yetki: { gerekli: string[]; onay: 'yok' | 'acik_onay' };
  ortam_islemleri: string[];
  hassas: string[];
  arayuz: { ui_kind: UiKind; ui_template: Sablon; ekran: string | null; kontroller: Record<string, string>; aciklamalar: Record<string, string> };
}
export type UiKind = 'widget' | 'uygulama' | 'form' | 'arka_plan' | 'tarayici' | 'sohbet';
export type Sablon = 'widget' | 'form' | 'tablo' | 'belge' | 'grafik' | 'zaman_cizgisi' | 'harita' | 'tuval' | 'konsol' | 'dosya_secici' | 'kod';

/** A basit widget, B etkileşimli widget, C mini aplikasyon, D tam aplikasyon (E: harici aplikasyon listesi). */
export type ArayuzTuru = 'A' | 'B' | 'C' | 'D';
export type Yerlesim = 'widget' | 'form' | 'calisma_alani' | 'konsol' | 'arka_plan';

export interface GirdiEsleme { alan: string; bilesen: string; hassas: boolean; genis: boolean; tablo?: string }
/** `alan` "*" ise bileşen çıktının bütününü alır (örn. enlem ve boylam ayrı alanlardaysa). */
export interface CiktiEsleme { alan: string; gorunumler: string[] }
export interface AnaGorunum { kaynak: 'girdi' | 'cikti'; alan: string; gorunum: string }

export interface ArayuzPlani {
  bicim: 'skillpack-arayuz-plani/0.1';
  app_id: string; ad: string; tur: ArayuzTuru; yerlesim: Yerlesim;
  sablon: { katalog: Sablon; uygulanan: Sablon; neden: string | null };
  girdiler: GirdiEsleme[]; ciktilar: CiktiEsleme[]; ana: AnaGorunum | null; ozel: string | null;
  baglanti: { koordinator: string; plan: string; plan_sha256: string; izinler: string[]; onay: 'yok' | 'acik_onay' };
  yapmadiklari: string[];
  /** Mevcut planda gizli işaretlenmemiş ama gizli değer taşıyan alanlar: arayüz maskeler ve uyarır. */
  isaretsiz_gizli: string[];
}
