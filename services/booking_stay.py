"""What a guest of a hotel or a home needs beside one booking, in the cloud (LynkBooking section 8; blueprint 64.12.12; catalog/stays.v1.json): something is wrong in the room, ten rooms or more
at one price, paying later, the price of a guest who slept there before, and who sleeps in which room. Prices, units and what is free stay the engine's own (core/bookings.py).

- Wrong: the house is told at once. When it had its time, or the guest says it is still wrong, or the guest feels unsafe, leaving keeps nothing of the nights not slept.
- A group is real rooms: with the house's one price they are held for the group until the offer ends, a first part books them, and the rest is due two weeks before.
- Paid later: booked without money today; not paid by its day, the booking ends and costs nothing. The guest is told the day before.
- Names and words lie in the vault, are read by the house and the guest only, and are gone a month after the stay. No event carries any of it."""
import hashlib

from contract.tools.validate_contract import uuid7
from core import bookings as B
from core import chat as CH
from services.booking_houses import S
from services.booking_talk import code_words
from services.improvements import Table

W, G, OPEN_MOST, KEPT = S["wrong"], S["groups"], 5, 30 * B.DAY


def name_ok(x): return isinstance(x, str) and 2 <= len(x.strip()) <= 80 and not any(c.isdigit() or c in "@/\n" for c in x)


class BookingStay:
    def __init__(s, live):
        s.b, s.p, db = live, live.p, live.p.c.store.db; s.w, s.g = Table(db, "bs_wrong"), Table(db, "bs_groups")
        s.ops = {"wrong": s._wrong, "wrong_answer": s._answer, "wrong_fixed": s._fixed, "wrongs": s._wrongs, "group_ask": s._ask, "group_offer": s._offer, "group_no": s._no, "group_pay": s._pay, "group_names": s._names, "group_cancel": s._cancel, "groups": s._groups, "room_name": s._room_name}

    def hook(s, m, e):
        """The house's own price for a guest who slept there before. The cloud alone says who that is, and it stands beside no code."""
        e.offers_on.append(lambda v, a, _start: {"bp": bp, "tag": "again"} if v["way"] == "nights" and a.get("again") and not a.get("code") and (bp := (s.b.houses.of(m, v["place"]) or {}).get("regular_bp", 0)) else None)
    def again(s, e, who, place):
        """Whether this person slept in this house before."""
        return bool(who) and any(b["customer"] == who and b["state"] == "checked_in" and b["to"] <= s.b.t and e.service(b["service"])["place"] == place and e.service(b["service"])["way"] == "nights" for b in e.s["bookings"].values())

    def _tell(s, kid, who, key, m, record): s.p.notifier.notify(kid, who, key, s.b.t, business=m, record=record)
    def _house(s, m, key, record):
        """Told to whoever may answer for the house, with nothing of what was written."""
        for who in dict.fromkeys([m, *(k.split("|", 1)[1] for k, x in s.p.shared.roles.items() if k.startswith(m + "|") and x["role"] in ("owner", "manager"))]): s._tell("booking_guest_needs", who, f"{key}:{who}", m, record)
    def _words(s, m, a): return s.b._keep(m, "booking_stay", CH.mask(str(a["words"]).strip()[:500], code_words(a.get("lang") or "en"))["text"]) if str(a["words"]).strip() else None

    # ---- something is wrong in the room
    def _key(s, m, a): return f"{m}|{a.get('order') or a['booking']}"
    def _wrong(s, e, m, who, a):
        l, k = s.b.orders._mine(e, m, who, a), s._key(m, a); had = s.w.get(k)
        if a["kind"] not in W["kinds"] or not any(b["state"] == "checked_in" and b["to"] > s.b.t and e.service(b["service"])["way"] == "nights" for b in l): return B.no("state")
        if had and had["state"] != "fixed": return B.no("same")
        s._drop(s.w, k, had, "word"); s.w.put(k, {"m": m, "who": who, "refs": [b["told"]["id"] for b in l], "kind": a["kind"], "t": s.b.t, "word": None, "state": "sent", "to": max(b["to"] for b in l)}); s._house(m, f"wrong:{k}:{s.b.t}", l[0]["told"]["id"]); return {"ok": True}
    def _drop(s, table, k, r, *words):
        for w in words:
            if r and r.get(w): s.p.vault.delete(r[w])
        if r: table.pop(k)
    def _answer(s, e, m, who, a):
        k = s._key(m, a); r = s.w.get(k)
        if not e.may(who, "desk"): return B.no("not_allowed")
        if r is None or r["state"] != "sent": return B.no("state")
        ref = s._words(m, a)
        if ref is None: return B.no("name")
        s.w.put(k, {**r, "word": ref, "state": "coming"}); s._tell("booking_message", r["who"], f"wrong-word:{k}:{r['t']}", m, r["refs"][0]); return {"ok": True}
    def _fixed(s, e, m, who, a):
        """Only the guest says that it is right again, or still wrong."""
        k = s._key(m, a); r = s.w.get(k)
        if r is None or r["who"] != who or r["state"] in ("fixed", "still"): return B.no("state")
        if a["yes"] is not True and r["state"] == "sent" and s.b.t < r["t"] + W["answer_s"]: return B.no("wait")
        s.w.put(k, {**r, "state": "fixed" if a["yes"] is True else "still"}); return {"ok": True}
    def may_go(s, m, a):
        """The house had its time and it is still wrong: nothing is kept of the nights not slept."""
        r = s.w.get(s._key(m, a)); return bool(r) and r["state"] != "fixed" and (r["state"] == "still" or r["kind"] == "unsafe" or s.b.t >= r["t"] + W["answer_s"])
    def _wrongs(s, e, m, who, a):
        desk = a.get("desk") is True
        if desk and not e.may(who, "desk"): return B.no("not_allowed")
        return {"ok": True, "wrongs": [{"order": (i := k.split("|", 1)[1]), "kind": r["kind"], "t": r["t"], "state": r["state"], "word": s.p.vault.get(r["word"]) if r["word"] else "", "go": s.may_go(m, {"order": i}), **({"rooms": s._rooms(e, m, r["refs"])} if desk else {})} for k, r in s.w.items() if r["m"] == m and (r["to"] > s.b.t and r["state"] != "fixed" if desk else r["who"] == who)]}
    def _rooms(s, e, m, refs): return [e.s["units"][u]["name"] for x in refs for u in e.get(s.b._own(e, m, {"booking": x}))["units"]]

    # ---- ten rooms or more
    def _of(s, m, i, who=None):
        r = s.g.get(f"{m}|{i}")
        if r is None or (who is not None and r["who"] != who): raise KeyError("no such group")
        return r
    def _bs(s, e, m, r): return [e.get(s.b._own(e, m, {"booking": x})) for x in r["refs"]]
    def _state(s, e, m, r):
        """What became of it is read from its rooms, never kept twice."""
        if r["state"] != "offered": return r["state"]
        l = s._bs(e, m, r); on = [b for b in l if b["state"] not in ("released", "cancelled")]
        if not on: return "cancelled" if any(b["state"] == "cancelled" for b in l) else "ended"
        if any(b["state"] == "held" for b in on): return "offered" if any(e._held(b) for b in on) else "ended"
        return "paid" if all(e.paid_in(b) >= b["quote"]["total"] for b in on) else "first"
    def _ask(s, e, m, who, a):
        place, z = a["place"], e.s["places"][a["place"]]["zone"]; date, n, k, people, key = str(a["date"]), a["nights"], a["rooms"], a["people"], str(a["key"])[:60]; i = hashlib.sha256(f"{m}|{who}|g|{key}".encode()).hexdigest()[:32]
        if s.g.get(f"{m}|{i}") is not None: return {"ok": True, "group": i}
        if not key or s.b.houses.of(m, place) is None: return B.no("no_service")
        if not B.whole(k) or not G["from_rooms"] <= k <= G["rooms_most"]: return B.no("rooms")
        if not B.whole(people) or not k <= people <= G["people_most"]: return B.no("people")
        if not B.good_date(date) or date <= B.date_of(s.b.t, z) or not B.whole(n) or not 1 <= n <= S["nights_max"]: return B.no("nights")
        mine = [r for _, r in s.g.items() if r["who"] == who and r["state"] == "asked" and r["date"] > B.date_of(s.b.t, z)]
        if any(r["m"] == m and r["place"] == place and r["date"] == date for r in mine): return B.no("same")
        if len(mine) >= OPEN_MOST or a["kind"] not in G["kinds"]: return B.no("too_many" if len(mine) >= OPEN_MOST else "page")
        s.g.put(f"{m}|{i}", {"m": m, "who": who, "place": place, "date": date, "nights": n, "rooms": k, "people": people, "kind": a["kind"], "meals": a.get("meals") is True, "hall": a.get("hall") is True, "t": s.b.t, "state": "asked", "refs": [], "each": 0, "until": 0, "due": "", "names": None, "told": False}); s._house(m, f"group:{i}", i); return {"ok": True, "group": i}

    @staticmethod
    def _spread(people, sizes):
        """How many sleep in each room: one in every room first, then the roomiest are filled up. None: they do not fit."""
        out = [1] * len(sizes)
        for _ in range(people - len(sizes)):
            j = max(range(len(sizes)), key=lambda j: (sizes[j] - out[j], -j))
            if sizes[j] <= out[j]: return None
            out[j] += 1
        return out
    def _price(s, e, v, ask, each, due):
        """One price for a room and night, named by the house before taxes; the taxes and the meal of that way to sell the room are the engine's own."""
        q = e.quote(v["id"], ask)
        if isinstance(q, str): return q
        z = e.zone(v); net = [{"date": B.day_plus(ask["date"], i), "amount": each} for i in range(ask["nights"])]; lines = [{"what": "night", "n": 1, "each": each, "amount": each, "tag": x["date"]} for x in net]
        for f in e.taxes_on: lines += [{"what": "tax", **x} for x in f(v, ask, q["start"], net)]
        total = sum(x["amount"] for x in lines); first = -((-total * G["first_bp"]) // 10000)
        return {"lines": lines, "total": total, "currency": v["currency"], "deposit": first if due else total, "late_fee": first, "no_show_fee": total, "rule": "standard", "free_until": B.at(due, 0, z) if due else None, "start": q["start"]}
    def _offer(s, e, m, who, a):
        """The house names its price and which rooms. `now`: the whole price it was shown first; only then the rooms are held and the guest is told."""
        r = s._of(m, a["group"])
        if not e.may(who, "desk"): return B.no("not_allowed")
        if r["state"] != "asked": return B.no("state")
        if not B.whole(a["each"]) or a["each"] < 1: return B.no("not_whole")
        pick = [(e.service(x["service"]), x["n"]) for x in a["rooms"]]; rates = {x["service"] for x in s.b.houses.of(m, r["place"])["rates"]}
        if not pick or any(v is None or v["id"] not in rates or not B.whole(n) or n < 1 for v, n in pick) or sum(n for _, n in pick) != r["rooms"]: return B.no("rooms")
        rooms = [v for v, n in pick for _ in range(n)]; z = e.zone(rooms[0]); due = B.day_plus(r["date"], -G["rest_days"]); due = "" if due <= B.date_of(s.b.t, z) else due
        many = s._spread(r["people"], [max(e.s["units"][u]["fits"] for u in v["needs"][0]) for v in rooms])
        if many is None: return B.no("people")
        asks = [{"date": r["date"], "nights": r["nights"], "guests": g} for g in many]; qs = [s._price(e, v, x, a["each"], due) for v, x in zip(rooms, asks)]; bad = next((q for q in qs if isinstance(q, str)), None)
        if bad: return B.no(bad)
        tell = {"total": sum(q["total"] for q in qs), "first": sum(q["deposit"] for q in qs), "due": due}
        if a.get("now") is None: return {"ok": True, **tell}
        if a["now"] != tell["total"]: return B.no("changed", **tell)
        got, until = [], min(s.b.t + G["offer_s"], qs[0]["start"])
        for v, x, q in sorted(zip(rooms, asks, qs), key=lambda y: -y[1]["guests"]):          # the biggest parties choose first
            h = e.hold(v["id"], x, r["who"], "lynkbooking")
            if not h["ok"]:
                for b in got: e.cancel(b["id"], "customer", r["who"])
                return {**h, "free": len(got)}
            b = e.get(h["id"]); b.update(quote=q, until=until, group=a["group"]); got.append(b)
            b["told"] = {"id": uuid7(), "state": "", "paid": 0, "back": 0, "start": None}
        s.g.put(f"{m}|{a['group']}", {**r, "state": "offered", "each": a["each"], "until": until, "due": due, "refs": [b["told"]["id"] for b in got]}); s._tell("booking_message", r["who"], f"group:{a['group']}", m, a["group"]); return {"ok": True, **tell, "done": True}
    def _no(s, e, m, who, a):
        r = s._of(m, a["group"])
        if not e.may(who, "desk"): return B.no("not_allowed")
        if r["state"] != "asked": return B.no("state")
        s.g.put(f"{m}|{a['group']}", {**r, "state": "no"}); s._tell("booking_message", r["who"], f"group:{a['group']}", m, a["group"]); return {"ok": True}
    def _owes(s, e, m, r):
        """What is to pay now for each room: the first part with the yes, afterwards the rest."""
        st = s._state(e, m, r); l = [b for b in s._bs(e, m, r) if b["state"] in ("held", "confirmed", "checked_in")] if st in ("offered", "first") else []
        return {b["told"]["id"]: n for b in l if (n := (b["quote"]["deposit"] if st == "offered" else b["quote"]["total"]) - e.paid_in(b) + e.given_back(b)) > 0}
    def _pay(s, e, m, who, a):
        r = s._of(m, a["group"], who); parts = s._owes(e, m, r)
        if not parts: return B.no("nothing_due")
        return s.b.orders._link(m, "group", a["group"], sum(parts.values()), r["until"] if s._state(e, m, r) == "offered" else max(b["to"] for b in s._bs(e, m, r)), who, {"parts": parts})
    def _cost(s, e, m, r):
        """Free until the rest is due; afterwards the house keeps the first part of each room."""
        l = [b for b in s._bs(e, m, r) if b["state"] in ("held", "confirmed")]
        if any(b["from"] <= s.b.t for b in l): return None
        fee = [0 if b["state"] == "held" else min(e.fee_now(b), b["quote"]["total"]) for b in l]; return {"fee": sum(fee), "back": sum(max(0, e.paid_in(b) - e.given_back(b) - f) for b, f in zip(l, fee))}
    def _cancel(s, e, m, who, a):
        r = s._of(m, a["group"], who); st = s._state(e, m, r)
        if st == "asked": s.g.put(f"{m}|{a['group']}", {**r, "state": "cancelled"}); return {"ok": True, "fee": 0, "back": 0}
        c = s._cost(e, m, r) if st in ("offered", "first", "paid") else None
        if c is None: return B.no("state")
        if a.get("back") != c["back"]: return B.no("changed", **c)
        for b in s._bs(e, m, r):
            if b["state"] in ("held", "confirmed"): e.cancel(b["id"], "customer", who)
        return {"ok": True, **c}
    def _names(s, e, m, who, a):
        """Who sleeps there, one name a line: put into the rooms in the order of the rooms, as many as each room is for."""
        r = s._of(m, a["group"], who); names = [str(x).strip() for x in a["names"]]; l = [b for b in s._bs(e, m, r) if b["state"] in ("confirmed", "checked_in")]; bad = next((i for i, x in enumerate(names) if not name_ok(x)), None)
        if not l: return B.no("state")
        if bad is not None: return B.no("name", line=bad + 1)
        if len(names) > sum(b["guests"] for b in l): return B.no("people")
        for b in l: s._who(m, e, b, ", ".join(names[:b["guests"]])); names = names[b["guests"]:]
        return {"ok": True}
    def _shown(s, e, m, i, r, desk):
        st = s._state(e, m, r); l = [b for b in s._bs(e, m, r) if b["state"] not in ("released",)] if r["refs"] else []; on = [b for b in l if b["state"] != "cancelled"]
        out = {"id": i, **{k: r[k] for k in ("place", "date", "nights", "rooms", "people", "kind", "meals", "hall", "each", "until", "due", "t")}, "state": st, "total": sum(b["quote"]["total"] for b in on) if on else 0, "paid": sum(e.paid_in(b) for b in l), "back": sum(e.given_back(b) for b in l), "owed": sum(b["owed_back"] for b in l), "ask": sum(s._owes(e, m, r).values()), "currency": on[0]["quote"]["currency"] if on else "",
               "cost": s._cost(e, m, r) if st in ("first", "paid") else None, "list": [{"id": b["told"]["id"], "service": b["service"], "guests": b["guests"], "state": b["state"], "who": s.shown_who(b), "room": " ".join(e.s["units"][u]["name"] for u in b["units"]) if desk or b["state"] == "checked_in" else ""} for b in on]}
        return out | {"customer": s.b._shown(r["who"]), "free": s._free(e, m, r) if st == "asked" else []} if desk else out
    def _free(s, e, m, r):
        """How many rooms of each way to sell them are free on those nights."""
        out = []
        for x in s.b.houses.of(m, r["place"])["rates"]:
            v = e.service(x["service"]); ask = {"date": r["date"], "nights": r["nights"], "guests": 1}; w = e._when(v, ask)
            out.append({"service": v["id"], "n": 0 if isinstance(w, str) else sum(e.unit_free(e.s["units"][u], w[0], w[1]) for u in v["needs"][0])})
        return out
    def _groups(s, e, m, who, a):
        desk = a.get("desk") is True
        if desk and not e.may(who, "desk"): return B.no("not_allowed")
        return {"ok": True, "groups": [s._shown(e, m, k.split("|", 1)[1], r, desk) for k, r in s.g.items() if r["m"] == m and (desk or r["who"] == who)]}

    # ---- who sleeps in which room
    def _who(s, m, e, b, name):
        if b.get("who"): s.p.vault.delete(b["who"])
        b["who"] = s.p.vault.put(f"booking|{m}", "guest_name", name[:400]) if name else None; e.touched.add(b["id"])
    def shown_who(s, b): return (s.p.vault.get(b["who"]) or "") if b.get("who") else ""
    def _room_name(s, e, m, who, a):
        b = s.b.orders._mine(e, m, who, {"booking": a["booking"]})[0]; name = str(a["name"]).strip()
        if b["state"] not in ("held", "confirmed", "asked", "checked_in") or b["to"] <= s.b.t: return B.no("state")
        if name and not name_ok(name): return B.no("name")
        s._who(m, e, b, name); return {"ok": True}

    # ---- paying later
    def due(s, e, l):
        """When the money of these stays is due, or None: not offered there, or free cancelling ends too soon."""
        h = {b["service"]: (s.b.houses.of(e.people.m, e.service(b["service"])["place"]) or {}).get("later") for b in l}
        if not all(h.values()) or any(b["quote"]["free_until"] is None or b["quote"]["rule"] != "flexible" for b in l): return None
        t = min(b["quote"]["free_until"] for b in l) - S["later"]["before_s"]; return t if t > s.b.t else None

    def in_time(s, q): return q["free_until"] is not None and q["free_until"] - S["later"]["before_s"] > s.b.t

    def tick(s, m, e, t):
        for b in e.s["bookings"].values():
            if b.get("later") and b["state"] == "confirmed" and e.paid_in(b) < b["quote"]["total"]:
                left = b["quote"]["free_until"] - S["later"]["before_s"] - t
                if left <= 0: e.cancel(b["id"], "customer", b["customer"]); s._tell("booking_pay_by", b["customer"], f"late:{b['told']['id']}", m, b["told"]["id"])
                elif left <= B.DAY: s._tell("booking_pay_by", b["customer"], f"soon:{b['told']['id']}:{b['from']}", m, b["told"]["id"])
            if b.get("who") and t > b["to"] + KEPT: s._who(m, e, b, "")
        for k, r in s.w.items():
            if r["m"] == m and t > r["to"] + KEPT: s._drop(s.w, k, r, "word")
        for k, r in s.g.items():
            if r["m"] != m: continue
            today = B.date_of(t, e.s["places"][r["place"]]["zone"])
            if today > B.day_plus(r["date"], r["nights"] + 30): s.g.pop(k)
            elif r["due"] and not r["told"] and today >= B.day_plus(r["due"], -1) and s._state(e, m, r) == "first": s._tell("booking_pay_by", r["who"], f"group-due:{k}", m, k.split("|", 1)[1]); s.g.put(k, {**r, "told": True})
