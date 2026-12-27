/** Yerel katmana açılan tek kapı. Tauri dışında (düz tarayıcıda) hiçbir şey taklit edilmez. */
import { Channel, invoke } from '@tauri-apps/api/core';

export interface Hata { kod: string; neden: string }
export const masaustundeMi = () => '__TAURI_INTERNALS__' in window;

export async function cagir<T>(komut: string, arg: Record<string, unknown> = {}): Promise<T> {
  if (!masaustundeMi()) throw { kod: 'MASAUSTU_DEGIL', neden: 'Bu işlem yalnız Tauri masaüstü aplikasyonunda çalışır.' } satisfies Hata;
  return invoke<T>(komut, arg);
}
export const hataOl = (e: unknown): Hata =>
  e && typeof e === 'object' && 'kod' in e ? (e as Hata) : { kod: 'BEKLENMEYEN', neden: String(e) };
export { Channel };
