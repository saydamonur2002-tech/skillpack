/**
 * Merkezi XState mekanizması. Her koşu ayrı bir XState aktörüdür; merkez yalnız olay iletir,
 * çalışma yerini sırayla dağıtır, durumu yazar ve standart olay üretir. Beceri içeriğini bilmez.
 */
import { readFileSync } from 'node:fs';
import { assign, createActor, enqueueActions, setup } from 'xstate';
import { hataKaydi, KAYIT_BICIMI, kanonik, OLAY_BICIMI, sha256 } from './kurallar.mjs';
import { bosBaglam, durumYolu, uygulamaMakinesi } from './uygulama.mjs';

const MAKINE = JSON.parse(readFileSync(new URL('../makineler/merkez.machine.json', import.meta.url), 'utf8'));
const KOSU_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SONLAR = new Set(['tamamlandi', 'basarisiz', 'iptal']);
const KOMUT = { durdur: 'DURDUR', devam: 'DEVAM', iptal: 'IPTAL', onayla: 'ONAYLA', reddet: 'REDDET' };

/**
 * @param katalog   AppKatalogu
 * @param depo      DosyaDeposu | BellekDeposu
 * @param kopru     {calistir(istek, signal), kapat()}: adım yürütücü (KopruHavuzu)
 * @param izinler   bu merkezin verebildiği izinler (komut izin yükseltemez)
 * @param esZamanli aynı anda çalışan aplikasyon sınırı
 * @param olay      standart olay alıcısı
 * @param saat      XState saati (testte sahte saat verilebilir)
 */
export function merkezKur({ katalog, depo, kopru, izinler = [], esZamanli = 4, olay = () => {}, saat }) {
  if (!Number.isInteger(esZamanli) || esZamanli < 1) throw new RangeError('esZamanli en az 1 olmalı');
  const izinListesi = [...izinler].sort();
  const eskiler = depo.oku();
  const bitenler = new Map(eskiler.filter((k) => SONLAR.has(k.durum)).map((k) => [k.kosu_id, k]));
  const sayac = new Map();

  const yayimla = (tur, kosu_id, app_id, alanlar) => {
    const sira = (sayac.get(kosu_id) ?? 0) + 1;
    sayac.set(kosu_id, sira);
    olay({ bicim: OLAY_BICIMI, tur, kosu_id, app_id, sira, ...alanlar });
  };

  /** Aktörü kurar ve izler. Kalıcı kayıt her değişimde, olaydan önce yazılır. */
  const aktorKur = (spawn, baglam, bildir) => {
    const k = katalog.koordinator(baglam.app_id);
    const ref = spawn(uygulamaMakinesi({ koordinator: k, calistir: (istek, signal) => kopru.calistir(istek, signal), bildir }), { id: `app-${baglam.kosu_id}`, input: baglam });
    let onceki = '';
    ref.subscribe((s) => {
      const yol = durumYolu(s.value);
      const c = s.context;
      const adim = k.adimlar[c.adim_sirasi]?.id ?? null;
      const imza = `${yol}|${c.adim_sirasi}|${c.deneme}|${c.durdur}`;
      if (imza === onceki || yol === 'hazir') return;
      onceki = imza;
      const durum = [...s.tags][0];
      const son = SONLAR.has(durum);
      const kayit = { bicim: KAYIT_BICIMI, kosu_id: c.kosu_id, app_id: c.app_id, plan_sha256: k.tanim.plan.sha256, durum, makine_durumu: yol, gizli: k.gizli };
      if (son) Object.assign(kayit, { hata: c.hata, onay: c.onay, cikti_sha256: c.ciktilar && !k.gizli ? sha256(kanonik(c.ciktilar)) : null, ciktilar: k.gizli ? null : c.ciktilar });
      else if (!k.gizli) kayit.baglam = c;
      depo.yaz(kayit);
      yayimla('app.durum', c.kosu_id, c.app_id, { durum, makine_durumu: yol, adim: son ? null : adim, deneme: c.deneme });
      if (son) {
        bitenler.set(c.kosu_id, kayit);
        yayimla('app.sonuc', c.kosu_id, c.app_id, { durum, hata: c.hata, ciktilar: c.ciktilar, gizli: k.gizli });
      }
      bildir({ type: 'APP.DEGISTI', kosu_id: c.kosu_id, durum, makine_durumu: yol, son });
    });
    return ref;
  };

  const redNedeni = (context, e, kapali) => {
    if (kapali) return 'MERKEZ_KAPANIYOR';
    if (typeof e.kosu_id !== 'string' || !KOSU_ID.test(e.kosu_id)) return 'KOSU_KIMLIGI_GECERSIZ';
    if (Object.hasOwn(context.kosular, e.kosu_id) || bitenler.has(e.kosu_id)) return 'KOSU_VAR';
    return katalog.var(e.app_id) ? null : 'APP_YOK';
  };

  const makine = structuredClone(MAKINE);
  makine.context = () => ({ kosular: {}, sira: [], aktif: [] });
  const merkez = createActor(setup({
    guards: {
      appYok: ({ context, event }) => ['APP_YOK', 'KOSU_KIMLIGI_GECERSIZ'].includes(redNedeni(context, event)),
      kosuVar: ({ context, event }) => redNedeni(context, event) === 'KOSU_VAR',
      surenKosuYok: ({ context }) => Object.keys(context.kosular).length === 0,
    },
    actions: {
      reddet: ({ context, event, self }) => yayimla('app.reddedildi', String(event.kosu_id), String(event.app_id), {
        hata: { kod: redNedeni(context, event, self.getSnapshot().value !== 'acik'), yer: 'merkez' },
      }),
      appKur: assign(({ context, event, spawn, self }) => {
        const baglam = event.baglam ?? bosBaglam({ kosu_id: event.kosu_id, app_id: event.app_id, girdi: event.girdi, izinler: izinListesi });
        try {
          const ref = aktorKur(spawn, baglam, (o) => self.send(o));
          return { kosular: { ...context.kosular, [event.kosu_id]: { app_id: event.app_id, ref, durum: 'baslat', makine_durumu: 'hazir' } } };
        } catch (e) {
          yayimla('app.reddedildi', event.kosu_id, event.app_id, { hata: hataKaydi(e) });
          return {};
        }
      }),
      appBasla: enqueueActions(({ context, event, enqueue }) => {
        const kosu = context.kosular[event.kosu_id];
        if (kosu) enqueue.sendTo(kosu.ref, { type: 'BASLA' });
      }),
      ilet: enqueueActions(({ context, event, enqueue }) => {
        const kosu = Object.hasOwn(context.kosular, event.kosu_id) ? context.kosular[event.kosu_id] : null;
        const type = event.type.slice(4);
        const uygun = kosu?.ref.getSnapshot().can({ type, onaylayan: event.onaylayan });
        if (uygun) enqueue.sendTo(kosu.ref, { type, onaylayan: event.onaylayan });
        else enqueue(() => yayimla('app.reddedildi', String(event.kosu_id), kosu?.app_id ?? null, { hata: { kod: kosu ? 'KOMUT_UYGUN_DEGIL' : 'KOSU_YOK', yer: type } }));
      }),
      hepsiniIptalEt: enqueueActions(({ context, enqueue }) => {
        for (const id of Object.keys(context.kosular)) enqueue.sendTo(context.kosular[id].ref, { type: 'IPTAL' });
      }),
      sirayaAl: assign({ sira: ({ context, event }) => [...context.sira, event.kosu_id] }),
      yeriGeriAl: assign({
        sira: ({ context, event }) => context.sira.filter((i) => i !== event.kosu_id),
        aktif: ({ context, event }) => context.aktif.filter((i) => i !== event.kosu_id),
      }),
      yerDagit: enqueueActions(({ context, enqueue }) => {
        const secilen = context.sira.slice(0, Math.max(0, esZamanli - context.aktif.length));
        enqueue.assign({ sira: context.sira.slice(secilen.length), aktif: [...context.aktif, ...secilen] });
        for (const id of secilen) if (context.kosular[id]) enqueue.sendTo(context.kosular[id].ref, { type: 'YER_VERILDI' });
      }),
      durumuYaz: enqueueActions(({ context, event, enqueue }) => {
        const { [event.kosu_id]: kosu, ...kalan } = context.kosular;
        if (!kosu) return;
        if (event.son) {
          enqueue.assign({ kosular: kalan });
          enqueue.stopChild(kosu.ref);
        } else enqueue.assign({ kosular: { ...kalan, [event.kosu_id]: { ...kosu, durum: event.durum, makine_durumu: event.makine_durumu } } });
      }),
    },
  }).createMachine(makine), saat ? { clock: saat } : {});
  merkez.start();

  /** Yarım kalan koşular kontrol noktasından sürer; bitmiş adımlar yeniden çalışmaz. */
  for (const kayit of eskiler.filter((k) => !SONLAR.has(k.durum))) {
    const { kosu_id, app_id } = kayit;
    let kod = null;
    if (kayit.gizli) kod = 'KURTARILAMAZ_GIZLI_GIRDI';
    else if (!katalog.var(app_id)) kod = 'APP_YOK';
    else if (katalog.koordinator(app_id).tanim.plan.sha256 !== kayit.plan_sha256) kod = 'PLAN_DEGISTI';
    if (kod) {
      const son = { bicim: KAYIT_BICIMI, kosu_id, app_id, plan_sha256: kayit.plan_sha256, durum: 'basarisiz', makine_durumu: 'basarisiz', gizli: kayit.gizli, hata: { kod, yer: 'merkez' }, onay: null, cikti_sha256: null, ciktilar: null };
      depo.yaz(son);
      bitenler.set(kosu_id, son);
      yayimla('app.sonuc', kosu_id, app_id, { durum: 'basarisiz', hata: son.hata, ciktilar: null, gizli: kayit.gizli });
    } else {
      yayimla('app.kurtarildi', kosu_id, app_id, { adim: kayit.baglam.adim_sirasi });
      const baglam = { ...kayit.baglam, izinler: izinListesi, kurtarma: kayit.baglam.kurtarma + 1 };
      merkez.send({ type: 'APP.BASLAT', kosu_id, app_id, baglam });
    }
  }

  const gonder = (komut) => (kosu_id, ek = {}) => merkez.send({ type: `APP.${KOMUT[komut]}`, kosu_id, ...ek });
  return {
    aktor: merkez,
    baslat: ({ kosu_id, app_id, girdi }) => merkez.send({ type: 'APP.BASLAT', kosu_id, app_id, girdi }),
    durdur: gonder('durdur'), devam: gonder('devam'), iptal: gonder('iptal'), reddet: gonder('reddet'),
    onayla: (kosu_id, onaylayan) => gonder('onayla')(kosu_id, { onaylayan }),
    durum: (kosu_id) => {
      const { kosular } = merkez.getSnapshot().context;
      const k = Object.hasOwn(kosular, kosu_id) ? kosular[kosu_id] : bitenler.get(kosu_id);
      return k ? { kosu_id, app_id: k.app_id, durum: k.durum, makine_durumu: k.makine_durumu } : null;
    },
    sonuc: (kosu_id) => bitenler.get(kosu_id) ?? null,
    /** Yeni koşu almaz; hemen=true ise sürenleri iptal eder. Bütün işçiler kapanınca çözülür. */
    async kapat({ hemen = false } = {}) {
      const bitti = new Promise((coz) => {
        if (merkez.getSnapshot().status === 'done') coz();
        else merkez.subscribe({ complete: coz });
      });
      merkez.send({ type: hemen ? 'KAPAT_HEMEN' : 'KAPAT' });
      await bitti;
      await kopru.kapat();
    },
  };
}
