/** Aplikasyon aktörü: ortak makine JSON'u + bu aplikasyonun koordinatörü. */
import { readFileSync } from 'node:fs';
import { assign, fromPromise, setup } from 'xstate';
import { KURTARMA_SINIRI } from './kurallar.mjs';

const MAKINE = JSON.parse(readFileSync(new URL('../makineler/zincir-app.machine.json', import.meta.url), 'utf8'));

/** Kalıcı kontrol noktası: makine bağlamının JSON alanları. Aktör başvurusu, saat ve sır üretimi içermez. */
export const bosBaglam = ({ kosu_id, app_id, girdi, izinler }) => ({
  kosu_id, app_id, girdi, izinler, adim_sirasi: 0, deneme: 1, sonuclar: {}, onay: null, durdur: false, kurtarma: 0, ciktilar: null, hata: null,
});

/**
 * @param koordinator  bu aplikasyonun Koordinator nesnesi
 * @param calistir     (istek, signal) => Promise<sonuç>; hata {kod, yer} taşır
 * @param bildir       merkeze olay: APP.YER_ISTE, APP.YER_BIRAK
 */
export function uygulamaMakinesi({ koordinator: k, calistir, bildir }) {
  const hataYaz = (bul) => assign({ hata: (a) => bul(a) });
  const makine = structuredClone(MAKINE);
  // JSON'a yazılamayan tek bağ: adım isteğini koordinatör kurar.
  makine.states.calisiyor.states.adimYurut.invoke.input = ({ context }) => context;
  makine.context = ({ input }) => input;
  return setup({
    actors: {
      beceriCalistir: fromPromise(async ({ input, signal }) => calistir(k.istekKur(input.adim_sirasi, input.girdi, input.sonuclar), signal)),
    },
    delays: {
      sureSiniri: () => k.tanim.hata.sure_siniri_ms,
      geriCekilme: ({ context }) => k.bekleme(context.deneme - 1),
    },
    guards: {
      kurtarmaSiniriAsildi: ({ context }) => context.kurtarma > KURTARMA_SINIRI,
      girdiGecersiz: ({ context }) => k.girdiDenetle(context.girdi) !== null,
      yetkiEksik: ({ context }) => k.yetkiDenetle(context.izinler) !== null,
      onayGerekli: ({ context }) => k.onayGerekli && context.onay === null,
      onaylayanVar: ({ event }) => typeof event.onaylayan === 'string' && event.onaylayan.trim() !== '',
      durdurmaIstendi: ({ context }) => context.durdur,
      adimKalmadi: ({ context }) => context.adim_sirasi >= k.adimlar.length,
      yenidenDenenebilir: ({ context, event }) => k.yenidenDenenir(event.error ?? {}, context.deneme),
      ciktiGecerli: ({ context }) => k.ciktiKur(context.girdi, context.sonuclar).hata === undefined,
    },
    actions: {
      yerIste: ({ context }) => bildir({ type: 'APP.YER_ISTE', kosu_id: context.kosu_id }),
      yeriBirak: ({ context }) => bildir({ type: 'APP.YER_BIRAK', kosu_id: context.kosu_id }),
      onayiYaz: assign({ onay: ({ event }) => ({ onaylayan: event.onaylayan }) }),
      durdurmayiIste: assign({ durdur: true }),
      durdurmayiKaldir: assign({ durdur: false }),
      denemeyiArtir: assign({ deneme: ({ context }) => context.deneme + 1 }),
      sonucuYaz: assign(({ context, event }) => ({
        sonuclar: { ...context.sonuclar, [k.adimlar[context.adim_sirasi].id]: event.output }, adim_sirasi: context.adim_sirasi + 1, deneme: 1,
      })),
      ciktiyiYaz: assign({ ciktilar: ({ context }) => k.ciktiKur(context.girdi, context.sonuclar).ciktilar }),
      kurtarmaHatasiniYaz: hataYaz(() => ({ kod: 'KURTARMA_SINIRI', yer: 'merkez' })),
      girdiHatasiniYaz: hataYaz(({ context }) => k.girdiDenetle(context.girdi)),
      yetkiHatasiniYaz: hataYaz(({ context }) => k.yetkiDenetle(context.izinler)),
      sureHatasiniYaz: hataYaz(() => ({ kod: 'SURE_SINIRI', yer: 'uygulama' })),
      ciktiHatasiniYaz: hataYaz(({ context }) => k.ciktiKur(context.girdi, context.sonuclar).hata),
      adimHatasiniYaz: hataYaz(({ context, event }) => ({
        kod: event.error?.kod ?? 'YURUTUCU_HATASI', yer: `steps.${k.adimlar[context.adim_sirasi].id}`, ...(event.error?.neden ? { neden: event.error.neden } : {}),
      })),
      iptaliYaz: hataYaz(() => ({ kod: 'CANCELLED', yer: 'kullanici' })),
      reddiYaz: hataYaz(() => ({ kod: 'ONAY_REDDEDILDI', yer: 'yetki.onay' })),
    },
  }).createMachine(makine);
}

/** {calisiyor:{adimYurut:{}}} → "calisiyor.adimYurut" */
export const durumYolu = (v) => (typeof v === 'string' ? v : Object.entries(v).map(([a, b]) => `${a}.${durumYolu(b)}`)[0]);
