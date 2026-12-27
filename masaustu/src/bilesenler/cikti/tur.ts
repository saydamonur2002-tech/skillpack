import type { Sema } from '../../esleyici/turler';
export interface CiktiOzellikleri { alan: string; deger: any; sema: Sema; /** Alanın içinden geldiği bütün kayıt */ tumu: Record<string, any>; girdi: Record<string, any> }
