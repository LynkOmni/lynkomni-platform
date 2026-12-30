"""The optional parts of a business's own computer: the second reader of photographed bills and the finder of ready answers by meaning. The owner
chooses which are downloaded and takes them away with one tap (services/rian_package.py does the travelling and the checking)."""
import os, shutil, threading

from core.rian_chat import CHAT
from core.rian_photo import PHOTO
from core.rian_zap import ZAP
from services import rian_eye, rian_painter
from services.rian_package import PACKAGE, Shelf, genuine

EYE = PHOTO["second"]["id"]                                                   # the second reader of photographed bills is chosen on the same page
FINDER = ZAP["finder"]["id"]                                                  # so is the finder of ready answers by meaning

SEE = CHAT["picture"]["eye"]["id"]                                            # and the part with which Volt looks at any picture
DRAWER = rian_painter.DRAW["model"]["id"]                                     # and the model that makes pictures
ARCHIVES = {EYE: rian_eye.FILES, DRAWER: rian_painter.FILES}                  # parts of more than one file travel as one archive


def ours(model):
    return model in (EYE, FINDER, SEE, DRAWER)


class Extras:
    """lists: the signed lists of LynkOmni's optional parts as they are now; works(model, path) tries one on this very computer."""
    def __init__(self, folder, public, lists, works, free=lambda folder: shutil.disk_usage(folder).free):
        self.folder, self.public, self.lists, self.works, self.free = folder, public, lists, works, free
        self.shelves, self.busy, self.halt, self.lock = {}, None, False, threading.Lock()
        os.makedirs(folder, exist_ok=True)

    def _shelf(self, model):
        if model not in self.shelves:
            self.shelves[model] = Shelf(os.path.join(self.folder, model), self.public)
        return self.shelves[model]

    def shelves_all(self):
        """Every part's shelf, for the shop's other computers to copy from."""
        return [self._shelf(m) for m in (EYE, FINDER, SEE, DRAWER)]

    def _offered(self):
        out = {}
        for m in self.lists():
            if genuine(m, self.public) == "" and ours(m["model"]) and (m["model"] not in out or m["step"] > out[m["model"]]["step"]):
                out[m["model"]] = m
        return out

    def _unpacked(self, model, m):
        return os.path.join(self.folder, model, f"open-{m['step']}")

    def rows(self):
        """One row for each part: {"model", "size", "left": bytes still to fetch, "state": "none", "coming", "ready" or "newer", "busy"}."""
        out = []
        offered = self._offered()
        kept = [n for n in os.listdir(self.folder) if ours(n) and self._shelf(n).current()]
        for model in sorted(set(offered) | set(kept), reverse=True):
            shelf, m = self._shelf(model), offered.get(model)
            now, look = shelf.current(), shelf.offer(m) if m else {"ok": False}
            if not now and not m:
                continue
            left = look["download"] if look["ok"] else 0
            state = ("newer" if look["ok"] else "ready") if now else "coming" if look["ok"] and left < m["size"] else "none"
            out.append({"model": model, "size": (m or now)["size"], "left": left, "state": state, "busy": self.busy == model})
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
        twice = m["size"] if model in ARCHIVES else 0                             # an archive is opened beside itself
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
            done = shelf.switch(m, lambda path: rian_eye.unpack(path, opened, ARCHIVES[model]) and self.works(model, opened) if model in ARCHIVES else self.works(model, path))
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

    def drawer(self):
        """The folder with the files of the model that makes pictures, or None, for services/rian_painter.py."""
        now = self._shelf(DRAWER).current()
        at = self._unpacked(DRAWER, now) if now else None
        return at if at and all(os.path.isfile(os.path.join(at, f)) for f in ARCHIVES[DRAWER]) else None

    def see(self):
        """The (file, step) with which Volt sees pictures, or None, for services/rian_shop.py."""
        now = self._shelf(SEE).current()
        return (self._shelf(SEE).file(now), now["step"]) if now else None

    def finder(self):
        """The meaning finder's (file, step) that is in use, or None, for services/rian_meaning.py."""
        now = self._shelf(FINDER).current()
        return (self._shelf(FINDER).file(now), now["step"]) if now else None
