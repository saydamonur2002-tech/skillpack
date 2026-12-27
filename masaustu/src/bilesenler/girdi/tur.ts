import type { Sema } from '../../esleyici/turler';
export interface GirdiOzellikleri { alan: string; id: string; sema: Sema; deger: any; koy: (v: any) => void; hassas: boolean; hatali: boolean; sutunlar: string[]; salt?: boolean }
