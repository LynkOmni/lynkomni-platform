"""The photos and videos of adverts in the cloud (LynkAds Studio, owner 25 December 2026; build section 12), used by services/ad_sales.py.
What a file is comes from its own bytes, read here (services/images.py and core/video_read.py): a device's word for its size, type or sound
is never used. A photo goes through LynkOmni's own picture scanner; a video is kept without its sound, and both pass the safety scan before
anyone else sees them. A file belongs to one advertiser: another one's file, or one that is gone, is refused. The log holds codes and
fingerprints, never a file or its description."""
import hashlib

from contract.tools.validate_contract import uuid7
from core import ad_media as AM, video_read as V
from core.branding import B
from services.improvements import Table

FACTS = ("type", "w", "h", "bytes", "ms", "codec", "sound")


class FileRefused(ValueError):
    def __init__(self, reason): super().__init__(reason); self.reason = reason


class VideoWork:
    def ready(self, data, facts):
        """The video as it is served: smaller, its sound taken out."""
        raise NotImplementedError


class SandboxVideoWork(VideoWork):
    """SANDBOX: keeps the video as it came. Shrinking it and taking its sound out come with the real worker (ledger later item
    video_processing); until then the pages play every video muted."""
    def ready(self, data, facts): return bytes(data)


class VideoSafety:
    def scan(self, video_id, data):
        """{"state": "clean" | "held" | "refused"}."""
        raise NotImplementedError


class SandboxVideoSafety(VideoSafety):
    """SANDBOX: answers clean, except for videos given to hold or refuse in tests (ledger later item video_safety_scan)."""
    def __init__(self, hold=(), refuse=()): self.hold, self.refuse = set(hold), set(refuse)

    def scan(self, video_id, data):
        h = hashlib.sha256(data).hexdigest()
        return {"state": "refused" if h in self.refuse else "held" if h in self.hold else "clean", "status": "sandbox"}


class AdFiles:
    def __init__(self, platform, work=None, safety=None):
        self.p, self.work, self.safety = platform, work or SandboxVideoWork(), safety or SandboxVideoSafety()
        self.t, self.store = Table(platform.c.store.db, "ad_files"), {}

    # ---- taking files in
    def photo(self, org, data, ask=False):
        """A photo for an advert. A photo that breaks a rule raises services.images.PictureRefused with every problem at once; with ask, one
        the person believes is fine goes to the look with the advert instead."""
        from services.images import inspect
        r = self.p.images.add(org, "ad_photo", data, ask_for_check=ask)
        k, w, h = inspect(data)
        return self._keep(r["picture_id"], org, {"type": k, "w": w, "h": h, "bytes": len(data)}, "photo", data, r["state"] != "confirmed")

    def video(self, org, data):
        f, v = V.read(bytes(data)), AM.M["video"]
        if "refused" in f: raise FileRefused(f["refused"])
        if f["type"] not in v["types"] or f["codec"] not in v["codecs"]: raise FileRefused("codec")
        if len(data) > v["max_bytes"]: raise FileRefused("heavy")
        if max(f["w"], f["h"]) > v["max_side"]: raise FileRefused("video_size")
        if f["ms"] < v["seconds"][0] * 1000: raise FileRefused("length")
        if sum(x["org"] == org and x["what"] == "video" and not x["gone"] for _, x in self.t.items()) >= v["count"]: raise FileRefused("too_many")
        i = uuid7(); kept = self.work.ready(data, f); s = self.safety.scan(i, kept)["state"]
        if s == "refused": raise FileRefused("not_allowed")
        self.store[i] = kept
        return self._keep(i, org, {**f, "bytes": len(data)}, "video", data, s != "clean")

    def _keep(self, i, org, facts, what, data, held):
        self.t.put(i, {"org": org, "what": what, "facts": facts, "held": held, "gone": False, "sha256": hashlib.sha256(data).hexdigest()})
        self.p.ad_sales._log("adfile.added", file=i, kind=what, held=held)
        return {"id": i, **facts, **({"asked": True} if held else {})}

    def library(self, org):
        """The advertiser's own files, newest first, to use again."""
        return [{"id": i, "what": x["what"], **x["facts"], **({"asked": True} if x["held"] else {})} for i, x in reversed(sorted(self.t.items())) if x["org"] == org and not x["gone"]]

    def remove(self, org, i, used):
        """used: the files of adverts that still run or wait; those stay until the advert has ended."""
        x = self.t.get(i)
        if not x or x["org"] != org or x["gone"]: return "file"
        if i in used: return "used"
        self._drop(i, x); return ""

    def _drop(self, i, x):
        x["gone"] = True; self.store.pop(i, None)
        if x["what"] == "photo" and not (self.p.images.pics.get(i) or {"removed": True}).get("removed"): self.p.images.remove(x["org"], i)
        self.p.ad_sales._log("adfile.removed", file=i)

    # ---- what an advert may use
    def settle(self, org, media):
        """The advert's files with the cloud's own facts in place of the device's. Raises FileRefused("file") for a file that is not this
        advertiser's, is gone, or is of the other kind."""
        if not media: return None
        def own(f, what):
            x = self.t.get(f.get("id", ""))
            if not x or x["org"] != org or x["gone"] or x["what"] != what: raise FileRefused("file")
            out = {k: v for k, v in f.items() if k not in FACTS and k not in ("asked", "src")}
            return {**out, **x["facts"], **({"asked": True} if x["held"] else {})}
        return {**media, "files": [own(f, "video" if media["format"] == "video" else "photo") for f in media["files"]], "cover": own(media["cover"], "photo") if media["cover"] else None}

    @staticmethod
    def ids(media): return [f["id"] for f in media["files"] + ([media["cover"]] if media["cover"] else []) if f.get("id")] if media else []

    def looked(self, media, who):
        """A person approved the advert with these files: a file that waited for a person may show now."""
        for i in self.ids(media):
            x = self.t.get(i)
            if x and x["held"]:
                if x["what"] == "photo" and self.p.images.pics.get(i)["state"] == "accepted": self.p.images.decide(i, True, who)
                x["held"] = False

    def may_show(self, media):
        """Every file is here, looked at and shown by its own service; one that was reported or removed since then takes the advert back to words."""
        for i in self.ids(media):
            x = self.t.get(i)
            if not x or x["gone"] or x["held"] or (x["what"] == "photo" and self.p.images.pics.get(i)["state"] != "confirmed"): return False
        return True
