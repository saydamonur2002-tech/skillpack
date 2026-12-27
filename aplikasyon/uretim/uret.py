"""Aplikasyon tanımlarını ve kayıt kataloğunu mevcut plan, görev ve beceri kayıtlarından üretir.

Yeni iş kuralı yazmaz: 241 görev planı ve 997 sektör planı olduğu gibi bağlanır. Hiçbir planın
kullanmadığı beceriler için tek adımlı plan üretilir. Aynı girdiyle aynı baytları verir.

    python uretim/uret.py --gorev-planlari <otomasyon.uret çıktısı> --sp03 <sp03-katalog.json>
    python uretim/uret.py --denetle ...     # yazmaz; depodakiyle farklıysa 1 döner

`durum`, dogrulama-raporu.json içindeki aynı tanım özetine ait gerçek koşu sonucundan gelir; elle yazılmaz.
"""
import argparse
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
KATALOG = APP.parent / "katalog"
MAKINE = "zincir-app/0.1"
ADIM_MS = 10000  # Runner'ın çağrı başına duvar saati sınırı
GERI_CEKILME_MS = {1: 0, 2: 1000, 3: 3000}  # kurallar.mjs geriCekilmeMs toplamı
PAY_MS = 5000
GIZLI = re.compile(r"(^password$|secret|^key_base64$|pkcs8|private_key)")


def oku(yol):
    return json.loads(Path(yol).read_text(encoding="utf-8"))


def baytlar(veri):
    return (json.dumps(veri, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def ozet(bayt):
    return hashlib.sha256(bayt).hexdigest()


class Beceriler:
    def __init__(self):
        self.kayitlar = {b["ad"]: b for b in oku(KATALOG / "arayuz/beceriler.json")["beceriler"]}
        self.arsivler = {s["sha256"]: (b["ad"], s) for b in self.kayitlar.values() for s in b["surumler"]}
        self._sema = {}

    def semalar(self, sha):
        if sha not in self._sema:
            ad, s = self.arsivler[sha]
            with zipfile.ZipFile(KATALOG / s["arsiv"]) as z:
                girdi, cikti = (json.loads(z.read(f"{ad}/schema/{y}.schema.json")) for y in ("input", "output"))
            sonuc = next(d["properties"]["result"] for d in cikti["oneOf"] if d["properties"]["ok"].get("const") is True)
            self._sema[sha] = girdi, sonuc
        return self._sema[sha]


def alan_semasi(plan, kaynak, beceriler):
    tur, ad, *yol = kaynak.split(".")
    if tur == "inputs":
        return plan["inputs"][ad]["schema"]
    adim = next(a for a in plan["steps"] if a["id"] == ad)
    sema = beceriler.semalar(adim["skill"]["archive_sha256"])[1]
    for alan in yol[1:]:
        sema = sema["properties"][alan]
    return sema


def nesne(ozellikler):
    return {"type": "object", "additionalProperties": False, "required": sorted(ozellikler),
            "properties": {k: ozellikler[k] for k in sorted(ozellikler)}}


def tanim(app_id, tur, ad, aciklama, plan, plan_bayt, dosya, beceriler, *, alan, kuyruk, izin, onay, deneme, ortam, arayuz):
    kullanilan = {}
    for adim in plan["steps"]:
        s = adim["skill"]
        kayit_ad, surum = beceriler.arsivler[s["archive_sha256"]]
        if (kayit_ad, surum["surum"]) != (s["name"], s["version"]):
            raise ValueError(f"{app_id}: {s['name']} {s['version']} katalogla uyuşmuyor")
        kullanilan[s["archive_sha256"]] = {"ad": s["name"], "surum": s["version"], "sha256": s["archive_sha256"], "arsiv": surum["arsiv"]}
    return {
        "bicim": "skillpack-app/0.1", "app_id": app_id, "surum": "0.1.0", "tur": tur, "ad": ad, "aciklama": aciklama, "makine": MAKINE,
        "koordinator": {"kimlik": f"koordinator:{app_id}", "alan": alan, "kuyruk": kuyruk},
        "plan": {"ad": plan["name"], "surum": plan["version"], "dosya": dosya, "sha256": ozet(plan_bayt)},
        "beceriler": sorted(kullanilan.values(), key=lambda b: (b["ad"], b["surum"])),
        "girdi_semasi": nesne({k: v["schema"] for k, v in plan["inputs"].items()}),
        "cikti_semasi": nesne({k: alan_semasi(plan, v["from"], beceriler) for k, v in plan["outputs"].items()}),
        "yetki": {"gerekli": sorted(izin), "onay": onay},
        "hata": {"maks_deneme": deneme, "sure_siniri_ms": len(plan["steps"]) * (ADIM_MS * deneme + GERI_CEKILME_MS[deneme]) + PAY_MS},
        "sinirlar": {"ortam_islemleri": ortam}, "arayuz": arayuz,
    }


def beceri_plani(b, beceriler):
    s = next(x for x in b["surumler"] if x["surum"] == b["guncel_surum"])
    girdi, sonuc = beceriler.semalar(s["sha256"])
    if set(girdi["required"]) != set(girdi["properties"]):
        raise ValueError(f"{b['ad']}: isteğe bağlı girdi planla ifade edilemez")
    return {
        "plan_format": "skillchain-plan/0.1", "name": f"beceri-{b['ad']}", "version": "0.1.0",
        "description": f"{b['ad']} becerisini tek başına çalıştırır.",
        "inputs": {k: {"schema": girdi["properties"][k], **({"sensitive": True} if GIZLI.search(k) else {})} for k in sorted(girdi["properties"])},
        "steps": [{"id": "calistir", "skill": {"name": b["ad"], "version": s["surum"], "archive_sha256": s["sha256"]},
                   "params": {}, "bind": {k: f"inputs.{k}" for k in sorted(girdi["properties"])}}],
        # Sonucu nesne olmayan beceride (csv-select-columns: düz metin) tek çıktı bütün sonuçtur.
        "outputs": {k: {"from": f"steps.calistir.result.{k}", "encoding": "json"} for k in sorted(sonuc["properties"])}
        if "properties" in sonuc else {"result": {"from": "steps.calistir.result", "encoding": "json"}},
    }


def uret(gorev_planlari, sp03):
    beceriler = Beceriler()
    dosyalar, tanimlar = {}, []
    ortam = {t["task_id"]: sorted(o["id"] for o in t["operations"] if o["kind"] == "environment") for t in oku(sp03)["tasks"]}
    kullanilan = set()

    def ekle(plan, *a, **k):
        kullanilan.update(x["skill"]["name"] for x in plan["steps"])
        tanimlar.append(tanim(*a, beceriler=beceriler, **k))

    for g in oku(KATALOG / "arayuz/gorevler.json")["gorevler"]:
        no = g["task_id"].replace(".", "-")
        bayt = (Path(gorev_planlari) / f"sp03-{no}.plan.json").read_bytes()
        plan = json.loads(bayt)
        if [x["skill"]["name"] for x in plan["steps"]] != [x["beceri"] for x in g["plan"]["adimlar"]]:
            raise ValueError(f"{g['task_id']}: plan ile görev kaydı farklı")
        dosya = f"planlar/gorevler/sp03-{no}.plan.json"
        dosyalar[KATALOG / dosya] = bayt
        ekle(plan, f"gorev-{no}", "gorev", g["ad"], g["ekran"], plan, bayt, dosya, alan=g["coordinator"], kuyruk=g["queue"], izin=g["permission"],
             onay=g["approval_policy"], deneme=g["retry_policy"]["maks_deneme"], ortam=ortam[g["task_id"]],
             arayuz={"kaynak": "arayuz/gorevler.json", "kayit": g["task_id"], "ui_kind": g["ui_kind"]})
    for u in oku(KATALOG / "arayuz/uygulamalar-100-sektor.json")["uygulamalar"]:
        bayt = (KATALOG / u["plan_dosyasi"]).read_bytes()
        plan = json.loads(bayt)
        ekle(plan, f"sektor-{u['uygulama']}", "sektor", u["plan"], u["aciklama"], plan, bayt, u["plan_dosyasi"], alan=u["sektor"]["ad"], kuyruk=u["queue"],
             izin=[], onay=u["approval_policy"], deneme=u["retry_policy"]["maks_deneme"], ortam=[],
             arayuz={"kaynak": "arayuz/uygulamalar-100-sektor.json", "kayit": u["uygulama"], "ui_kind": u["ui_kind"]})
    for ad in sorted(set(beceriler.kayitlar) - kullanilan):
        b = beceriler.kayitlar[ad]
        plan = beceri_plani(b, beceriler)
        bayt = baytlar(plan)
        dosya = f"planlar/beceriler/beceri-{ad}.plan.json"
        dosyalar[KATALOG / dosya] = bayt
        ekle(plan, f"beceri-{ad}", "beceri", ad, b["aciklama_en"], plan, bayt, dosya, alan=b["kategori"]["ad"], kuyruk=b["yurutme"]["queue"], izin=[], onay="yok",
             deneme=b["yurutme"]["retry_policy"]["maks_deneme"], ortam=[], arayuz={"kaynak": "arayuz/beceriler.json", "kayit": ad, "ui_kind": b["arayuz"]["ui_kind"]})
    eksik = set(beceriler.kayitlar) - kullanilan
    if eksik:
        raise ValueError(f"aplikasyona bağlanmayan beceri: {sorted(eksik)}")

    rapor = APP / "dogrulama-raporu.json"
    gecen = {r["app_id"]: r["tanim_sha256"] for r in oku(rapor)["aplikasyonlar"] if r["sonuc"] == "gecti"} if rapor.is_file() else {}
    kayitlar = []
    for t in tanimlar:
        yol = f"tanimlar/{t['tur']}/{t['app_id']}.json"
        bayt = baytlar(t)
        dosyalar[APP / yol] = bayt
        kayitlar.append({"app_id": t["app_id"], "tur": t["tur"], "ad": t["ad"], "tanim": yol, "tanim_sha256": ozet(bayt), "adim": len(json.loads(
            dosyalar.get(KATALOG / t["plan"]["dosya"]) or (KATALOG / t["plan"]["dosya"]).read_bytes())["steps"]),
            "onay": t["yetki"]["onay"], "durum": "dogrulandi" if gecen.get(t["app_id"]) == ozet(bayt) else "dogrulanmadi"})
    if len({k["app_id"] for k in kayitlar}) != len(kayitlar):
        raise ValueError("app_id tekil değil")
    dosyalar[APP / "kayitlar.json"] = baytlar({"bicim": "skillpack-app-kayit/0.1", "aplikasyon_sayisi": len(kayitlar), "beceri_sayisi": len(kullanilan), "aplikasyonlar": kayitlar})
    return dosyalar


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--gorev-planlari", required=True)
    p.add_argument("--sp03", required=True)
    p.add_argument("--denetle", action="store_true")
    a = p.parse_args(argv)
    dosyalar = uret(a.gorev_planlari, a.sp03)
    dizinler = [APP / "tanimlar", KATALOG / "planlar/gorevler", KATALOG / "planlar/beceriler"]
    fazla = [f for d in dizinler if d.is_dir() for f in d.rglob("*.json") if f not in dosyalar]
    farkli = [f for f, b in dosyalar.items() if not f.is_file() or f.read_bytes() != b]
    print(json.dumps({"dosya": len(dosyalar), "farkli": len(farkli), "fazla": len(fazla)}))
    if a.denetle:
        return 1 if farkli or fazla else 0
    for f in farkli:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(dosyalar[f])
    return 0


if __name__ == "__main__":
    sys.exit(main())
