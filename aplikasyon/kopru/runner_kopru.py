"""Skillpack Runner köprüsü: XState katmanının adım isteklerini mevcut Runner'a iletir.

Satır başına bir JSON. Aynı anda tek istek yürür; "iptal" yürüyen çağrının işçisini öldürür.
    giriş : {"tur":"cagir","no":1,"beceri":..,"surum":..,"sha256":..,"istek":"<kanonik JSON>"} | {"tur":"iptal","no":1}
    çıkış : {"no":1,"sonuc":{..}} | {"no":1,"hata":{"kod":..,"neden":..}} | {"hazir":true}
Kod çalıştırma, şema denetimi ve kafes tümüyle Runner'ındır; burada karar yoktur.

Kullanım: python runner_kopru.py <skillpack-factory/chain> <skillpack/katalog>
"""
import json
import os
import queue
import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(sys.argv[1]).resolve()))
from skillchain.runner import PYTHON, CallCancelled, Catalog, Environment, Runner, RunnerError  # noqa: E402

PAKET_SINIRI = 64  # açılmış salt-okunur paket kopyası; dolunca hepsi silinir


class Arsivler(Catalog):
    """Özetleri katalog kaydından alır; arşivin özeti yüklenirken Runner'ca yeniden hesaplanır."""

    def __init__(self, kok):
        kayit = json.loads((kok / "arayuz/beceriler.json").read_text(encoding="utf-8"))
        self.directory = kok
        self._index = {s["sha256"]: (kok / s["arsiv"], PYTHON) for b in kayit["beceriler"] for s in b["surumler"]}


def yaz(satir):
    sys.stdout.write(json.dumps(satir, ensure_ascii=True, separators=(",", ":")) + "\n")
    sys.stdout.flush()


def yurut(runner, istek, iptal):
    try:
        ham = istek["istek"].encode("utf-8", "surrogatepass")
        kod, govde = runner.call(istek["beceri"], istek["surum"], istek["sha256"], ham, cancel=iptal)
        yanit = json.loads(govde)
    except CallCancelled:
        return {"hata": {"kod": "CANCELLED", "neden": "cancelled"}}
    except RunnerError as hata:
        return {"hata": {"kod": hata.code, "neden": "runner"}}
    except Exception as hata:  # köprü ayakta kalır; ayrıntı yerine yalnız tür bildirilir
        return {"hata": {"kod": "INTERNAL_ERROR", "neden": type(hata).__name__}}
    if kod == 0 and yanit.get("ok") is True:
        return {"sonuc": yanit["result"]}
    return {"hata": {"kod": (yanit.get("error") or {}).get("code", "INTERNAL_ERROR"),
                     "neden": runner.last_call.get("cause", "bilinmiyor")}}


def main():
    sys.stdin.reconfigure(encoding="utf-8")
    isler = queue.Queue()
    iptaller = {}

    def oku():
        for satir in sys.stdin:
            istek = json.loads(satir)
            if istek["tur"] == "cagir":
                iptaller[istek["no"]] = threading.Event()
                isler.put(istek)
            elif istek["no"] in iptaller:
                iptaller[istek["no"]].set()
        for olay in list(iptaller.values()):  # merkez kapandı: yürüyen çağrı durur
            olay.set()
        isler.put(None)

    with Runner(Arsivler(Path(sys.argv[2]).resolve()), Environment(sys.executable)) as runner:
        threading.Thread(target=oku, daemon=True).start()
        yaz({"hazir": True})
        while (istek := isler.get()) is not None:
            sonuc = yurut(runner, istek, iptaller[istek["no"]])
            del iptaller[istek["no"]]
            yaz({"no": istek["no"], **sonuc})
            if len(runner._checked) >= PAKET_SINIRI:
                runner.close()


if __name__ == "__main__":
    try:
        main()
    except BrokenPipeError:  # merkez süreci öldü; sonucu alacak kimse yok
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
