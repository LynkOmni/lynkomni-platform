"""LynkCCTV's video in the cloud (CCTV UPDATE, master blueprint section 89; improvements 27 and 28; catalog/cctv.v1.json cloud). What comes in
is already locked by the site (core/camera_keys.py), and there is no key here to open it. Each piece is kept in two places inside the region
the owner chose. It is called safe only when both places have given its fingerprint back; a copy that is lost or damaged is made again from
the other one. When its time is over both copies go, and the day's sealed key with the last of them."""
import hashlib
import json
import os

from core.camera_keys import RULES
from core.cctv import REG
from services.improvements import Table

DAY, TIERS = 86_400, ("free", "plus", "pro", "max")
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "enterprise.v1.json"), encoding="utf-8") as _f:
    REGIONS = tuple(json.load(_f)["data_region"]["regions"])


class Away(Exception):
    """A place did not answer."""


class VideoStore:
    """One place that keeps locked pieces (providers/registry.v1.json video_storage). name says where; put gives back what it kept."""
    name = region = ""

    def put(self, key, blob): raise NotImplementedError          # returns the fingerprint of what is now there
    def get(self, key): raise NotImplementedError                 # the piece, or None
    def drop(self, key): raise NotImplementedError


class SandboxVideoStore(VideoStore):
    """SANDBOX: keeps locked pieces in memory for the tests and the emulators."""
    def __init__(self, name, region):
        self.name, self.region, self.kept, self.away = name, region, {}, False

    def _there(self):
        if self.away:
            raise Away(self.name)

    def put(self, key, blob):
        self._there(); self.kept[key] = blob
        return hashlib.sha256(blob).hexdigest()

    def get(self, key):
        self._there()
        return self.kept.get(key)

    def drop(self, key):
        self._there(); self.kept.pop(key, None)


class CameraCloud:
    def __init__(self, db, stores, told=None):
        """told(kind, business, facts): "safe", "copy_lost" and "gone", for the events. facts never hold a picture, a key or a name."""
        self.sites, self.days, self.pieces = (Table(db, f"cam_{n}") for n in ("sites", "days", "pieces"))
        self.stores, self.told = list(stores), told or (lambda *a: None)

    def _places(self, region):
        return [s for s in self.stores if s.region == region][: RULES["copies"]]

    # ---- the owner's choice
    def switch_on(self, business, site, region, tier, site_public, spare, wrote_code_down):
        """The cloud starts for a site only when the owner chose where, and has the recovery code on paper. spare: the site's key, locked with it."""
        if not wrote_code_down or not spare:
            return "write_code_first"
        if region not in REGIONS or tier not in TIERS:
            return "choose_region"
        if len(self._places(region)) < RULES["copies"]:
            return "not_here_yet"
        was = self.sites.get(site)
        if was and was["business"] != business:
            return "not_yours"
        if was and was["region"] != region and any(p["site"] == site and p["state"] != "gone" for _, p in self.pieces.items()):
            return "video_elsewhere"                                 # it never moves to another region by itself
        self.sites.put(site, {"business": business, "region": region, "keep_days": REG["limits"]["clip_days"][TIERS.index(tier)], "public": site_public.hex(), "spare": spare.hex()})
        return None

    def spare(self, business, site):
        s = self.sites.get(site)
        return bytes.fromhex(s["spare"]) if s and s["business"] == business else None

    # ---- pieces
    def put(self, business, site, piece, sealed_day, blob, now):
        """One locked piece from the site. The same one again changes nothing. Returns its state, or why not."""
        s = self.sites.get(site)
        if not s or s["business"] != business:
            return "not_yours"
        if not all(isinstance(piece[k], int) for k in ("start", "end")) or not piece["start"] < piece["end"] <= now + DAY:
            return "not_whole"
        key = f"{business}/{site}/{piece['camera']}/{piece['start']}-{piece['digest'][:16]}"
        p = self.pieces.get(key)
        if p is None:
            p = {"business": business, "site": site, "camera": piece["camera"], "start": piece["start"], "end": piece["end"], "digest": piece["digest"], "bytes": len(blob), "locked": hashlib.sha256(blob).hexdigest(), "at": [], "state": "waiting", "checked": now}
            day = f"{site}/{piece['camera']}/{piece['start'] // DAY}"
            if day not in self.days:
                self.days.put(day, {"sealed": sealed_day.hex()})
        elif p["state"] == "gone":
            return "gone"
        elif p["locked"] != hashlib.sha256(blob).hexdigest():
            blob = self._good(p, key)                                  # the site locked it again: what is already kept stays
            if blob is None:
                return "not_whole"
        return self._copy(key, p, blob, s["region"])

    def _copy(self, key, p, blob, region):
        for place in self._places(region):
            if place.name not in p["at"]:
                try:
                    if place.put(key, blob) == p["locked"]:
                        p["at"] = p["at"] + [place.name]
                except Away:
                    continue
        was, p["state"] = p["state"], ("waiting", "one_copy", "safe")[min(2, len(p["at"]))]
        self.pieces.put(key, dict(p))
        if p["state"] == "safe" and was != "safe":
            self.told("safe", p["business"], {"site": p["site"], "camera": p["camera"], "start": p["start"], "end": p["end"], "digest": p["digest"]})
        return p["state"]

    def _good(self, p, key):
        for place in self.stores:
            if place.name in p["at"]:
                try:
                    b = place.get(key)
                except Away:
                    continue
                if b is not None and hashlib.sha256(b).hexdigest() == p["locked"]:
                    return b
        return None

    def get(self, business, key):
        """The locked piece and the day's sealed key, from whichever place answers. Nothing here can open them."""
        p = self.pieces.get(key)
        if not p or p["business"] != business or p["state"] == "gone":
            return None
        b = self._good(p, key)
        return b and {"piece": {k: p[k] for k in ("camera", "start", "end", "digest")}, "blob": b, "day": bytes.fromhex(self.days[f"{p['site']}/{p['camera']}/{p['start'] // DAY}"]["sealed"])}

    def find(self, business, site, camera=None, start=0, end=1 << 53):
        return [k for k, p in self.pieces.items() if p["business"] == business and p["site"] == site and p["state"] != "gone" and camera in (None, p["camera"]) and p["start"] < end and p["end"] > start]

    # ---- the clock
    def tick(self, now):
        """Copies that failed are tried again; every copy is looked at each week; what is too old goes, in both places."""
        for key, p in self.pieces.items():
            if p["state"] == "gone":
                continue
            s = self.sites[p["site"]]
            if p["end"] + s["keep_days"] * DAY <= now:
                self._gone(key, p)
            elif p["state"] != "safe" or now - p["checked"] >= RULES["check_days"] * DAY:
                self._look(key, p, s["region"], now)

    def _look(self, key, p, region, now):
        lost, good = [], None
        for place in self.stores:
            if place.name in p["at"]:
                try:
                    b = place.get(key)
                except Away:
                    continue                                            # not answering is not lost: looked at again the next time
                if b is not None and hashlib.sha256(b).hexdigest() == p["locked"]:
                    good = b
                else:
                    lost.append(place.name)
        if lost:
            p["at"] = [n for n in p["at"] if n not in lost]
            p["state"] = "one_copy" if p["at"] else "waiting"
            self.told("copy_lost", p["business"], {"site": p["site"], "camera": p["camera"], "start": p["start"], "end": p["end"], "left": len(p["at"])})
        p["checked"] = now
        if good is not None:
            self._copy(key, p, good, region)
        else:
            self.pieces.put(key, dict(p))

    def _gone(self, key, p):
        left = []
        for place in self.stores:
            if place.name in p["at"]:
                try:
                    place.drop(key)
                except Away:
                    left.append(place.name)                             # tried again until it is really gone
        p["at"] = left
        if left:
            self.pieces.put(key, dict(p))
            return
        p["state"] = "gone"
        self.pieces.put(key, dict(p))
        day = f"{p['site']}/{p['camera']}/{p['start'] // DAY}"
        if not any(q["state"] != "gone" and f"{q['site']}/{q['camera']}/{q['start'] // DAY}" == day for _, q in self.pieces.items()):
            self.days.pop(day)
        self.told("gone", p["business"], {"site": p["site"], "camera": p["camera"], "start": p["start"], "end": p["end"], "digest": p["digest"]})
