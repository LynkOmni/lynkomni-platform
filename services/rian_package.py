"""A LynkRian model on a customer's own computer or device: signed by LynkOmni, taken part by part from the shop's other devices or from LynkOmni,
and changed only once the new one works here (catalog/rian-package.v1.json). Nothing of a chat is in it."""
import hashlib, json, os, re

from core.rian_photo import PHOTO
from core.rian_zap import ZAP
from identity.offline import signature_ok

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-package.v1.json"), encoding="utf-8") as _f:
    PACKAGE = json.load(_f)
with open(os.path.join(_ROOT, "catalog", "rian-speech.v1.json"), encoding="utf-8") as _f:
    _SPEECH = json.load(_f)
MODELS = (*PACKAGE["models"], PHOTO["second"]["id"], ZAP["finder"]["id"], _SPEECH["model"]["id"], *(o["id"] for o in _SPEECH["others"]))
_HEX = re.compile(r"[0-9a-f]{64}")


def make(path, model, version, step, maker, maker_version, licence, credit, key, part_bytes=PACKAGE["part_bytes"]):
    """LynkOmni's side: the signed list of a model file's parts. step: a number that grows with every release of this model."""
    parts, size = [], 0
    with open(path, "rb") as f:
        for part in iter(lambda: f.read(part_bytes), b""):
            parts.append(hashlib.sha256(part).hexdigest())
            size += len(part)
    body = {"model": model, "version": version, "step": step, "maker": maker, "maker_version": maker_version, "licence": licence, "credit": credit, "size": size, "part_bytes": part_bytes, "parts": parts}
    return {**body, "sig": key.sign(body)}


def _body(m):
    return {k: v for k, v in m.items() if k != "sig"}


def _length(m, i):
    return min(m["part_bytes"], m["size"] - i * m["part_bytes"])


def genuine(m, public):
    """"" for a list LynkOmni signed and that makes sense, otherwise "signature", "licence" or "list"."""
    if not isinstance(m, dict) or not isinstance(m.get("sig"), str) or not signature_ok(public, _body(m), m["sig"]):
        return "signature"
    if m["licence"] not in PACKAGE["licences"]:
        return "licence"
    fits = m["model"] in MODELS and re.fullmatch(r"\d{1,3}\.\d{1,3}(?:\.\d{1,3})?", m["version"]) and type(m["step"]) is int and m["size"] > 0 and m["part_bytes"] > 0 and len(m["parts"]) == -(-m["size"] // m["part_bytes"]) and all(_HEX.fullmatch(p) for p in m["parts"])
    return "" if fits else "list"


class Shelf:
    """One model's place on this device. The folder holds the model in use, its signed list, and what has arrived of the next one."""
    def __init__(self, folder, public):
        self.folder, self.public = folder, public
        os.makedirs(folder, exist_ok=True)

    def _at(self, name):
        return os.path.join(self.folder, name)

    def _read(self, name):
        try:
            with open(self._at(name), encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            return None

    def _write(self, name, value):
        with open(self._at(name + ".new"), "w", encoding="utf-8") as f:
            json.dump(value, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(self._at(name + ".new"), self._at(name))                   # whole or not at all, also when the power goes

    def current(self):
        """The signed list of the model in use, or None."""
        now = self._read("current.json")
        return now if now and genuine(now, self.public) == "" and os.path.isfile(self.file(now)) else None

    def file(self, m):
        return self._at(f"{m['model']}-{m['step']}.model")

    # ---- a new version ----
    def offer(self, m):
        """What the person sees before saying yes: {"ok", "download": bytes still to fetch, "disk": bytes needed} or {"ok": False, "why"}."""
        why = genuine(m, self.public)
        now = self.current()
        if not why and now and (m["model"] != now["model"] or m["step"] <= now["step"]):
            why = "not_newer"
        if not why and m["sig"] in (self._read("refused.json") or []):
            why = "failed_here"
        if why:
            return {"ok": False, "why": why}
        have = set(now["parts"]) if now else set()
        here = set(self._arrived(m))
        return {"ok": True, "download": sum(_length(m, i) for i, p in enumerate(m["parts"]) if i not in here and p not in have), "disk": m["size"]}

    def _arrived(self, m):
        got = self._read("next.json")
        return got["parts"] if got and got["sig"] == m["sig"] and os.path.isfile(self._at("next.part")) else []

    def fetch(self, m, sources, stopped=lambda: False):
        """Brings the parts together. sources: [ask(fingerprint) -> bytes or None], the shop's own devices first; one that gives a changed part is
        not asked again. {"ok", "why", "from": how many parts each source gave, "refused": which sources}. Called again, it goes on where it was."""
        look = self.offer(m)
        if not look["ok"]:
            return {**look, "from": [], "refused": []}
        here, given, bad = set(self._arrived(m)), [0] * len(sources), []
        now = self.current()
        own = {p: i for i, p in reversed(list(enumerate(now["parts"])))} if now else {}
        end = {"from": given, "refused": bad}
        with open(self._at("next.part"), "r+b" if here else "w+b") as out:
            for i, want in enumerate(m["parts"]):
                if i in here:
                    continue
                if stopped():
                    return {"ok": False, "why": "stopped", **end}
                data = self._part(now, own[want]) if want in own else None
                if data is None or hashlib.sha256(data).hexdigest() != want:
                    data = None
                    for s, ask in enumerate(sources):
                        if s in bad:
                            continue
                        try:
                            data = ask(want)
                        except OSError:
                            data = None
                        if data is None:
                            continue
                        if len(data) == _length(m, i) and hashlib.sha256(data).hexdigest() == want:
                            given[s] += 1
                            break
                        bad.append(s)
                        data = None
                    if data is None:
                        return {"ok": False, "why": "not_found", **end}
                out.seek(i * m["part_bytes"])
                out.write(data)
                out.flush()
                os.fsync(out.fileno())
                here.add(i)
                self._write("next.json", {"sig": m["sig"], "parts": sorted(here)})
        return {"ok": True, "why": None, **end}

    def switch(self, m, works):
        """Puts the arrived model in use once works(path) says it answers well on this device; otherwise the one before stays and this one is not
        offered again. {"ok", "why"}."""
        if genuine(m, self.public) or len(self._arrived(m)) != len(m["parts"]):
            return {"ok": False, "why": "not_complete"}
        path = self._at("next.part")
        with open(path, "rb") as f:                                           # read again whole: a power cut may have left a part broken
            broken = [i for i, p in enumerate(m["parts"]) if hashlib.sha256(f.read(m["part_bytes"])).hexdigest() != p] or ([-1] if f.read(1) else [])
        if broken:
            self._write("next.json", {"sig": m["sig"], "parts": [i for i in range(len(m["parts"])) if i not in broken] if broken != [-1] else []})
            return {"ok": False, "why": "not_complete"}
        try:
            fine = works(path) is True
        except Exception:                                                     # a model that stops its own check has failed it
            fine = False
        if not fine:
            self._write("refused.json", ((self._read("refused.json") or []) + [m["sig"]])[-20:])
            self._clear()
            return {"ok": False, "why": "failed_here"}
        before = self.current()
        os.replace(path, self.file(m))
        self._write("current.json", m)                                        # from here on the new one is in use
        self._clear()
        if before:
            os.remove(self.file(before))
        return {"ok": True, "why": None}

    def _clear(self):
        for name in ("next.part", "next.json"):
            if os.path.isfile(self._at(name)):
                os.remove(self._at(name))

    def remove(self):
        """One tap: the model and everything of it is gone from this device."""
        for name in os.listdir(self.folder):
            if name.endswith((".model", ".json", ".part", ".new")):
                os.remove(self._at(name))

    # ---- for the shop's other devices ----
    def _part(self, m, i):
        with open(self.file(m), "rb") as f:
            f.seek(i * m["part_bytes"])
            return f.read(_length(m, i))

    def give(self, want):
        """A part of the model in use, for another accepted device of this shop; None when it is not here."""
        now = self.current()
        if now is None or not isinstance(want, str) or want not in now["parts"]:
            return None
        return self._part(now, now["parts"].index(want))
