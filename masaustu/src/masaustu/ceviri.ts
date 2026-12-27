import { I18nLabel as E } from 'flexlayout-react';

/** Pencere yöneticisinin bütün metinleri. `Record` türü eksik çeviriyi derlemede yakalar. */
export const CEVIRI: Record<E, string> = {
  [E.Close_Tab]: 'Sekmeyi kapat', [E.Pinned_Tab]: 'Sabitlendi', [E.Rename_Tab]: 'Sekmeyi yeniden adlandır', [E.Close_Tabset]: 'Sekme grubunu kapat', [E.Active_Tabset]: 'Etkin sekme grubu',
  [E.Move_Tabset]: 'Sekme grubunu taşı', [E.Move_Tabs]: 'Sekmeleri taşı (?)', [E.Move_Group]: 'Grubu taşı (?)', [E.Maximize]: 'Büyüt', [E.Restore]: 'Geri al',
  [E.Popout_Tab]: 'Yeni pencereye al', [E.Popout_Tab_Float]: 'Yüzen pencereye ayır', [E.Popout_Float_To_Window]: 'Yeni pencereye al', [E.Dock_Float_To_Layout]: 'Yerleşime geri tak', [E.Dock_Float_Tabs]: 'Sekmeleri tak (?)',
  [E.Overflow_Menu_Tooltip]: 'Gizli sekmeler', [E.Splitter]: 'Bölme çizgisi', [E.Error_rendering_component]: 'Bu bölüm gösterilemedi', [E.Error_rendering_component_retry]: 'Yeniden dene', [E.Popout_Window_Name]: 'Skillpack penceresi',
  [E.Menu_Rename]: 'Yeniden adlandır', [E.Menu_Pin]: 'Sabitle', [E.Menu_Unpin]: 'Sabitlemeyi kaldır', [E.Menu_Popout]: 'Yeni pencereye al', [E.Menu_Float]: 'Yüzen pencereye ayır',
  [E.Menu_Popout_Tabset]: 'Grubu yeni pencereye al', [E.Menu_Float_Tabset]: 'Grubu yüzen pencereye ayır', [E.Menu_Maximize]: 'Büyüt', [E.Menu_Restore]: 'Geri al', [E.Menu_Overlay]: 'Üstte göster', [E.Menu_Split]: 'Yanda göster',
  [E.Menu_Close_All]: 'Hepsini kapat', [E.Menu_Close_Right]: 'Sağdakileri kapat', [E.Menu_Close_Others]: 'Diğerlerini kapat', [E.Menu_Add_To_New_Group]: 'Yeni gruba ekle', [E.Menu_Add_To_Group]: 'Gruba ekle',
  [E.Menu_Remove_From_Group]: 'Gruptan çıkar', [E.Menu_Ungroup]: 'Grubu dağıt', [E.Menu_Expand]: 'Genişlet', [E.Menu_Collapse]: 'Daralt', [E.Rename_Group]: 'Grubu yeniden adlandır', [E.Group_Color]: 'Grup rengi',
  [E.Group_Pill_Tooltip]: 'Sekme grubu', [E.Group_Name_Label]: 'Ad', [E.Group_Name_Placeholder]: 'Grup adı', [E.Group_Color_N]: 'Grup rengi', [E.Group_Default_Name]: 'Grup',
};
