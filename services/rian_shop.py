"""LynkRian on a business's own computer, in one piece: the models that are here (services/rian_package.py), the program that runs them
(services/rian_program.py), its optional parts (services/rian_extras.py), the shop's devices over its Wi-Fi (services/rian_host.py) and the hard questions in
line (services/rian_line.py). It comes back as it was after a power cut: the same keys, so no device has to be let in again, and the same choices."""
import json, os

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey

from identity.offline import DeviceKey
from services import rian_host, sealing
from services.rian_chat_runner import ChatModel
from services.rian_extras import EYE
from services.rian_eye import Eye
from services.rian_line import Line
from services.rian_meaning import Finder, Meaning
from services.rian_package import Shelf
from services.rian_painter import Painter
from services.rian_program import Program
from services.rian_runner import LocalModel, Pair

CHAT, CAREFUL, ITSELF = ("flex", "volt"), "crux_careful", "this-computer"


class _Kept(DeviceKey):
    def __init__(self, raw):
        self._k = Ed25519PrivateKey.from_private_bytes(raw)

    def raw(self):
        return self._k.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption())


class FileKeys:
    """The two secret keys in a file only this program's own user may read. The installer for shops hands in the computer's key store instead."""
    def __init__(self, folder):
        self.path = os.path.join(folder, "keys")

    def load(self):
        if os.path.isfile(self.path):
            with open(self.path, "rb") as f:
                both = f.read()
            if len(both) == 64:
                return both[:32], both[32:]
        sign, seal = os.urandom(32), sealing.generate_keypair()[0]
        with os.fdopen(os.open(self.path + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as f:
            f.write(sign + seal)
            f.flush()
            os.fsync(f.fileno())
        os.replace(self.path + ".new", self.path)
        return sign, seal


class ShopComputer:
    """facts() -> {"memory_gb", "free_disk_gb"}; make(file) -> a Program; records as in services/rian_host.py; packs: {language: the entries of the signed help pack}."""
    def __init__(self, folder, public, business, plan, people, records, clock, minute, facts, make=Program, extras=None, keys=None, packs=None):
        os.makedirs(folder, exist_ok=True)
        self.folder, self.clock, self.minute, self.facts, self.make, self.wifi = folder, clock, minute, facts, make, None
        self.shelves = {m: Shelf(os.path.join(folder, m), public) for m in (*CHAT, CAREFUL)}
        self.eye = Eye(os.path.join(extras.folder, EYE), extras.eye, facts, make) if extras else None
        self.see = extras.see if extras else lambda: None
        self.finder = Finder(extras.finder, facts, make) if extras else None
        self.programs = {}
        db = rian_host.connect(os.path.join(folder, "shop.db"))
        self.line = Line(db)
        self.host = h = rian_host.Host(db, business, plan, people, {}, records, clock, self.line, shelves=(*self.shelves.values(), *(extras.shelves_all() if extras else ())), minute=minute, extras=extras)
        sign, seal = (keys or FileKeys(folder)).load()
        h.key, h.priv = _Kept(sign), seal
        h.pub = X25519PrivateKey.from_private_bytes(seal).public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
        h.eye = self.eye.read if self.eye else None
        h.painter = Painter(extras.drawer, facts) if extras else None
        h.meaning = Meaning(self.finder.encode, packs, self.finder.here, self.finder.step) if self.finder and packs else None
        self.line.accept("owner", ITSELF)
        kept = self._kept()
        if kept["on"]:
            h.switch("owner", True, kept["beside"])

    # ---- the owner ----
    def _kept(self):
        try:
            with open(os.path.join(self.folder, "shop.json"), encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            return {"on": False, "beside": 0}

    def switch(self, role, on, beside=0):
        r = self.host.switch(role, on, beside)
        if r["ok"]:
            at = os.path.join(self.folder, "shop.json")
            with open(at + ".new", "w", encoding="utf-8") as f:
                json.dump({"on": on is True, "beside": beside}, f)
            os.replace(at + ".new", at)
            if not on:
                self.stop()
        return r

    # ---- the work ----
    def start(self, address=None, port=0):
        """Starts what is here and fits this computer. {model: why it does not run}, empty when all is well."""
        short = {}
        if not self.host.on:
            return {"all": "off"}
        strong = rian_host.strong_enough(self.facts())["models"]
        for m in CHAT:
            now = self.shelves[m].current()
            if now is None:
                continue
            if m not in strong:
                short[m] = "weak"
                continue
            why = self._run(m)
            if why:
                short[m] = why
        self._offer()
        if address and self.wifi is None:
            self.wifi = rian_host.serve(self.host, address, port)
        return short

    def _run(self, m):
        now = self.shelves[m].current()
        file = self.shelves[m].file(now)
        p = self.programs.get(m)
        eye = (self.see() or (None,))[0] if m == "volt" else None
        if p is not None and (p.model != file or p.eye != eye):               # a newer version took over on the shelf, or it may see from now on
            p.stop()
            p = None
        if p is None:
            p = self.programs[m] = self.make(file, eye=eye) if eye else self.make(file)
        return p.start()["why"]

    def _offer(self):
        """Only a model whose program runs is named to the devices; the others go on with their own ways."""
        self.host.models = {m: ChatModel(program=self.programs[m]) for m in CHAT if m in self.programs and self.programs[m].running()}
        self.host.crux_here = "volt" in self.host.models and self.shelves[CAREFUL].current() is not None

    def tick(self):
        """Every few seconds, by one thread: what stopped is started again, and the hard questions go on when they may. How many it finished."""
        if not self.host.on:
            return 0
        for m, p in list(self.programs.items()):
            if m in CHAT and (m != "volt" or p.eye == (self.see() or (None,))[0] or self._run(m)):
                p.watch()
        self._offer()
        if self.eye:
            self.eye.tick()
            self.finder.tick()
        return self._crux()

    def _crux(self):
        if self.shelves[CAREFUL].current() is None or "volt" not in self.host.models or not self.line.waiting(self.minute()):
            return 0
        if self._run(CAREFUL):
            return 0
        try:                                                                  # the second model takes memory only while there is work for it
            return self.line.work(ITSELF, Pair(LocalModel(program=self.programs["volt"]), LocalModel(program=self.programs[CAREFUL])), self.clock, self.minute)
        except (OSError, ValueError):
            return 0                                                          # the question keeps its last finished step
        finally:
            self.programs[CAREFUL].stop()

    def stop(self):
        if self.wifi is not None:
            self.wifi.shutdown()
            self.wifi.server_close()
            self.wifi = None
        for p in self.programs.values():
            p.stop()
        if self.eye:
            self.eye.stop()
            self.finder.stop()
            self.host.painter.stop()
        self.host.models = {}
