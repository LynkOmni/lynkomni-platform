"""A business's own photos on LynkBooking (section 8; blueprint 64.12.12 and 106): of a service and its earlier work, a place, a room, a vehicle class, a line or an event.

Every photo passes the one picture intake (services/images.py): its type is read from its bytes, location and camera data are removed, and nothing shows before the scan is clean. A photo
shows only once a person at the business described it for who cannot see it. The first one is the cover. Anybody can report one. `media` gives a photo its public address once pictures have a
host (ledger later item picture_storage); until then a page keeps its drawing.

of: "service:<id>", "place:<id>", "room:<place>|<room>", "class:<id>", "line:<id>" or "event:<id>", always checked against the business's own things."""
import base64
import binascii

from core import branding as BR
from core.bookings import no
from services.images import PictureRefused

KIND, REASONS = "booking_photo", ("harmful", "adult", "copies_a_brand", "not_theirs", "other")
MOST = BR.KINDS[KIND]["count"]


class BookingPhotos:
    def __init__(s, platform, media=None):
        s.p, s.media = platform, media or (lambda picture_id: None)
        s.ops = {"photos": s._list, "photo_add": s._add, "photo_say": s._say, "photo_drop": s._drop, "photo_first": s._first}

    def _mine(s, m, of=None): return {k: r for k, r in s.p.images.pics.items() if r["owner"] == m and r["kind"] == KIND and not r.get("removed") and (of is None or r["for_id"] == of)}
    def _there(s, m, of):
        """Whether the business has this thing."""
        what, _, i = str(of).partition(":"); P = s.p
        if what == "service": return P.bookings.engine(m).service(i) is not None
        if what == "place": return P.bookings.houses.of(m, i) is not None
        if what == "room": place, _, room = i.partition("|"); return any(x["id"] == room for x in (P.bookings.houses.of(m, place) or {"rooms": []})["rooms"])
        if what == "class": return i in P.rentals.engine(m).s["rates"]
        if what == "line": return i in P.lines.engine(m).s["routes"]
        if what == "event": return i in P.shows.engine(m).s["events"]
        return False
    def call(s, by, m, op, a, may):
        """may: whether this person may set up the business's page."""
        f = s.ops.get(op)
        if f is None: return None
        if not may: return no("not_allowed")
        try: return f(by, m, a)
        except (KeyError, TypeError, ValueError, AttributeError): return no("none")

    def _card(s, k, r): return {"id": k, "of": r["for_id"], "at": r["position"], "alt": r.get("description") or "", "state": r["state"], "src": s.media(k)}
    def _list(s, by, m, a): return {"ok": True, "photos": sorted((s._card(k, r) for k, r in s._mine(m).items()), key=lambda x: (x["of"], x["at"]))}
    def _add(s, by, m, a):
        """data: the picture's bytes in base64. Every rule it breaks is said at once, and a refused one keeps nothing."""
        if not s._there(m, a["of"]): return no("none")
        try: data = base64.b64decode(str(a["data"]), validate=True)
        except binascii.Error: return no("picture", problems=[{"reason": "damaged"}])
        try: x = s.p.images.add(m, KIND, data, for_id=a["of"], ask_for_check=a.get("ask") is True)
        except PictureRefused as e: return no("picture", problems=e.problems)
        if str(a.get("alt") or "").strip(): s.p.images.describe(m, x["picture_id"], a["alt"])
        return {"ok": True, "id": x["picture_id"], "state": x["state"]}
    def _own(s, m, a):
        r = s._mine(m).get(a["id"])
        if r is None: raise KeyError("no such photo")
        return r
    def _say(s, by, m, a): s._own(m, a); s.p.images.describe(m, a["id"], a["alt"]); return {"ok": True}
    def _drop(s, by, m, a): s._own(m, a); s.p.images.remove(m, a["id"]); return {"ok": True}
    def _first(s, by, m, a):
        """This one is the cover now; the others keep their order behind it."""
        of = s._own(m, a)["for_id"]
        for i, (k, r) in enumerate(sorted(s._mine(m, of).items(), key=lambda x: (x[0] != a["id"], x[1]["position"]))): r["position"] = i
        return {"ok": True}

    def shown(s, m):
        """What customers see of this business: {of: [{"id", "alt", "src"}]}, the cover first. A page draws those that have an address."""
        out = {}
        for k, r in sorted(s._mine(m).items(), key=lambda x: x[1]["position"]):
            if r["state"] == "confirmed" and r.get("description"): out.setdefault(r["for_id"], []).append({"id": k, "alt": r["description"], "src": s.media(k)})
        return out
    def report(s, person, picture, reason):
        r = s.p.images.pics.get(str(picture))
        if not person or r is None or r["kind"] != KIND or reason not in REASONS: return no("none")
        s.p.images.report(str(picture), reason, by=person); return {"ok": True}
