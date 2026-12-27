export const base64Bayt = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const hexBayt = (s: string) => Uint8Array.from({ length: s.length >> 1 }, (_, i) => parseInt(s.slice(i * 2, i * 2 + 2), 16));
export const baytHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function baytBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const metinBase64 = (s: string) => baytBase64(new TextEncoder().encode(s));
export const boyut = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** Dosya türünü içeriğin ilk baytlarından tanır; tanınmazsa .bin kalır. */
export function uzanti(b: Uint8Array): string {
  const bas = Array.from(b.slice(0, 8), (x) => String.fromCharCode(x)).join('');
  if (bas.startsWith('%PDF')) return 'pdf';
  if (bas.startsWith('PK\x03\x04')) return 'zip';
  if (bas.startsWith('\x89PNG')) return 'png';
  if (bas.startsWith('\xff\xd8\xff')) return 'jpg';
  if (bas.startsWith('GIF8')) return 'gif';
  if (bas.startsWith('RIFF')) return 'wav';
  if (bas.startsWith('\x1f\x8b')) return 'gz';
  if (bas.startsWith('YUV4MPEG')) return 'y4m';
  return 'bin';
}
