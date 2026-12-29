"""The speech models of a business's own computer: the owner chooses which are downloaded and takes them away with one tap (services/rian_package.py
does the travelling and the checking). Only models with a language that passed its trial are offered (catalog/rian-speech.v1.json open)."""
import os, shutil, tarfile, threading

from core.rian_speech import SPEECH, reader
from core.rian_photo import PHOTO
from core.rian_zap import ZAP
from services import rian_eye
from services.rian_package import PACKAGE, Shelf, genuine

EYE = PHOTO["second"]["id"]                                                   # the second reader of photographed bills is chosen on the same page
FINDER = ZAP["finder"]["id"]                                                  # so is the finder of ready answers by meaning


def languages(model):
    """The open languages a speech model hears."""
    return [lang for lang in SPEECH["open"] if reader(lang)[0] == model]


def ours(model):
    return model in (EYE, FINDER) or bool(languages(model))


def _open_folder(path, folder):
    """A model with a word list of its own travels as one plain archive of a few named files; anything else in it is refused."""
    shutil.rmtree(folder, ignore_errors=True)
    with tarfile.open(path, "r:") as t:
        files = t.getmembers()
        if not files or any(not f.isfile() or f.name not in PACKAGE["folder_files"] for f in files) or "model.bin" not in {f.name for f in files}:
            return False
        os.makedirs(folder)
        for f in files:
            with t.extractfile(f) as src, open(os.path.join(folder, f.name), "wb") as out:
                shutil.copyfileobj(src, out)
    return True


class Ears:
    """lists: the signed lists of LynkOmni's speech models as they are now; works(model, path) hears a known recording on this very computer."""
    def __init__(self, folder, public, lists, works, free=lambda folder: shutil.disk_usage(folder).free):
        self.folder, self.public, self.lists, self.works, self.free = folder, public, lists, works, free
        self.shelves, self.busy, self.halt, self.lock = {}, None, False, threading.Lock()
        os.makedirs(folder, exist_ok=True)

    def _shelf(self, model):
        if model not in self.shelves:
            self.shelves[model] = Shelf(os.path.join(self.folder, model), self.public)
        return self.shelves[model]

    def shelves_all(self):
        """Every speech model's shelf, for the shop's other computers to copy from."""
        return [self._shelf(m) for m in [SPEECH["model"]["id"], *(o["id"] for o in SPEECH["others"]), EYE, FINDER] if ours(m)]

    def _offered(self):
        out = {}
        for m in self.lists():
            if genuine(m, self.public) == "" and ours(m["model"]) and (m["model"] not in out or m["step"] > out[m["model"]]["step"]):
                out[m["model"]] = m
        return out

    def _unpacked(self, model, m):
        return os.path.join(self.folder, model, f"open-{m['step']}")

    def rows(self):
        """One row for each speech model: {"model", "languages", "size", "left": bytes still to fetch, "state": "none", "coming", "ready" or "newer", "busy"}."""
        out = []
        offered = self._offered()
        kept = [n for n in os.listdir(self.folder) if ours(n) and self._shelf(n).current()]
        for model in sorted(set(offered) | set(kept), key=lambda x: (-len(languages(x)), x)):
            shelf, m = self._shelf(model), offered.get(model)
            now, look = shelf.current(), shelf.offer(m) if m else {"ok": False}
            if not now and not m:
                continue
            left = look["download"] if look["ok"] else 0
            state = ("newer" if look["ok"] else "ready") if now else "coming" if look["ok"] and left < m["size"] else "none"
            out.append({"model": model, "languages": languages(model), "size": (m or now)["size"], "left": left, "state": state, "busy": self.busy == model})
        return out

    def may(self, model):
        """What stands against a download, before it starts: {"ok", "why"}."""
        m = self._offered().get(model)
        if m is None:
            return {"ok": False, "why": "unknown"}
        if self.busy:
            return {"ok": False, "why": "busy"}
        look = self._shelf(model).offer(m)
        if not look["ok"]:
            return {"ok": False, "why": look["why"]}
        twice = m["size"] if model not in (SPEECH["model"]["id"], FINDER) else 0               # an archive is opened beside itself
        return {"ok": True, "why": None} if self.free(self.folder) >= look["download"] + twice + PACKAGE["room_left"] else {"ok": False, "why": "no_room"}

    def fetch(self, role, model, sources):
        """{"ok", "why"}: "role", "busy", "unknown", "no_room", or what services/rian_package.py says. It can be stopped, and goes on where it was."""
        if role != "owner":
            return {"ok": False, "why": "role"}
        with self.lock:
            look = self.may(model)
            if not look["ok"]:
                return look
            m, self.busy, self.halt = self._offered()[model], model, False
        try:
            shelf = self._shelf(model)
            got = shelf.fetch(m, sources, lambda: self.halt)
            if not got["ok"]:
                return {"ok": False, "why": got["why"]}
            before, opened = shelf.current(), self._unpacked(model, m)
            done = shelf.switch(m, lambda path: (rian_eye.unpack if model == EYE else _open_folder)(path, opened) and self.works(model, opened) if model == EYE or tarfile.is_tarfile(path) else self.works(model, path))
            if not done["ok"]:
                shutil.rmtree(opened, ignore_errors=True)
            elif before:
                shutil.rmtree(self._unpacked(model, before), ignore_errors=True)
            return done
        finally:
            self.busy = None

    def stop(self, role):
        if role != "owner":
            return {"ok": False, "why": "role"}
        self.halt = True
        return {"ok": True}

    def remove(self, role, model):
        if role != "owner":
            return {"ok": False, "why": "role"}
        with self.lock:
            if self.busy == model:
                return {"ok": False, "why": "busy"}
            if not ours(model) or not os.path.isdir(os.path.join(self.folder, model)):
                return {"ok": False, "why": "unknown"}
            if self._shelf(model).current() is None and not os.listdir(self._shelf(model).folder):
                return {"ok": False, "why": "unknown"}
            for n in os.listdir(self._shelf(model).folder):
                if n.startswith("open-"):
                    shutil.rmtree(os.path.join(self.folder, model, n))
            self._shelf(model).remove()
        return {"ok": True}

    def eye(self):
        """The second reader's (archive, step) that is in use, or None, for services/rian_eye.py."""
        now = self._shelf(EYE).current()
        return (self._shelf(EYE).file(now), now["step"]) if now else None

    def finder(self):
        """The meaning finder's (file, step) that is in use, or None, for services/rian_meaning.py."""
        now = self._shelf(FINDER).current()
        return (self._shelf(FINDER).file(now), now["step"]) if now else None

    def files(self):
        """{speech model: its file or folder}, for services/rian_speech.py hear."""
        out = {}
        for model in os.listdir(self.folder):
            now = self._shelf(model).current() if languages(model) else None
            if now:
                opened = self._unpacked(model, now)
                out[model] = opened if os.path.isdir(opened) else self._shelf(model).file(now)
        return out
