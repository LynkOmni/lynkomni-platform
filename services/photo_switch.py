"""Photos on or off (owner, 30 December 2026; catalog/photos.v1.json switch and uploads).

One main switch, one choice for each service or page, and one switch for each picture. Every act says who, when and why. show()
is core/photos.py show() with the switches of this moment, so a removed picture is replaced in the same moment."""
import datetime

from core import photos as PH


class Refused(ValueError):
    """The act was not done; the words say why."""


class PhotoSwitch:
    def __init__(self, doc=None, root=PH.ROOT, now=None):
        self.doc, self.root = doc or PH.P, root
        self.now = now or (lambda: datetime.datetime.now(datetime.timezone.utc))
        self.main, self.chosen, self.removed, self.log = True, {}, {}, []

    def _may(self, role):
        if role not in self.doc["switch"]["roles"]:
            raise Refused("only the owner, or the person the owner chose, changes pictures")

    def _write(self, act, who, **k):
        t = self.now()
        since = t - datetime.timedelta(days=self.doc["switch"]["keep_log_days"])
        self.log = [x for x in self.log if x["at"] >= since] + [{"act": act, "who": who, "at": t, **k}]

    def set_main(self, on, who, role):
        self._may(role)
        self.main = bool(on)
        self._write("main", who, to=self.main)

    def choose(self, name, mode, who, role):
        """For a service (its family) or one page (its use). None goes back to the choice above it."""
        self._may(role)
        if not any(name in (u["id"], u["family"]) for u in self.doc["uses"]):
            raise Refused("there is no such service or page")
        if mode is None:
            self.chosen.pop(name, None)
        elif mode in self.doc["switch"]["modes"]:
            self.chosen[name] = mode
        else:
            raise Refused("there is no such choice")
        self._write("choose", who, name=name, to=mode)

    def _row(self, key):
        row = next((r for r in self.doc["approved"] if PH.key(r) == key), None)
        if row is None:
            raise Refused("there is no such picture")
        return row

    def remove(self, key, who, role, why):
        """Gone everywhere at once. Returns what stands in each of its places now."""
        self._may(role)
        row = self._row(key)
        if not (why or "").strip():
            raise Refused("say why it is removed")
        self.removed[key] = why.strip()
        self._write("remove", who, picture=key, why=why.strip())
        return {u: self.show(u) for u in row["uses"]}

    def put_back(self, key, who, role):
        self._may(role); self._row(key)
        self.removed.pop(key, None)
        self._write("put_back", who, picture=key)

    def uploaded(self, row, who, role):
        """An own picture that passed the checks (tools/photos/keep.py own) takes its places first."""
        self._may(role)
        if row.get("source") != "lynkomni" or row not in self.doc["approved"]:
            raise Refused("this picture has not passed the checks")
        row["first"] = 1 + max((r.get("first", 0) for r in self.doc["approved"]), default=0)
        self._write("upload", who, picture=PH.key(row))
        return {u: self.show(u) for u in row["uses"]}

    def show(self, use, **k):
        t = self.now()
        return PH.show(use, doc=self.doc, root=self.root, day=t.date().toordinal(),
                       switch={"main": self.main, "chosen": self.chosen, "removed": self.removed}, **k)

    def reserves(self):
        """Uses with fewer than two pictures left: the next one to go would leave the drawing."""
        out = {}
        for u in self.doc["uses"]:
            if u["use"] == "photo":
                n = sum(1 for r in self.doc["approved"] if u["id"] in r["uses"] and PH.key(r) not in self.removed)
                if n < 2:
                    out[u["id"]] = n
        return out
