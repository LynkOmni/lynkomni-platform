"""The full page of flights in the cloud (LynkBooking section 8; blueprint 64.12): everything a traveller does with a trip that services/travel.py keeps, on core/flights.py. platform.flight_trips.

- The page names things and never what they cost: an offer, a seat, a meal, a cover, a code. The cloud asks the supplier, the airline or the insurer again and works out the whole price itself. The
  person says yes to the amount they saw; another amount changes nothing and is said.
- Only the cloud writes what a partner answers: the payment, the tickets, another date, a seat, help, a name put right, a separate booking, check-in, a group's price, money that went back. An answer
  that comes twice changes nothing.
- Names, passports and the places a ticket goes to lie in the vault, and only their owner reads them. A date of birth is used to work out an age and is not kept. No passport is looked up or compared:
  it is checked at the airport.
- Until a supplier is signed in a country nothing is sold there; practice suppliers are handed in through the doors below.

Every answer to a page is {"ok": True, ...} or {"ok": False, "why": a short reason}."""
import hashlib
import secrets

from core import flights as F
from core import travel as K
from core.bookings import no
from services.improvements import Table

T, HOUR = K.TRAVEL, 3600
ALERTS_MOST, SAVED_MOST, GROUPS_MOST, ASK_MOST = 20, 20, 10, 60


def _text(x, n): return " ".join(str(x or "").split())[:n]


class FlightTrips:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.T, s.t = platform, platform.travel, 0
        s.groups, s.alerts, s.credits, s.saved, s.keys = (Table(db, x) for x in ("fl_groups", "fl_alerts", "fl_credits", "fl_saved", "fl_keys"))
        # Doors to signed partners; none is signed, so practice partners are handed in.
        s.seek = lambda ask: []                             # {"from", "to", "out", "back", "cabin", "special"} or {"parts": [...], "cabin", "special"}: the suppliers' offers now
        s.seats = lambda offer, slice, leg: None            # the airline's seats on one flight now
        s.find = lambda no, day: None                       # one flight by its number on a day
        s.status = lambda leg: None                         # how one flight is doing
        s.points = lambda airline, number: None             # {"left", "until"}: what a member's points are worth
        s.code = lambda text, offer, total: None            # {"off", "ref"} of the airline, or {"card", "left", "until"} of who issued a gift card
        s.loans = lambda total, currency: []                # [{"id", "lender", "n", "each", "total"}] of licensed lenders
        s.past = lambda offer: []                           # what this trip cost on the days before
        s.fraud = lambda trip: None                         # the fraud partner's word when it answers at once
        s.ask = lambda what, trip, **x: None                # asks an airline, a lender or a payment partner; the answer comes back through the methods below
        s.ops = {k: getattr(s, f"_{k}") for k in ("offers", "seat_map", "how", "flight", "worth", "worth_code", "lenders", "before", "again", "others", "start", "yes", "share", "pay", "lend", "more", "move", "later_pay", "later_drop", "keep_credit",
            "keep", "cost", "cancel", "other", "help", "split", "name", "passport", "check_in", "group", "group_yes", "group_names", "follow", "unfollow", "mine", "save", "unsave")}

    def call(s, person, op, a, t):
        """person: from the signed-in session, never from the page."""
        f = s.ops.get(op)
        if f is None or not person or not isinstance(a, dict): return no("none")
        s.t = int(t)
        with s.T.lock:
            try: return f(person, a)
            except (KeyError, TypeError, ValueError, AttributeError, IndexError): return no("none")

    # ---- small parts
    def _own(s, who, a): return s.T._get(a["order"], who)
    def _put(s, r): return s.T._save(r)
    def _vault(s, who, kind, x): return "vault:" + s.p.vault.put(f"flights|{who}", kind, x)
    def _read(s, ref): return s.p.vault.get(ref[6:]) if ref else None
    def _tag(s, ref): return hashlib.sha256(ref.encode()).hexdigest()[:10]
    def _who(s, r, tag): return next(x for x in r["people"] if s._tag(x) == tag)
    def _log(s, r, what): r["log"].append({"t": s.t, "what": what})

    def card(s, r):
        """The trip as its owner's page shows it, in the shape of ts/src/flightlive.ts TvOrder, and what stands beside it."""
        o = r["owed"]; nxt = s.T._price(r, r["offer"]) if r["next"] else None
        order = {"id": r["id"], "offer": r["offer"], "people": [s._tag(x) for x in r["people"]], "ages": r["ages"], "bags": r["bags"], "price": r["price"] if not nxt else {**r["price"], "total": r["pay"]["amount"]}, "payer": "me", "state": r["state"], "made": r["made"],
            "until": r["until"], "route": r["route"], "next": nxt, "parts": r.get("parts") or [], "paid": [{k: x[k] for k in ("amount", "ref", "how", "t")} for x in r["paid"]], "paid_at": r["paid_at"], "tickets": [{"who": s._tag(x["who"]), "number": x["number"]} for x in r["tickets"]],
            "reference": r["reference"], "changes": [{"t": c["t"], "slice": c["slice"], "leg": c["leg"], "dep": c["new"]["dep"] if c["new"] else None, "arr": c["new"]["arr"] if c["new"] else None} for c in r["changes"] if not F.replaced(c)], "right": r["right"], "accepted": len(F.kept(r)),
            "flown": r["flown"], "back": [{"amount": x["amount"], "ref": x["ref"], "how": x.get("how") or "card", "t": x["t"]} for x in r["back"]], "owed": {"card": o["amount"] - o["credit"], "credit": o["credit"], "by": o["by"], "who": o["who"]} if o else None, "why": o["why"] if o else "",
            "log": [], "adds": r["adds"], "covers": r["covers"], "later": r.get("later"), **({"lender": r["lender"]} if r.get("lender") else {})}
        asked = r.get("asked") or next(({"other": c["option"]} for c in r["changes"] if c["answer"] == "sent"), None)
        return {"order": order, "names": [s._read(x) or "" for x in r["people"]], "papers": [{**x, "no": x["no"][-3:]} if (x := s._paper(r, i)) else None for i in range(len(r["people"]))], "helps": [{**h, "who": s._tag(h["who"])} for h in r.get("helps") or []],
            "boarded": r.get("boarded") or [], "asked": asked["other"] if asked else None, "swap": r.get("swap"), "mail": s._read(r.get("mail")), "check": r["fraud"] if r["fraud"] in ("prove", "declined") else None, "told": r.get("told")}
    def _paper(s, r, i):
        ref = (r.get("papers") or {}).get(r["people"][i]); x = s._read(ref)
        return dict(zip(("no", "from", "until"), x.split("|"))) if x else None
    def _is(s, r): return {"ok": True, **s.card(r)}

    # ---- looking: what a supplier or an airline says now; nothing of it is kept
    def _offers(s, who, a):
        l = a["asks"]
        if not 0 < len(l) <= ASK_MOST: return no("too_many")
        return {"ok": True, "offers": [s.seek(x) for x in l]}
    def _offer(s, i):
        o = s.T.offer(i)
        return o if o and o["ends"] > s.t else None
    def _seat_map(s, who, a): return {"ok": True, "map": s.seats(s._own(who, a)["offer"] if a.get("order") else s._offer(a["offer"]), a["slice"], a["leg"])}
    def _how(s, who, a): return {"ok": True, "status": s.status(a["leg"])}
    def _flight(s, who, a): return {"ok": True, "leg": s.find(_text(a["no"], 20), _text(a["day"], 10))}
    def _worth(s, who, a): return {"ok": True, "points": s.points(_text(a["airline"], 3), _text(a["number"], 30))}
    def _worth_code(s, who, a): x = s.code(_text(a["code"], 20), s._offer(a["offer"]), a["total"]); return {"ok": True, "code": x} if x else no("code")
    def _lenders(s, who, a): return {"ok": True, "loans": s.loans(a["total"], a["currency"])}
    def _before(s, who, a): o = s._offer(a["offer"]); return {"ok": True, "past": s.past(o) if o else []}
    def _again(s, who, a): r = s._own(who, a); return {"ok": True, "offer": s.T.offer(r["offer"]["id"]) if r["state"] == "ticketed" else None}
    def _others(s, who, a):
        """The airline's other flights in place of one that is gone or moved: only while they have seats for everybody who travels together."""
        r = s._own(who, a); n, l = s.T.others(r) if not r.get("asked") else (None, [])
        return {"ok": True, "others": [{"id": k, "extra": 0, "seats": s.T._left(s.T.hits.get(r["changes"][n]["key"]), k), "legs": x} for k, _, x in l] if n is not None and r["changes"][n]["slice"] == a["slice"] else []}

    # ---- buying
    def _start(s, who, a):
        """people: [{"given", "family", "born", "pass"?: {"no", "from", "until"}, "ff"?, "brings"?, "meets"?}]. total: what the page showed. use: the kinds of value (credit with the airline, gift cards, points) that pay before a card does. The same key twice is the same booking."""
        key = f"{who}|{a['key']}"
        if was := s.keys.get(key): return s._is(s.T._get(was["id"], who))
        o = s._offer(a["offer"]); l = a["people"]
        if o is None: return no("gone")
        names = [_text(f"{p['given']} {p['family']}", 120) for p in l]
        if not all(_text(p["given"], 60) and _text(p["family"], 60) for p in l): return no("name")
        ask = [{"ref": f"p{i}", "born": p["born"], "brings": p.get("brings"), "meets": p.get("meets")} for i, p in enumerate(l)]
        if any(p["born"] > K.day_at(s.t, "UTC") for p in l): return no("born")
        why = F.can(o, ask, a.get("bags", 0), s.t, s.T.partner_pay)
        if why: return no(why)
        for p in l:
            if p.get("pass") and (why := F.pass_why(p["pass"], o)): return no(f"p:{why}")
        kinds = K.ages(o, [p["born"] for p in l]); adds = F.adds(o, kinds, a.get("picks") or [], s.seats)
        if isinstance(adds, str): return no(adds)
        cover, use, with_ = F.covers(o, len(l), a.get("covers") or []), [], a.get("use") or []
        for text in a.get("codes") or []:
            x = s.code(_text(text, 20), o, K.price(o, kinds, a.get("bags", 0), s.T.fee(o), adds, cover)["total"])
            if not x: return no("code")
            if "off" in x: o = {**o, "off": {"ref": x["ref"], "amount": x["off"]}}
            else: use.append(s._value(who, x["card"], "gift", "", x, o["currency"]))
        for p in l:
            if "points" in with_ and p.get("ff") and (x := s.points(F.airline(o), _text(p["ff"], 30))): use.append(s._value(who, f"pt{p['ff']}", "points", F.airline(o), x, o["currency"]))
        if K.price(o, kinds, a.get("bags", 0), s.T.fee(o), adds, cover)["total"] != a["total"]: return no("price_changed")
        route = "supplier" if o["card"] else "partner"
        refs = [s._vault(who, "traveller_name", n) for n in names]
        r = s.T.record(who, o, route, refs, kinds, a.get("bags", 0), None, None, None, s.t, adds, cover)
        r["papers"] = {refs[i]: s._vault(who, "passport", "|".join((F.pass_no(p["pass"]["no"]), p["pass"]["from"], p["pass"]["until"]))) for i, p in enumerate(l) if p.get("pass")}
        if a.get("mail"): r["mail"] = s._vault(who, "email", _text(a["mail"], 200))
        if a.get("contact"): r["contact"] = s._vault(who, "contact", _text(a["contact"], 300))
        if a.get("swap"): s.T._get(a["swap"], who); r["swap"] = a["swap"]
        s._put(r); s.keys.put(key, {"id": r["id"], "t": s.t})
        use += [i for i, c in s._credits(who, o) if c["kind"] in with_]
        if use: s._use(r, [i for i in dict.fromkeys(use) if i])
        return s._is(r)

    # ---- value that pays before a card does
    def _value(s, who, i, kind, airline, x, currency):
        if not K.whole(x["left"]) or not x["left"] or x["until"] <= s.t: return None
        k = f"{who}|{i}"
        if s.credits.get(k) is None: s.credits.put(k, {"kind": kind, "airline": airline or "", "left": x["left"], "currency": currency, "until": x["until"]})
        return k
    def _credits(s, who, offer=None):
        a = F.airline(offer) if offer else None
        return sorted(((k, c) for k, c in s.credits.items() if k.startswith(f"{who}|") and c["left"] > 0 and c["until"] > s.t and (offer is None or (c["airline"] in ("", a) and c["currency"] == offer["currency"]))), key=lambda x: x[1]["until"])
    def _use(s, r, keys):
        may = dict(s._credits(r["person"], r["offer"]))
        for k in sorted((k for k in keys if k in may), key=lambda k: may[k]["until"]):
            n = min(may[k]["left"], r["price"]["total"] - s.T._in(r))
            if n > 0: s.credits.put(k, {**may[k], "left": may[k]["left"] - n}); s._in(r, n, f"{k.partition('|')[2]}:{r['id']}", "credit", k)
        s._full(r); s._put(r)
    def _in(s, r, n, ref, how, key=None): r["paid"].append({"amount": n, "charged": n, "currency": r["price"]["currency"], "ref": ref, "how": how, "from": "card", "t": s.t, **({"credit": key} if key else {})})
    def _full(s, r):
        """Everything is in: the airline is asked for the tickets."""
        if r["state"] not in ("held", "ready", "paying") or s.T._in(r) != r["price"]["total"]: return False
        if r["state"] != "paying": s.T._to(r, "paying", "asked", s.t)
        r["paid_at"] = s.t; s.T._to(r, "ticketing", "paid", s.t); s._put(r); s.ask("ticket", r["id"]); return True

    # ---- the price of this moment, and paying
    def _checked(s, r):
        """The fraud partner first: nothing is asked of a payment partner before it approved."""
        if r["fraud"] in ("none", "again") and (x := s.fraud(r)): s.T.fraud_answer(r["id"], x, f"{r['id']}:{r['tries']}", s.t); r = s.T._get(r["id"])
        return r, None if r["fraud"] == "approved" else "prove" if r["fraud"] == "prove" else "declined" if r["fraud"] == "declined" else "check"
    def _yes(s, who, a): r = s._own(who, a); s.T.accept(who, r["id"], a["total"], s.t); return s._is(s.T._get(r["id"]))
    def _pay(s, who, a):
        """Pay now: the whole of it, or the person's own part of a shared cost, or a change of a ticket that waits for its money."""
        r = s._own(who, a)
        if r["state"] in ("ticketing", "ticketed"): return s._is(r)
        r, why = s._checked(r)
        if why: return {**no(why), **s.card(r)}
        if r.get("parts"):
            p = r["parts"][0]
            return {**s._is(r), "pay": p["amount"], "key": f"{r['id']}:me"} if not p["ref"] and r["state"] in ("held", "ready") else no("not_now")
        x = s.T.ask_payment(who, r["id"], "card", s.t)
        r = s.T._get(r["id"])
        return {**no(x["why"]), **s.card(r)} if x.get("ok") is False else {**s._is(r), "pay": x["amount"], "key": x["key"]}
    def _share(s, who, a):
        """Several people pay, in whole parts that add up exactly. Until all are in there is no order at the airline."""
        r, n = s._own(who, a), a["n"]
        if r["state"] not in ("held", "ready") or r["paid"] or r.get("parts"): return no("not_now")
        if not K.whole(n) or not 2 <= n <= T["party_max"]: return no("people")
        r["parts"] = [{"who": "me" if i == 0 else f"f{i}", "amount": x, "ref": ""} for i, x in enumerate(K.shares(r["price"]["total"], n))]; s._put(r); r, why = s._checked(r)
        for x in r["parts"][1:]: s.ask("part", r["id"], who=x["who"], amount=x["amount"])
        return s._is(r)
    def _lend(s, who, a):
        """A licensed lender is asked to pay the whole price now. LynkOmni lends nothing; a no leaves the trip as it was."""
        r = s._own(who, a); l = next((x for x in s.loans(r["price"]["total"], r["price"]["currency"]) if x["id"] == a["plan"]), None)
        if l is None or r["paid"] or r.get("parts") or l["total"] != a["yes"]: return no("not_now")
        x = s._pay(who, a)
        if not x["ok"]: return x
        r = s.T._get(r["id"]); r["lender"] = l["lender"]; s._put(r); s.ask("lend", r["id"], plan=l["id"], amount=r["price"]["total"]); return s._is(r)

    # ---- something more, or another date
    def _more(s, who, a):
        r = s._own(who, a); return s._waits(r, F.more(r, a["picks"], s.seats))
    def _move(s, who, a):
        r, o = s._own(who, a), s._offer(a["offer"]); return s._waits(r, F.move(r, o, a.get("route") is True)) if o else no("gone")
    def _waits(s, r, x):
        if isinstance(x, str): return no(x)
        r["later"] = x; s._put(r); return s._is(r)
    def _later_pay(s, who, a):
        """The person's yes to exactly this amount. Nothing to pay goes straight to the airline."""
        r = s._own(who, a); l = r.get("later")
        if not l or l["state"] not in ("asks", "paying"): return no("not_now")
        if l["ask"] != a["ask"]: return no("changed")
        r["later"] = {**l, "state": "paying" if l["ask"] else "sent"}; s._put(r)
        if not l["ask"]: s.ask("later", r["id"])
        return {**s._is(r), **({"pay": l["ask"], "key": f"{r['id']}:later"} if l["ask"] else {})}
    def _later_drop(s, who, a):
        r = s._own(who, a)
        if not r.get("later") or r["later"]["state"] not in ("asks", "paying"): return no("not_now")
        r["later"] = None; s._put(r); return s._is(r)

    # ---- cancelling, credit and a change by the airline
    def _cost(s, who, a): r = s._own(who, a); return {"ok": True, "cost": s.T.cancelling(who, r["id"], s.t), "credit": F.credit(r, s.t)}
    def _cancel(s, who, a):
        r = s._own(who, a)
        if r["state"] != "ticketed": return no("not_now")
        if K.cancelling(r, s.t)["back"] != a["back"]: return {**no("changed"), **s.card(r)}
        s.T.let_go(r); s.T.cancel(who, r["id"], a["back"], s.t); r = s.T._get(r["id"])
        if r["state"] == "refund_due": s.ask("refund", r["id"], amount=r["owed"]["amount"], credit=r["owed"]["credit"]); r = s.T._get(r["id"])
        return s._is(r)
    def _keep_credit(s, who, a):
        r = s._own(who, a); c = F.credit(r, s.t)
        if c is None: return no("not_now")
        if c["amount"] != a["amount"]: return no("changed")
        s.T.let_go(r); s.T._to(r, "cancelled", "credit", s.t); s._put(r); s._value(who, f"cr{r['id']}", "airline", c["airline"], {"left": c["amount"], "until": c["until"]}, r["price"]["currency"]); return s._is(r)
    def _keep(s, who, a):
        r = s._own(who, a)
        if r["state"] != "ticketed" or not r["right"] or s.T._sent(r) is not None or any(r["changes"][n]["new"] is None for n in s.T._opens(r)): return no("not_now")
        s.T.keep(r); return s._is(s.T._get(r["id"]))
    def _other(s, who, a):
        r = s._own(who, a)
        if r["state"] != "ticketed" or r.get("asked"): return no("gone")
        x = s.T.choose(who, r["id"], a["id"], s.t)
        if not x["ok"]: return no("gone")
        s.ask("other", r["id"]); return s._is(s.T._get(r["id"]))

    # ---- help, a separate booking, a name, a passport, check-in: each airline answers
    def _help(s, who, a):
        r, kind = s._own(who, a), a["kind"]; w = s._who(r, a["who"]); had = r.get("helps") or []
        if r["state"] != "ticketed" or kind not in T["help"]["kinds"]: return no("not_now")
        if any((h["who"], h["kind"]) == (w, kind) for h in had): return s._is(r)
        r["helps"] = had + [{"who": w, "kind": kind, "slice": i, "leg": j, "state": "sent", "airline": x["airline"]} for i, j, x in K.flights(r["offer"])]; s._put(r); s.ask("help", r["id"], who=w, kind=kind); return s._is(r)
    def _wait_for(s, r, x):
        if r["state"] != "ticketed" or r.get("asked") or s.T._sent(r) is not None: return no("not_now")
        r["asked"] = x; s._put(r); s.ask(x["other"], r["id"]); return s._is(r)
    def _split(s, who, a):
        r = s._own(who, a); go = [s._who(r, x) for x in a["who"]]; why = F.may_split(r, go); return no(why) if why else s._wait_for(r, {"other": "split", "who": go})
    def _name(s, who, a):
        """A spelling mistake goes to the airline; the name on the ticket changes only when it says yes."""
        r = s._own(who, a); w = s._who(r, a["who"]); now = _text(f"{a['given']} {a['family']}", 120)
        if not F.may_fix(s._read(w) or "", now): return no("name")
        return s._wait_for(r, {"other": "name", "who": w, "to": s._vault(who, "traveller_name", now)})
    def _passport(s, who, a):
        r = s._own(who, a); w = s._who(r, a["who"]); x = {k: str(a[k]) for k in ("no", "from", "until")}; why = F.pass_why(x, r["offer"])
        if r["state"] != "ticketed" or why: return no(f"p:{why}" if why else "not_now")
        old = (r.get("papers") or {}).get(w)
        if old: s.p.vault.delete(old[6:])
        r["papers"] = {**(r.get("papers") or {}), w: s._vault(who, "passport", "|".join((F.pass_no(x["no"]), x["from"], x["until"])))}; s._put(r); return s._is(r)
    def _check_in(s, who, a):
        r = s._own(who, a); c = F.check_in(r, s.t)
        if c is None or c["state"] != "open" or c["slice"] in (r.get("boarded") or []): return no("not_now")
        if F.abroad(r["offer"]) and any(x not in (r.get("papers") or {}) for x in r["people"]): return no("p:no")
        return s._wait_for(r, {"other": "checkin", "slice": c["slice"]})

    # ---- ten people or more
    def _gs(s, who): return [{"id": k.partition("|")[2], **g} for k, g in s.groups.items() if k.startswith(f"{who}|")]
    def _group(s, who, a):
        n = a["n"]
        if not K.whole(n) or not T["groups"]["from"] <= n <= T["groups"]["most"] or not a["from"] or not a["to"] or a["from"] == a["to"]: return no("people")
        if len(s._gs(who)) >= GROUPS_MOST: return no("too_many")
        i = "g" + secrets.token_hex(5); s.groups.put(f"{who}|{i}", {**{k: _text(a.get(k), 10) for k in ("from", "to", "out", "back")}, "n": n, "state": "asked", "offer": None, "order": "", "each": 0, "total": 0, "currency": "", "until": 0, "names_by": 0}); s.ask("group", f"{who}|{i}")
        return s._mine(who, a)
    def _group_yes(s, who, a):
        k = f"{who}|{a['id']}"; g = s.groups.get(k)
        if not g or g["state"] != "offered" or g["total"] != a["total"]: return no("not_now")
        if s.t >= g["until"]: s.groups.put(k, {**g, "state": "ended"}); return no("over")
        s.groups.put(k, {**g, "state": "kept"}); return s._mine(who, a)
    def _group_names(s, who, a):
        """Every name in time: one trip at the agreed price, paid like any other."""
        k = f"{who}|{a['id']}"; g = s.groups.get(k); l = F.full_names(a["names"])
        if not g or g["state"] != "kept": return no("not_now")
        if len(l) != g["n"] or len(a["names"]) != g["n"]: return no("names")
        if s.t >= g["names_by"]: s.groups.put(k, {**g, "state": "ended"}); return no("over")
        o = {**g["offer"], "hold": {"until": g["names_by"], "price_kept": True}, "ends": g["names_by"]}; refs = [s._vault(who, "traveller_name", x) for x in l]
        r = s.T.record(who, o, "supplier" if o["card"] else "partner", refs, [["adult"] * len(o["slices"]) for _ in l], 0, None, None, None, s.t); r["fee"] = 0; r["price"] = s.T._price(r, o); r["pay"] = s.T._quoted(r, None); s._put(r)
        s.groups.put(k, {**g, "state": "named", "order": r["id"]}); return s._is(r)

    # ---- prices followed, and travellers kept for the next time
    def _follow(s, who, a):
        l = [k for k, _ in s.alerts.items() if k.startswith(f"{who}|")]
        if len(l) >= ALERTS_MOST: return no("too_many")
        if not K.whole(a["under"]) or not a["under"]: return no("none")
        s.alerts.put(f"{who}|fa{secrets.token_hex(5)}", {**{k: _text(a.get(k), 10) for k in ("from", "to", "out", "back", "currency")}, "under": a["under"], "told": None, "seen": s.t}); return s._mine(who, a)
    def _unfollow(s, who, a): s.alerts.pop(f"{who}|{a['id']}"); return s._mine(who, a)
    def _save(s, who, a):
        """Only when the person asks: name and what the travel document says, never the passport itself."""
        l = {k: r for k, r in s.saved.items() if k.startswith(f"{who}|")}; n = "|".join(_text(a.get(k), 60).replace("|", " ") for k in ("given", "family", "born", "sex", "nat", "ff"))
        for k, r in l.items():
            if (s._read(r["ref"]) or "").split("|")[:2] == n.split("|")[:2]: s.p.vault.delete(r["ref"][6:]); s.saved.pop(k); break
        else:
            if len(l) >= SAVED_MOST: return no("too_many")
        s.saved.put(f"{who}|{secrets.token_hex(5)}", {"ref": s._vault(who, "saved_traveller", n)}); return s._mine(who, a)
    def _unsave(s, who, a):
        k = f"{who}|{a['id']}"; r = s.saved.get(k)
        if r: s.p.vault.delete(r["ref"][6:]); s.saved.pop(k)
        return s._mine(who, a)
    def _mine(s, who, a):
        out = lambda k: k.partition("|")[2]
        return {"ok": True, "trips": [s.card(r) for r in sorted(s.T.trips(who), key=lambda r: r["made"]) if not r["merchant"]], "groups": s._gs(who), "alerts": [{"id": out(k), "what": "", **{y: v for y, v in x.items() if y != "seen"}} for k, x in s.alerts.items() if k.startswith(f"{who}|")],
            "credits": [{"id": out(k), **c} for k, c in s._credits(who)], "saved": [{"id": out(k), **dict(zip(("given", "family", "born", "sex", "nat", "ff"), (s._read(r["ref"]) or "").split("|")))} for k, r in s.saved.items() if k.startswith(f"{who}|")]}
    def forget(s, who):
        """The account is closed: what was only kept for the next time goes. A trip that is still ahead stays with the airline."""
        for t in (s.alerts, s.credits):
            for k, _ in list(t.items()):
                if k.startswith(f"{who}|"): t.pop(k)
        for k, r in list(s.saved.items()):
            if k.startswith(f"{who}|"): s.p.vault.delete(r["ref"][6:]); s.saved.pop(k)

    # ---- what partners answer; only the cloud calls these
    def paid(s, trip, amount, ref, who="me", now=None):
        """The payment partner's yes: the whole, one part of a shared cost, or a change. The same reference twice changes nothing."""
        s.t = int(now or s.t); r = s.T._get(trip); l = r.get("later")
        if not ref or ref in [x["ref"] for x in r["paid"]] or (l and l["ref"] == ref): return bool(ref)
        if l and l["state"] == "paying":
            if amount != l["ask"]: return False
            still = r["state"] == "ticketed"                                                    # else the trip was cancelled meanwhile, and this payment goes back
            r["later"] = {**l, "state": "sent" if still else "owed", "ref": ref}; s._put(r); s.ask(*(("later", trip) if still else ("later_back", trip))); return True
        if r.get("parts"):
            p = next((x for x in r["parts"] if x["who"] == who and not x["ref"]), None)
            if p is None or p["amount"] != amount: return False
            p["ref"] = ref; s._in(r, amount, ref, "card")
            if r["state"] in ("ended", "refund_due", "refunded"): s.T._owe(r, "late", s.t); s._put(r); s.ask("refund", trip, amount=r["owed"]["amount"], credit=0); return True
            s._full(r); s._put(r); return True
        if not r["ask"] or amount != r["ask"]["amount"]: return False
        state = s.T.payment_answer(trip, r["ask"]["key"], True, ref, s.t)
        if state == "ticketing": s.ask("ticket", trip)
        elif state == "refund_due": s.ask("refund", trip, amount=amount, credit=0)
        return True
    def not_paid(s, trip, ref, now=None):
        s.t = int(now or s.t); r = s.T._get(trip)
        if r.get("later") and r["later"]["state"] == "paying": r["later"] = {**r["later"], "state": "asks"}; s._put(r); return True
        return bool(r["ask"]) and s.T.payment_answer(trip, r["ask"]["key"], False, ref, s.t) in ("held", "ready")
    def lent(s, trip, ok, ref, now=None):
        s.t = int(now or s.t); r = s.T._get(trip)
        if not r.get("lender") or r["state"] != "paying": return False
        if ok: return s.paid(trip, r["ask"]["amount"], ref)
        r["told"], r["lender"] = f"lender:{r['lender']}", None; s._put(r); return s.not_paid(trip, ref)
    def ticketed(s, trip, reference, numbers, now=None):
        """numbers: one for each traveller in their order, or None when the airline gave none."""
        s.t = int(now or s.t); r = s.T._get(trip); x = s.T.airline_answer(trip, reference, dict(zip(r["people"], numbers)) if numbers else None, s.t)
        if x == "ticketed" and r["state"] == "ticketing" and r.get("mail"): s.p.notifier.notify("document", r["mail"][6:], f"flight:{trip}", s.t, record=trip, contacts=("email",))      # booked for somebody else: the ticket goes to them
        if x == "refund_due": r = s.T._get(trip); s.ask("refund", trip, amount=r["owed"]["amount"], credit=r["owed"]["credit"])
        return x
    def later_answer(s, trip, ok, now=None):
        """A no leaves the ticket as it was, and that payment is owed back in full."""
        s.t = int(now or s.t); r = s.T._get(trip); l = r.get("later")
        if not l or l["state"] != "sent": return False
        if not ok:
            r["later"] = {**l, "state": "owed" if l["ask"] else "back"}; s._log(r, "change_refused"); s._put(r); s.T._tell(r, f"later_no:{s.t}", s.t)
            if l["ask"]: s.ask("later_back", trip)
            return True
        if l["ask"]: s._in(r, l["ask"], l["ref"], "card")
        if l["kind"] == "date": s.T.let_go(r)
        r = F.changed(r); r["pay"] = s.T._quoted(r, None); s._log(r, "new_date" if l["kind"] == "date" else "added"); s._put(r); s.T._tell(r, f"later:{s.t}", s.t); return True
    def later_back(s, trip, amount, now=None):
        s.t = int(now or s.t); r = s.T._get(trip); l = r.get("later")
        if not l or l["state"] != "owed" or amount != l["ask"]: return False
        r["later"] = {**l, "state": "back"}; s._put(r); return True
    def refunded(s, trip, amount, ref, how="card", now=None):
        s.t = int(now or s.t); r = s.T._get(trip)
        if ref in [x["ref"] for x in r["back"]]: return r["state"]
        out = s.T.refunded(trip, amount, ref, s.t, how); n = amount if how == "credit" else 0
        for x in reversed(r["paid"]):
            if x["how"] != "credit" or not n: continue
            m = min(n, x["amount"]); n -= m; c = s.credits.get(x["credit"])
            if c: s.credits.put(x["credit"], {**c, "left": c["left"] + m})
        return out
    def help_answer(s, trip, who, kind, slice, leg, ok, now=None):
        s.t = int(now or s.t); r = s.T._get(trip); r["helps"] = [{**h, "state": "confirmed" if ok else "failed"} if (h["who"], h["kind"], h["slice"], h["leg"]) == (who, kind, slice, leg) else h for h in r.get("helps") or []]; s._put(r)
        if not ok: s.T._tell(r, f"help_no:{kind}:{slice}:{leg}", s.t)
    def answered(s, trip, ok, now=None):
        """The airline's answer to the one thing that was asked of it: a name, a separate booking or checking in; else another flight."""
        s.t = int(now or s.t); r = s.T._get(trip); x = r.get("asked")
        if not x: return s.T.seat_answer(trip, ok, s.t) if s.T._sent(r) is not None else None
        r["asked"] = None
        if x["other"] == "name":
            keep, gone = (x["to"], x["who"]) if ok else (x["who"], x["to"])
            if ok:
                new = lambda y: keep if y == gone else y
                r["people"] = [new(y) for y in r["people"]]; r["tickets"] = [{**y, "who": new(y["who"])} for y in r["tickets"]]; r["papers"] = {new(k): v for k, v in (r.get("papers") or {}).items()}; r["helps"] = [{**h, "who": new(h["who"])} for h in r.get("helps") or []]
            s.p.vault.delete(gone[6:])
        elif x["other"] == "checkin" and ok: r["boarded"] = (r.get("boarded") or []) + [x["slice"]]
        elif x["other"] == "split" and ok and not F.may_split(r, x["who"]) and (two := F.split(r, x["who"])):
            go, stay = two; new = s.T.record(r["person"], r["offer"], r["route"], go["people"], go["ages"], go["bags"], None, None, None, r["made"], go["adds"], []); keep = new["id"]
            new = {**new, **{k: v for k, v in go.items() if k not in ("id", "log", "parts", "swap", "mail")}, "asked": None, "log": [*r["log"], {"t": s.t, "what": f"split_from:{r['id']}"}], "papers": {k: v for k, v in (r.get("papers") or {}).items() if k in go["people"]}}
            for y in (new, stay): y["pay"] = s.T._quoted(y, None)
            s._put(new); r = {**stay, "asked": None, "papers": {k: v for k, v in (r.get("papers") or {}).items() if k in stay["people"]}, "split": keep}; s._log(r, "split")
        s._put(r); s.T._tell(r, f"{x['other']}:{ok}:{s.t}", s.t); return ok
    def group_answer(s, key, a, now=None):
        """a: {"each", "until", "names_by", "offer"} or None. The airline names the price, how long it keeps the seats and when it needs every name."""
        s.t = int(now or s.t); g = s.groups.get(key)
        if not g or g["state"] != "asked": return False
        if a is None: s.groups.put(key, {**g, "state": "ended"}); return True
        if not K.whole(a["each"]) or not a["each"]: return False
        s.groups.put(key, {**g, "each": a["each"], "until": a["until"], "names_by": a["names_by"], "currency": a["offer"]["currency"], "offer": F.group_offer(a["offer"], a["each"]), "total": a["each"] * g["n"], "state": "offered"}); return True

    # ---- the hour
    def tick(s, now):
        """Holds that ran out end, money paid with no ticket is owed back, and a followed price is looked at once an hour and told once."""
        s.t = int(now); x = s.T.tick(now)
        for i in x["refund_due"] + x["ended"]:
            r = s.T._get(i)
            if r["state"] == "refund_due": s.ask("refund", i, amount=r["owed"]["amount"], credit=r["owed"]["credit"])
        for k, a in list(s.alerts.items()):
            if a["told"] is not None or s.t - a["seen"] < HOUR: continue
            if a["out"] < K.day_at(s.t, "UTC"): s.alerts.pop(k); continue                 # the day is over
            l = [K.price(o, [["adult"] * len(o["slices"])], 0, s.T.fee(o))["total"] for o in s.seek({"from": a["from"], "to": a["to"], "out": a["out"], "back": a["back"], "cabin": "economy", "special": ""}) if o["currency"] == a["currency"]]
            hit = l and min(l) <= a["under"]; s.alerts.put(k, {**a, "seen": s.t, "told": min(l) if hit else None})
            if hit: s.p.notifier.notify("booking_price_fell", k.partition("|")[0], f"flights:{k}", s.t, record=k.partition("|")[2], facts={"amount_minor": min(l), "currency": a["currency"]})
        return x
