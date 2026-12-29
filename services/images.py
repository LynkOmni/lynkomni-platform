"""The picture intake (PROFILE AND BRAND UPDATE, master blueprint 106.6; catalog/branding.v1.json pictures).

Every profile picture, logo, cover photo and product photo comes in here, on every plan, Free included:
- the type is read from the file's own bytes, never its name: PNG, JPEG and WebP only; SVG, GIF, animated pictures, programs,
  archives and anything with markup are refused;
- the size and shape are checked against the kind (core/branding.py picture_problem); a logo also passes services/merchant_logo.validate;
- location, camera and comment data are removed here, byte by byte, before anything is kept;
- the kept part is the crop the person chose (core/branding.py crop_box), resized into the kind's sizes and kept as WebP by the
  picture processor (providers ledger later item picture_processing; the sandbox keeps the cleaned original);
- nothing shows until LynkOmni's own safety scan says it is clean (providers ledger later item picture_safety_scan); a held picture waits for a person
  (staff review, section 12) and a refused one is deleted;
- every public picture can be reported; pictures are never used to recognise a face.
Events carry the picture's id, kind and fingerprint only, never its bytes or a description's words (contract version 22; a
person's picture in identity/events.v1.json)."""
import hashlib
import struct

from contract.tools.validate_contract import uuid7
from core import branding as BR
from core import picture_look as PL
from core import picture_scan as PS
from services import merchant_logo
from services.improvements import Table

MARKUP = (b"<svg", b"<script", b"<?xml", b"<html", b"<!doctype", b"javascript:", b"<iframe", b"<object", b"<embed")
PROGRAMS = (b"MZ", b"\x7fELF", b"#!", b"PK\x03\x04", b"\xca\xfe\xba\xbe", b"\xcf\xfa\xed\xfe", b"Rar!", b"7z\xbc\xaf")


class PictureRefused(ValueError):
    """Why a picture cannot be kept: reason is the first, problems every rule broken at once, each with its numbers or the boxes
    where the scan found it (the screens turn them into words, bd_why_* in web/shell, with each reason's fix)."""
    def __init__(self, reason, problems=None):
        super().__init__(reason)
        self.reason = reason
        self.problems = problems or [{"reason": reason}]


# ---- what the bytes are ------------------------------------------------------------------------------------------------------------
def inspect(data):
    """(format, width, height) from the file's own bytes, or PictureRefused with a reason code."""
    if not isinstance(data, (bytes, bytearray)) or not data:
        raise PictureRefused("empty")
    data = bytes(data)
    head = data[:16]
    if any(head.startswith(p) for p in PROGRAMS):
        raise PictureRefused("program")
    if head[:6] in (b"GIF87a", b"GIF89a"):
        raise PictureRefused("gif")
    low = data[:4096].lower() + data[-4096:].lower()
    if any(m in low for m in MARKUP) or data.lstrip()[:1] == b"<":
        raise PictureRefused("svg_or_markup")
    try:
        if data[:8] == b"\x89PNG\r\n\x1a\n":
            if b"acTL" in data[:256]:
                raise PictureRefused("animated")
            return ("png",) + tuple(merchant_logo._png(data))
        if data[:3] == b"\xff\xd8\xff":
            return ("jpeg",) + tuple(merchant_logo._jpeg(data))
        if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            if b"ANIM" in data[:64]:
                raise PictureRefused("animated")
            return ("webp",) + tuple(merchant_logo._webp(data))
    except merchant_logo.LogoRejected as e:
        raise PictureRefused("animated" if "Animated" in str(e) else "damaged")
    raise PictureRefused("not_a_picture")


# ---- removing location, camera and comment data ------------------------------------------------------------------------------------
PNG_DROP = {b"tEXt", b"zTXt", b"iTXt", b"eXIf", b"tIME"}
JPEG_KEEP_APP = {0xE0, 0xE2, 0xEE}          # JFIF, the colour profile and Adobe's colour note; every other APPn and comments go


def _strip_png(b):
    out, i = [b[:8]], 8
    while i + 12 <= len(b):
        n = struct.unpack(">I", b[i:i + 4])[0]
        kind = b[i + 4:i + 8]
        end = i + 12 + n
        if kind not in PNG_DROP:
            out.append(b[i:end])
        i = end
        if kind == b"IEND":
            break
    return b"".join(out)


def _strip_jpeg(b):
    out, i = [b[:2]], 2
    while i + 4 <= len(b):
        if b[i] != 0xFF:
            return b                                   # not a clean segment layout: keep as it is (the scan still runs)
        marker = b[i + 1]
        if marker == 0xDA:                             # start of the picture data: copy the rest as it is
            out.append(b[i:])
            return b"".join(out)
        if 0xD0 <= marker <= 0xD7 or marker == 0x01:
            out.append(b[i:i + 2]); i += 2
            continue
        n = struct.unpack(">H", b[i + 2:i + 4])[0]
        seg = b[i:i + 2 + n]
        if not ((0xE0 <= marker <= 0xEF and marker not in JPEG_KEEP_APP) or marker == 0xFE):
            out.append(seg)
        i += 2 + n
    return b"".join(out)


def _strip_webp(b):
    chunks, i = [], 12
    while i + 8 <= len(b):
        kind = b[i:i + 4]
        n = struct.unpack("<I", b[i + 4:i + 8])[0]
        body = b[i + 8:i + 8 + n]
        i += 8 + n + (n & 1)
        if kind in (b"EXIF", b"XMP "):
            continue
        if kind == b"VP8X" and body:
            body = bytes([body[0] & ~0x0C]) + body[1:]        # the EXIF and XMP flags are cleared with their chunks
        chunks.append(kind + struct.pack("<I", n) + body + (b"\x00" if n & 1 else b""))
    payload = b"WEBP" + b"".join(chunks)
    return b"RIFF" + struct.pack("<I", len(payload)) + payload


def strip(fmt, data):
    """The same picture without location, camera or comment data."""
    return {"png": _strip_png, "jpeg": _strip_jpeg, "webp": _strip_webp}[fmt](bytes(data))


# ---- the pixels the scanner reads ----------------------------------------------------------------------------------------------
def pixels(data):
    """(width, height, RGBA bytes) of the picture made small for the scan (longest side at most scan.size), read with Pillow on
    LynkOmni's own servers."""
    import io
    from PIL import Image
    im = Image.open(io.BytesIO(bytes(data)))
    im.load()
    im = im.convert("RGBA")
    f = (max(im.size) + PS.S["size"] - 1) // PS.S["size"]
    if f > 1:
        im = im.reduce(f)
    return im.width, im.height, im.tobytes()


# ---- partners: storage, processing and the safety scan ------------------------------------------------------------------------------
class PictureStore:
    def put(self, key, data):
        raise NotImplementedError

    def get(self, key):
        raise NotImplementedError

    def delete(self, key):
        raise NotImplementedError


class SandboxPictureStore(PictureStore):
    """SANDBOX: keeps pictures in memory. The real store keeps them in the person's data region and delivers them as images
    (LynkOmni's own storage, providers ledger later item picture_storage)."""
    def __init__(self):
        self.files = {}

    def put(self, key, data):
        self.files[key] = bytes(data)

    def get(self, key):
        return self.files.get(key)

    def delete(self, key):
        self.files.pop(key, None)


class PictureProcessor:
    def sizes(self, fmt, data, box, sizes):
        """{size: WebP bytes} of the crop box at each size."""
        raise NotImplementedError


class SandboxPictureProcessor(PictureProcessor):
    """SANDBOX: keeps the cleaned original for every size; resizing and WebP come with the real processor (ledger later
    item picture_processing)."""
    def sizes(self, fmt, data, box, sizes):
        return {str(s): bytes(data) for s in sizes}


class PictureSafety:
    def scan(self, picture_id, data):
        """{"state": "clean" | "held" | "refused" | "pending"}."""
        raise NotImplementedError


class SandboxPictureSafety(PictureSafety):
    """SANDBOX: answers clean so the screens can be tried, except for pictures given to hold or refuse in tests. The real
    scan on LynkOmni's own servers (ledger later item picture_safety_scan) decides before any picture is shown to anyone else."""
    def __init__(self, hold=(), refuse=()):
        self.hold, self.refuse = set(hold), set(refuse)

    def scan(self, picture_id, data):
        h = hashlib.sha256(data).hexdigest()
        if h in self.refuse:
            return {"state": "refused", "status": "sandbox"}
        if h in self.hold:
            return {"state": "held", "status": "sandbox"}
        return {"state": "clean", "status": "sandbox"}


# ---- the service --------------------------------------------------------------------------------------------------------------------
BUSINESS_KINDS = ("logo", "cover", "product_photo")
QUIET = ("buyer", "advertiser", "place", "maker", "developer")                      # an advert's photos belong to the advert; a review's pictures: the market says so itself (services/market.py), never a brand event
def _tells(kind, for_id): return BR.KINDS[kind]["who"] not in QUIET and not (kind == "logo" and for_id)      # an app's own logo on LynkHub is no part of a business's look


class Images:
    """platform.images: every picture on every plan. A person's picture lives on their identity stream, a business's on its own."""
    def __init__(s, p, store=None, processor=None, safety=None):
        s.p = p
        s.store, s.processor, s.safety = store or SandboxPictureStore(), processor or SandboxPictureProcessor(), safety or SandboxPictureSafety()
        db = p.c.store.db
        s.review = None                                  # the staff review of build section 12 (services/look_review.py): (picture, owner, why, by) -> hidden
        s.pics, s.looks, s.refusals = Table(db, "pictures"), Table(db, "brand_looks"), Table(db, "picture_refusals")

    def _emit(s, owner, type_, payload, person=False):
        if person:
            return s.p.account.emit(owner, type_, payload)
        s.p.c.store.append(owner, "server", type_, payload)

    # -- adding ---------------------------------------------------------------------------------------------------------------------
    def add(s, owner, kind, data, for_id=None, zoom=100, x=50, y=50, visibility=None, ask_for_check=False):
        """Checks, cleans, crops, sizes and scans a picture. Returns {"picture_id", "state"}: confirmed when it shows, accepted while
        a person checks a held picture. A picture that breaks any rule raises PictureRefused with every problem at once and keeps
        nothing. ask_for_check: the person believes the scan is wrong; when every problem is one a person may look at again
        (scan.ask_for_check), the picture is kept hidden until a person at LynkOmni decides. Pictures are LynkOmni's own work in every
        country: no partner is needed."""
        if kind not in BR.KINDS:
            raise PictureRefused("unknown_kind")
        person = BR.KINDS[kind]["who"] == "person"
        try:
            fmt, w, h = inspect(data)
        except PictureRefused as e:
            s._count(e.problems)
            raise
        problems = BR.picture_problems(kind, w, h, len(data))
        if kind == "logo" and not problems:
            try:
                merchant_logo.validate(data)
            except merchant_logo.LogoRejected:
                problems.append({"reason": "logo_rules"})
        mine = [r for _, r in s.pics.items() if r["owner"] == owner and r["kind"] == kind and r.get("for_id") == for_id and r["state"] != "failed"]
        limit = BR.KINDS[kind]["count"]
        if limit > 1 and len(mine) >= limit:
            problems.append({"reason": "too_many", "limit": limit})
        clean = strip(fmt, data)
        try:
            pw, ph, rgba = pixels(clean)
        except Exception:
            s._count([{"reason": "damaged"}])
            raise PictureRefused("damaged")
        found = PS.scan(kind, pw, ph, rgba)
        problems += [dict(p, scale=[w, pw]) for p in found["problems"]]
        if "duplicate" in PS.CHECKS[kind] and any(r.get("fingerprint") and PS.distance(r["fingerprint"], found["fingerprint"]) <= PS.S["duplicate_bits"] for r in mine):
            problems.append({"reason": "duplicate"})
        held_by_person = bool(problems) and ask_for_check and all(p["reason"] in PS.S["ask_for_check"] for p in problems)
        if problems and not held_by_person:
            s._count(problems)
            raise PictureRefused(problems[0]["reason"], problems)
        box = (0, 0, w, h) if BR.KINDS[kind].get("whole") else BR.crop_box(kind, w, h, zoom, x, y)   # an advert's photo is cut for each place later
        pid = uuid7()
        sha = hashlib.sha256(clean).hexdigest()
        for size, blob in s.processor.sizes(fmt, clean, box, BR.KINDS[kind]["sizes"]).items():
            s.store.put(f"{pid}/{size}", blob)
        scan = {"state": "held"} if held_by_person else s.safety.scan(pid, clean)
        state = {"clean": "confirmed", "held": "accepted", "pending": "accepted"}.get(scan["state"], "failed")
        if state == "failed":
            for size in BR.KINDS[kind]["sizes"]:
                s.store.delete(f"{pid}/{size}")
            s._count([{"reason": "not_allowed"}])
            raise PictureRefused("not_allowed")
        if limit == 1:                                   # one avatar, logo or cover: the old one is deleted
            for r in mine:
                s._delete(r)
        position = len(mine) if limit > 1 else 0
        s.pics.put(pid, {"owner": owner, "kind": kind, "for_id": for_id, "sha256": sha, "box": list(box), "position": position,
                         "state": state, "review": ("asked" if held_by_person else scan["state"]) if state == "accepted" else None, "described": False,
                         "asked_about": [p["reason"] for p in problems] if held_by_person else [], "fingerprint": found["fingerprint"], **({"look": PL.look(pw, ph, rgba)} if kind == "product_photo" else {}),
                         "visibility": visibility or (BR.B["avatar_visibility"]["default"] if person else None), "reports": 0})
        if s.review and BR.KINDS[kind]["who"] != "advertiser" and (held_by_person or scan["state"] == "held"):   # an advert's photo is looked at with its advert (services/ad_files.py)
            s.review(pid, owner, "asked" if held_by_person else "held")
        if person:
            s._emit(owner, "ProfilePictureChanged", {"lynkid": s.p.account._lynkid(owner), "visibility": s.pics.get(pid)["visibility"]}, person=True)
        elif _tells(kind, for_id):
            s._emit(owner, "PictureAdded", {"picture_id": pid, "kind": kind, "sha256": sha, **({"for_id": for_id} if for_id else {}), "order_index": position})
            s._emit(owner, "PictureChecked", {"picture_id": pid, "result": "shown" if state == "confirmed" else "held"})
        return {"picture_id": pid, "state": state}

    def _count(s, problems):
        """Refused pictures keep nothing: only a count by reason, for staff to tune the scanner."""
        for p in problems:
            r = s.refusals.get(p["reason"]) or {"count": 0}
            s.refusals.put(p["reason"], {"count": r["count"] + 1})

    def refusal_totals(s):
        return {k: r["count"] for k, r in s.refusals.items()}

    def decide(s, picture_id, show, by_staff):
        """A person at LynkOmni decides on a picture held after Ask for a check (staff review, section 12): shown, or deleted."""
        if not by_staff:
            raise PermissionError("only a person at LynkOmni decides on a held picture")
        r = s.pics.get(picture_id)
        if not r or r["state"] != "accepted":
            raise KeyError("no held picture")
        if show:
            r["state"], r["review"] = "confirmed", None
        else:
            s._delete(r)
        s._checked(picture_id, r, show)
        return r["state"]

    def _checked(s, picture_id, r, show):
        if BR.KINDS[r["kind"]]["who"] == "business" and _tells(r["kind"], r.get("for_id")):
            s._emit(r["owner"], "PictureChecked", {"picture_id": picture_id, "result": "shown" if show else "refused"})

    def decided(s, picture_id, fine):
        """What the staff review decided. A refused picture stays hidden, not deleted, while its owner may ask for another look."""
        r = s.pics.get(picture_id)
        if not r or r.get("removed"):
            return
        r["state"], r["review"] = ("confirmed", None) if fine else ("accepted", "refused")
        s._checked(picture_id, r, fine)

    def forget(s, picture_id):
        """The time to ask for another look is over: the files of a refused picture are deleted."""
        r = s.pics.get(picture_id)
        if r and not r.get("removed"):
            s._delete(r)

    def _delete(s, r):
        if s.review and not s.p.look_review.gone(r._k):  # LynkSafety needs it: gone for everyone, its files kept for them alone
            r["state"], r["removed"] = "failed", True
            return
        for size in BR.KINDS[r["kind"]]["sizes"]:
            s.store.delete(f"{r._k}/{size}")
        r["state"] = "failed"
        r["removed"] = True

    def remove(s, owner, picture_id):
        r = s.pics.get(picture_id)
        if not r or r["owner"] != owner or r.get("removed"):
            raise KeyError("no such picture")
        person = BR.KINDS[r["kind"]]["who"] == "person"
        s._delete(r)
        if person:
            s._emit(owner, "ProfilePictureRemoved", {"lynkid": s.p.account._lynkid(owner)}, person=True)
        else:
            if _tells(r["kind"], r.get("for_id")):
                s._emit(owner, "PictureRemoved", {"picture_id": picture_id})
            s._renumber(owner, r["kind"], r.get("for_id"))

    def _renumber(s, owner, kind, for_id):
        rows = sorted((r for _, r in s.pics.items() if r["owner"] == owner and r["kind"] == kind and r.get("for_id") == for_id and not r.get("removed")),
                      key=lambda r: r["position"])
        for i, r in enumerate(rows):
            r["position"] = i

    def reorder(s, owner, for_id, order):
        """Product photos in a new order; the first is the cover."""
        rows = {k: r for k, r in s.pics.items() if r["owner"] == owner and r["kind"] == "product_photo" and r.get("for_id") == for_id and not r.get("removed")}
        if sorted(order) != sorted(rows):
            raise ValueError("the new order must hold exactly the photos of this item")
        for i, k in enumerate(order):
            rows[k]["position"] = i
        s._emit(owner, "PicturesReordered", {"for_id": for_id, "order": list(order)})

    def describe(s, owner, picture_id, text, by_person=True):
        """Every photo needs a description for screen readers; LynkAssist may suggest one, a person confirms it."""
        r = s.pics.get(picture_id)
        if not r or r["owner"] != owner:
            raise KeyError("no such picture")
        if not by_person:
            raise PermissionError("a person confirms a description; LynkAssist only suggests it")
        text = (text or "").strip()
        if not text or len(text) > 250:
            raise ValueError("a description is 1 to 250 characters")
        r["description"], r["described"] = text, True
        if BR.KINDS[r["kind"]]["who"] == "business":
            s._emit(owner, "PictureDescribed", {"picture_id": picture_id, "sha256": hashlib.sha256(text.encode()).hexdigest()})

    def set_visibility(s, person, visibility):
        if visibility not in BR.B["avatar_visibility"]["choices"]:
            raise ValueError("unknown choice")
        for _, r in s.pics.items():
            if r["owner"] == person and r["kind"] == "avatar" and not r.get("removed"):
                r["visibility"] = visibility
                s._emit(person, "ProfilePictureChanged", {"lynkid": s.p.account._lynkid(person), "visibility": visibility}, person=True)
                return visibility
        raise KeyError("no picture")

    # -- showing --------------------------------------------------------------------------------------------------------------------
    def shown(s, owner, kind, for_id=None, viewer="anyone"):
        """The picture ids that show to this viewer, in order. Nothing shows before the scan is clean; a person's picture follows
        their choice, and anyone else sees the initials."""
        out = []
        for k, r in s.pics.items():
            if r["owner"] != owner or r["kind"] != kind or r.get("for_id") != for_id or r["state"] != "confirmed":
                continue
            if r.get("visibility") and not BR.visible(r["visibility"], viewer):
                continue
            out.append((r["position"], k))
        return [k for _, k in sorted(out)]

    def report(s, picture_id, reason, by=None):
        """Report this picture: it is hidden at once from the reporter and waits for a person (staff review, section 12). Harmful, adult
        and copied pictures, and any picture several people report, are hidden from everyone until then. by: who reports, so one person
        counts once; the owner is never told who it was."""
        r = s.pics.get(picture_id)
        if not r or r.get("removed"):
            raise KeyError("no such picture")
        if reason not in ("harmful", "adult", "copies_a_brand", "not_theirs", "other"):
            raise ValueError("unknown reason")
        r["reports"] = r["reports"] + 1
        hide = s.review(picture_id, r["owner"], reason, by or f"report {r['reports']}") if s.review else r["reports"] >= 3 or reason == "copies_a_brand"
        if hide and r["state"] == "confirmed":
            r["state"], r["review"] = "accepted", "reported"
        return {"held": r["state"] == "accepted"}

    # -- the business's look ---------------------------------------------------------------------------------------------------------
    def set_colours(s, m, main, second=None):
        """The business's brand colours: one main colour and an optional second, turned into the accessible palette. None resets
        to the neutral LynkOmni theme."""
        if main is None:
            s.looks.put(m, {"main": None, "second": None})
            s._emit(m, "BrandLookReset", {})
            return None
        p = BR.palette(main)
        if p is None:
            raise ValueError("not a colour")
        q = BR.palette(second) if second else None
        if second and q is None:
            raise ValueError("not a colour")
        s.looks.put(m, {"main": p["colour"], "second": q["colour"] if q else None})
        s._emit(m, "BrandColoursSet", {"main": p["colour"], **({"second": q["colour"]} if q else {}), "adjusted": p["adjusted"] or bool(q and q["adjusted"]),
                                       "near_lynkomni": p["near_lynkomni"]})
        return {"main": p, "second": q}

    def look(s, m, place):
        """What a place shows of the business: its palette only where the business's look applies, else the neutral theme with at
        most the logo and name."""
        r = s.looks.get(m)
        logo = s.shown(m, "logo")
        if not BR.themed(place):
            return {"themed": False, "palette": None, "logo": logo[0] if logo else None, "cover": None}
        cover = s.shown(m, "cover")
        return {"themed": True, "palette": BR.palette(r["main"]) if r and r["main"] else None, "second": BR.palette(r["second"]) if r and r.get("second") else None,
                "logo": logo[0] if logo else None, "cover": cover[0] if cover else None}
