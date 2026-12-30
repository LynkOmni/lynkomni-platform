"""What a person wants from a place to hire before booking it, in the cloud (LynkBooking section 8; blueprint 64.12.12; catalog/offers.v1.json wishes): a price of its own, asked of several
places at once, and a look at the place first.

- A price is only ever the business's own, and the whole price. With it the time is held for two days, or until it begins; paying it like any other order books it.
- A look is a free booking of half an hour after the business's yes, with a ticket like every other.
- Nothing is held before the business said yes, and no place hears that others were asked.
- Words lie in the vault, are read by the business and the person only, and are gone a month after the day. No event carries any of it."""
import hashlib

from contract.tools.validate_contract import uuid7
from core import bookings as B
from core import chat as CH
from services.booking_orders import OF
from services.booking_talk import code_words
from services.improvements import Table

W = OF["wishes"]


class BookingWishes:
    def __init__(s, live):
        s.b, s.p = live, live.p; s.w = Table(s.p.c.store.db, "bw_wishes")
        s.ops = {"wish": s._wish, "wish_off": s._off, "wish_yes": s._yes, "wish_no": s._no, "wishes": s._list}

    def _of(s, m, i):
        r = s.w.get(f"{m}|{i}")
        if r is None: raise KeyError("no such wish")
        return r
    def _words(s, m, a): w = str(a.get("words") or "").strip()[:W["words_most"]]; return s.b._keep(m, "booking_wish", CH.mask(w, code_words(a.get("lang") or "en"))["text"]) if w else None
    def _state(s, e, m, r):
        """What became of it is read from its booking, never kept twice."""
        if r["state"] != "yes": return "ended" if r["state"] == "asked" and r["start"] <= s.b.t else r["state"]
        b = e.get(s.b._own(e, m, {"booking": r["ref"]})); return "offered" if e._held(b) else "ended" if b["state"] in ("held", "released") else "cancelled" if b["state"] == "cancelled" else "booked"

    def _wish(s, e, m, who, a):
        """key: the page's own word for this try; the same press twice is one wish."""
        key, kind, v, n, t = str(a["key"])[:60], a["kind"], e.service(a["service"]), a["guests"], a["start"]; i = hashlib.sha256(f"{m}|{who}|w|{key}".encode()).hexdigest()[:32]
        if s.w.get(f"{m}|{i}") is not None: return {"ok": True, "wish": i}
        if not key or kind not in ("price", "visit") or v is None or v["way"] != "thing" or v["per"] != "hour": return B.no("no_service")
        ask = {"start": t, "minutes": W["visit_minutes"] if kind == "visit" else a["minutes"], "guests": 1 if kind == "visit" else n}; q = e.quote(v["id"], ask)
        if isinstance(q, str): return B.no(q)
        if not B.whole(n) or n < 1 or (why := e.can(v["id"], ask, who)): return B.no(why if B.whole(n) and n >= 1 else "guests")
        mine = [r for _, r in s.w.items() if r["who"] == who and r["state"] == "asked" and r["start"] > s.b.t]
        if any(r["m"] == m and r["service"] == v["id"] and r["kind"] == kind for r in mine): return B.no("same")
        if len(mine) >= W["open_most"]: return B.no("too_many")
        s.w.put(f"{m}|{i}", {"m": m, "who": who, "service": v["id"], "kind": kind, "start": t, "minutes": ask["minutes"], "guests": n, "t": s.b.t, "state": "asked", "words": s._words(m, a), "word": None, "ref": "", "total": 0, "until": 0})
        for x in dict.fromkeys([m, *(k.split("|", 1)[1] for k, y in s.p.shared.roles.items() if k.startswith(m + "|") and y["role"] in ("owner", "manager"))]): s.p.notifier.notify("booking_guest_needs", x, f"wish:{i}:{x}", s.b.t, business=m, record=i)
        return {"ok": True, "wish": i}
    def _off(s, e, m, who, a):
        r = s._of(m, a["wish"])
        if r["who"] != who: raise KeyError("another person's wish")
        if r["state"] != "asked": return B.no("state")
        s.w.put(f"{m}|{a['wish']}", {**r, "state": "cancelled"}); return {"ok": True}

    def _yes(s, e, m, who, a):
        """A price: held for the person at exactly this whole price. A look: booked, free."""
        i = a["wish"]; r = s._of(m, i); look = r["kind"] == "visit"; total = 0 if look else a.get("total")
        if not e.may(who, "desk"): return B.no("not_allowed")
        if s._state(e, m, r) != "asked": return B.no("state")
        if not B.whole(total) or (not look and not 1 <= total <= B.SAFE): return B.no("not_whole")
        v = e.service(r["service"]); h = e.hold(v["id"], {"start": r["start"], "minutes": r["minutes"], "guests": r["guests"]}, r["who"], "lynkbooking")
        if not h["ok"]: return h
        b = e.get(h["id"]); q = b["quote"]; fixed = v["rule"] == "fixed"; until = min(s.b.t + W["offer_s"], r["start"])
        b.update(yes=True, until=until, quote={**q, "lines": [{"what": "price", "n": 1, "each": total, "amount": total, "tag": ""}] if total else [], "total": total, "deposit": total, "late_fee": total if fixed else B.share(total, v["late_bp"]), "no_show_fee": total if fixed else B.share(total, v["no_show_bp"]), **({"rule": "flexible", "free_until": r["start"]} if look else {})})
        b["told"] = {"id": uuid7(), "state": "", "paid": 0, "back": 0, "start": None}
        if look: e.book(b["id"])
        ref = b["told"]["id"]; s.b.orders.o.put(f"{m}|{i}", {"m": m, "who": r["who"], "refs": [ref]}); s.w.put(f"{m}|{i}", {**r, "state": "yes", "word": s._words(m, a), "ref": ref, "total": total, "until": until})
        s.p.notifier.notify("booking_message", r["who"], f"wish:{i}", s.b.t, business=m, record=ref); return {"ok": True}
    def _no(s, e, m, who, a):
        i = a["wish"]; r = s._of(m, i)
        if not e.may(who, "desk"): return B.no("not_allowed")
        if s._state(e, m, r) != "asked": return B.no("state")
        s.w.put(f"{m}|{i}", {**r, "state": "no", "word": s._words(m, a)}); s.p.notifier.notify("booking_message", r["who"], f"wish:{i}", s.b.t, business=m, record=i); return {"ok": True}

    def _list(s, e, m, who, a):
        """The person's own wishes here; for a desk what waits or was just answered, with a name and whether the time is still free."""
        desk = a.get("desk") is True; read = lambda x: (s.p.vault.get(x) or "") if x else ""
        if desk and not e.may(who, "desk"): return B.no("not_allowed")
        out = []
        for k, r in s.w.items():
            if r["m"] != m or (r["who"] != who and not desk): continue
            i, st = k.split("|", 1)[1], s._state(e, m, r)
            if desk and st not in ("asked", "offered"): continue
            out.append({"id": i, **{y: r[y] for y in ("service", "kind", "start", "minutes", "guests", "t", "total", "until")}, "state": st, "words": read(r["words"]), "word": read(r["word"]), "order": i if r["ref"] else "",
                        **({"customer": s.b._shown(r["who"]), "free": st == "asked" and e.can(r["service"], {"start": r["start"], "minutes": r["minutes"], "guests": r["guests"]}, r["who"]) is None} if desk else {})})
        return {"ok": True, "wishes": out}

    def forget(s, person):
        for k, r in s.w.items():
            if r["who"] == person: s._drop(k, r)
    def _drop(s, k, r):
        for w in ("words", "word"):
            if r[w]: s.p.vault.delete(r[w])
        s.w.pop(k)
    def tick(s, m, t):
        for k, r in s.w.items():
            if r["m"] == m and t > r["start"] + W["keep_days"] * B.DAY: s._drop(k, r)
