"""The full page of buses, trains and ferries in the cloud (LynkBooking section 8; blueprint 64.12.12): what a journey needs beside the seats of one line (services/lines.py), whose engine
alone says what is free and what it costs.

- The way there and the way back are held together or not at all, and nothing is booked before both are paid. Ways of one company are one payment; another company is paid for its own way.
- Another trip, luggage added later and cancelling show the price first (`now`, `back`); another price than the one that was seen changes nothing and is said. A dearer one counts only when the
  partner confirmed the money, and if the seats went meanwhile all of it is owed back.
- Questions before booking, and stars from who travelled: the words are for the company alone.

Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}."""
import hashlib
import json
import os

from core.bookings import DAY, no
from services import booking_words as BW
from services.improvements import Table

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "booking-find.v1.json"), encoding="utf-8") as f: STARS_FROM = json.load(f)["find"]["stars_from"]
BAGS = {"big": 30, "bicycle": 15}                                    # what a thing of luggage is taken to weigh until it is on the scales
APP = "lntrip"
LATER_S = 2 * DAY                                                    # paid later: due this long before free cancelling ends
SHARE_S, REVIEW_S, PEOPLE_MOST, BAGS_MOST, WAITS_MOST = 7200, 60 * DAY, 9, 9, 10


class LineTrips:
    def __init__(s, lines):
        s.l, s.p = lines, lines.p; s.g, s.w = Table(s.p.c.store.db, "ln_trips"), Table(s.p.c.store.db, "ln_wait")
        lines.over |= {"trip_wait": s._wait, "trip_later": s._later, "trip_order": s._order, "trip_pay": s._pay, "trip_price": s._price, "trip_change": s._change, "trip_add": s._add, "trip_drop": s._drop, "trip_cost": s._cost, "trip_cancel": s._cancel, "trips": s._list, "trip_ways": s._ways, "trip_cover": s._cover, "trip_lend": s._lend, "trip_gift_worth": s._gift_worth, "trip_order_gift": s._gift, "trip_gift_return": s._gift_return}
        lines.ops |= {"review": s._review, "review_reply": s._reply, "said_bad": s._said_bad, "ask_first": s._ask_first, "answers_first": s._answers}
        links = s.p.booking_links; before = links.paid_in_full
        links.paid_in_full = lambda m, i: s.paid(m, i[5:]) if i.startswith("trip:") else before(m, i)

    # ---- the cover, a lender and a gift beside a journey (services/booking_money.py): one company's journey, because every company is paid for its own way
    @property
    def m(s):
        """Made with the business side of LynkBooking, which comes after the lines."""
        M = s.p.bookings.money; M.apps[APP] = s._lent; return M
    def _one(s, g): l = {x["m"] for x in g["legs"]}; return l.pop() if len(l) == 1 else None
    def _x(s, g):
        l = [s._part(x) for x in g["legs"]]; return {"app": APP, "m": s._one(g), "id": g["id"], "who": g["who"], "now": s.l.t, "total": sum(e.due(o) for e, o in l), "open": sum(s._open(e, o) for e, o in l), "currency": l[0][1]["currency"],
            "from": min((e.at(t["trip"], t["from"], True) for e, o in l for t in s._live(e, o)), default=0), "until": min(o["until"] for _, o in l), "free": min(o["free_until"] or 0 for _, o in l), "held": g["state"] == "held" and s._one(g) is not None}
    def _ways(s, who, a): g = s._own(who, a); return {"ok": True, **s.m.ways(s._x(g))}
    def _free(s, g, who): m = s._one(g); return m is not None and s.p.booking_links.drop(m, f"trip:{g['id']}", who, s.l.t)
    def _cover(s, who, a): g = s._own(who, a); return s.m.cover(s._x(g), a.get("price")) if s._free(g, who) else no("state")
    def _lend(s, who, a):
        g = s._own(who, a)
        if not s._free(g, who): return no("state")
        x = s._x(g); r = s.m.lend(x, a["plan"], a.get("yes"))
        if r["ok"]:
            for e, o in map(s._part, g["legs"]): o["until"] = max(o["until"], min(s.l.t + SHARE_S, x["from"])); e._t("orders", o["id"])
            s._done(g)
        return r
    def _lent(s, m, i, amount, reference, now):
        s.l.t = int(now); g = s._look(s.g.get(i)); x = s._x(g)
        if not x["held"] or x["open"] != amount: return False
        for e, o in map(s._part, g["legs"]): e.paid(o["id"], s._open(e, o), reference); e.settle(o)
        s._goes(g); s._done(g); return g["state"] == "confirmed"
    def _b(s): b = s.p.bookings; b.t = s.l.t; return b
    def _gift_worth(s, who, a): b = s._b(); m = a["business"]; return b.orders._gift_worth(b.engine(m), m, who, a)
    def _gift(s, who, a):
        """A gift of the company pays what it can; what is over stays on a new code, given once."""
        g = s._own(who, a); x = s._x(g); b, m = s._b(), x["m"]
        if not x["held"] or x["open"] < 1 or s.m.asks(APP, m, g["id"]) or not s._free(g, who): return no("state")
        P, rest = b.engine(m), b.code(); r = P.plus.take(b._typed(a["code"]), x["open"], x["currency"], rest, g["id"])
        if not r["ok"]: return r
        b.more.put(m, P.s["plus"]); n = r["amount"]
        for e, o in map(s._part, g["legs"]):
            if k := min(n, s._open(e, o)): e.paid(o["id"], k, f"gift:{r['id']}"); e.settle(o); n -= k
        s._goes(g); s._done(g); return {"ok": True, "paid": r["amount"], "left": r["rest"], **({"gift": rest} if r["rest"] else {})}
    def _gift_return(s, who, a):
        """What a gift paid for a journey that is not taken comes back as a gift, never as money."""
        g = s._own(who, a); m, out, b = s._one(g), 0, s._b(); sum_ = lambda l: sum(y["amount"] for y in l if y["ref"].startswith("gift:"))
        for e, o in map(s._part, g["legs"]):
            if (n := min(o["owed_back"], sum_(o["paid"]) - sum_(o["back"]))) > 0: e.refunded(o["id"], n, f"gift:back-{o['id']}-{len(o['back'])}"); out += n; cur = o["currency"]
        if not out: return no("nothing_owed")
        P, code = b.engine(m), b.code(); P.plus._new(code, out, cur, s.l.t + 365 * DAY, f"gift:back-{g['id']}"); b.more.put(m, P.s["plus"]); s._done(g); return {"ok": True, "gifts": [{"code": code, "amount": out}]}
    def off(s, i):
        """The company cancelled every way of it: the cover's price goes back too."""
        g = s.g.get(i)
        if g and s._one(g) and not any(s._live(*s._part(x)) for x in g["legs"]): s.m.off(APP, s._one(g), i)
    def _goes(s, g):
        """Everything of a held journey is paid: it is booked, all of it."""
        l = [s._part(y) for y in g["legs"]]
        if g["state"] != "held" or any(o["state"] != "held" for _, o in l): return
        if all(not s._open(e, o) for e, o in l):
            for e, o in l: e.goes(o["id"])
            g["state"] = "confirmed"
        else:
            for e, o in l: o["until"] = max(o["until"], s.l.t + 600); e._t("orders", o["id"])

    # ---- one journey: a way there, and perhaps one back
    def _own(s, who, a):
        g = s.g.get(str(a["trip"]))
        if g is None or g["who"] != who: raise KeyError("no such journey")
        return s._look(g)
    def _part(s, x): return s.l._part(x)
    def _done(s, g, keep=True):
        for m in {x["m"] for x in g["legs"]}: s.l._done(m, s.l.engine(m))
        if keep: s.g.put(g["id"], g)
    def _look(s, g):
        """A way that was not paid in time ends both; what was paid for the other one is owed back in full."""
        if g["state"] != "held": return g
        for x in g["legs"]: s.l.engine(x["m"]).sweep()
        l = [s._part(x) for x in g["legs"]]
        if any(o["state"] == "released" for _, o in l):
            for e, o in l: e.let_go(o["id"])
            g["state"] = "off"
        s._done(g); return g
    def _live(s, e, o): return [t for t in map(e.ticket, o["tickets"]) if e._live(t)]
    @staticmethod
    def _open(e, o): return max(0, e.due(o) - e.paid_in(o) + sum(b["amount"] for b in o["back"]) + o["owed_back"])

    @staticmethod
    def _people(l):
        if not isinstance(l, list) or not 1 <= len(l) <= PEOPLE_MOST: raise ValueError("people")
        return l
    def _legs(s, a):
        l = a["legs"]
        if not isinstance(l, list) or not 1 <= len(l) <= 2: raise ValueError("legs")
        ends = []
        for x in l:
            e = s.l.engine(x["business"]); t = e.trip(str(x["trip"])); r = e.route(t); p = s.p.business.db.execute("select practice from biz where lynkoid=?", (x["business"],)).fetchone()
            if any(isinstance(x[k], bool) or not isinstance(x[k], int) for k in ("from", "to")) or not 0 <= x["from"] < x["to"] < len(r["stops"]): raise ValueError("stops")
            if t["state"] != "planned" or not p or p[0] or not s.p.account.identity_confirmed(x["business"]): return None
            ends.append((e.at(t["id"], x["from"], True), e.at(t["id"], x["to"], True), r["currency"]))
        return l if len(l) == 1 or (ends[1][0] > ends[0][1] and ends[0][2] == ends[1][2]) else None

    def _price(s, who, a):
        """What the journey costs with this code and kind of ticket; nothing is held."""
        l, code, kind, out = s._legs(a), str(a.get("code") or ""), a.get("kind") or "", []
        if l is None: return no("no_trip")
        if code and not any(code in s.l.engine(x["business"]).route(s.l.engine(x["business"]).trip(x["trip"]))["rules"]["codes"] for x in l): return no("code")
        for x in l:
            e = s.l.engine(x["business"]); e.sweep(); r = e.route(e.trip(x["trip"])); bp = (r["rules"].get("kinds") or {}).get(kind) if kind else 0; taken, n = set(), 0
            if bp is None: return no("kind")
            for p in s._people(x["people"]):
                seat = None if p.get("lap") else next((y for y in e.free(x["trip"], x["from"], x["to"], p, taken) if p.get("seat") in (None, y["no"])), None)
                if not p.get("lap") and seat is None: return no("full")
                if seat: taken.add(seat["no"])
                q = e.price(x["trip"], x["from"], x["to"], p, seat["add"] if seat else 0, code)["total"]; n += (q * (10000 + bp) * 2 + 10000) // 20000 if bp else q
            out.append(n)
        return {"ok": True, "legs": out, "total": sum(out)}

    def _order(s, who, a):
        """key: the page's own word for this try; the same press twice is one journey. Every seat of both ways, or none."""
        i = hashlib.sha256(f"trip|{who}|{str(a['key'])[:60]}".encode()).hexdigest()[:32]; l = s._legs(a); kind = a.get("kind") or ""
        if s.g.get(i) is not None: return s._shown(s._own(who, {"trip": i}))
        if l is None: return no("no_trip")
        g = {"id": i, "who": who, "made": s.l.t, "state": "held", "legs": [], "asks": {}}
        for n, x in enumerate(l):
            e = s.l.engine(x["business"]); r = s.l._hold(e, x["business"], who, {"trip": x["trip"], "from": x["from"], "to": x["to"], "people": s._people(x["people"]), "key": f"{i[:20]}:{n}", "code": a.get("code"), "kind": kind, "source": a.get("source"), **{k: x[k] for k in ("car", "bed") if x.get(k)}})
            if r["ok"]:
                g["legs"].append({"m": x["business"], "order": r["order"]}); e, o = s._part(g["legs"][-1]); o["waits"], o["trip_of"] = True, i; e._t("orders", o["id"]); r = s._load(e, x["business"], o, a.get("adds") or {})
            if not r["ok"]:
                for y in g["legs"]: e, o = s._part(y); e.let_go(o["id"])
                s._done(g, False); return {**r, "leg": n}
        s._done(g); return s._shown(g)
    @staticmethod
    def _adds(a):
        out = {k: a.get(k, 0) for k in (*BAGS, "meal")}
        if any(isinstance(n, bool) or not isinstance(n, int) or not 0 <= n <= BAGS_MOST for n in out.values()): raise ValueError("adds")
        return out
    def _load(s, e, m, o, adds, had=None):
        """Luggage goes to the travellers in turn, and dinner to everybody."""
        l, had = [t for t in s._live(e, o) if t["seat"]], had or {}
        for k, n in s._adds(adds).items():
            if k == "meal":
                if n and not any(t.get("meal") for t in l) and not (r := e.put_meal(o["id"], m))["ok"]: return r
                continue
            for j in range(had.get(k, 0), n):
                r = e.add_bag(l[j % len(l)]["id"], k, min(BAGS[k], e.route(e.trip(l[0]["trip"]))["rules"]["bags"]["most_kg"].get(k) or BAGS[k]), m)
                if not r["ok"]: return r
        return {"ok": True}
    def _has(s, e, o):
        ids = {t["id"] for t in s._live(e, o)}; return {**{k: sum(1 for b in e.s["bags"].values() if b["ticket"] in ids and b["kind"] == k) for k in BAGS}, "meal": int(any(e.ticket(i).get("meal") for i in ids))}
    def _shown(s, g):
        l = [s._part(x) for x in g["legs"]]; return {"ok": True, "trip": g["id"], "state": g["state"], "total": sum(e.due(o) for e, o in l), "until": min((o["until"] for _, o in l if o["state"] == "held"), default=0)}

    def _list(s, who, a):
        out = []
        for _, g in list(s.g.items()):
            if g["who"] != who or g["made"] < s.l.t - 400 * DAY: continue
            s._look(g); l = [s._part(x) for x in g["legs"]]
            if g["state"] == "off" and not any(o["owed_back"] for _, o in l): continue
            out.append({"id": g["id"], "state": g["state"], "made": g["made"], "legs": [{"business": x["m"], "order": x["order"]} for x in g["legs"]], "adds": s._has(*l[0]), **({"pay_by": g["later"]} if s._owes(g) else {}), **(s.m.card(APP, s._one(g), g["id"]) if s._one(g) else {}), "parts": next((p for m in {x["m"] for x in g["legs"]} if len(p := s.p.bookings._parts(m, f"trip:{g['id']}")) > 1), [])})
        return {"ok": True, "trips": out, "waits": [{k: w[k] for k in ("business", "trip", "from", "to", "adults", "kids", "free")} for _, w in s.w.items() if w["who"] == who]}

    # ---- paying: one payment for each company
    def _pay(s, who, a):
        g, n = s._own(who, a), a.get("n", 1)
        if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= PEOPLE_MOST: return no("guests")
        if g["state"] == "off": return no("hold_over")
        if (one := s._one(g)) and s.m.asks(APP, one, g["id"]): return no("lender_asked")
        for m in dict.fromkeys(x["m"] for x in g["legs"]):
            l = [(e, o) for x in g["legs"] if x["m"] == m for e, o in [s._part(x)] if s._live(e, o)]; parts = {o["told"]["id"]: k for e, o in l if (k := s._open(e, o))}
            if not parts: continue
            if n > 1:
                if g["state"] != "held" or len({x["m"] for x in g["legs"]}) > 1 or any(o["paid"] for _, o in l): return no("state")
                for e, o in l: o["until"] = max(o["until"], min(s.l.t + SHARE_S, *(e.at(t["trip"], t["from"], True) for t in s._live(e, o)))); e._t("orders", o["id"])
            until = min(o["until"] if o["state"] == "held" else max(e.at(t["trip"], t["from"], True) for t in s._live(e, o)) for e, o in l); until = g["later"] if s._owes(g) else until; c = s.m.due(APP, m, g["id"]); return s._link(g, m, sum(parts.values()) + c, until, who, {"what": "pay", "parts": parts}, n, c)
        return no("nothing_due")
    def _link(s, g, m, amount, until, who, x, n=1, apart=0):
        L, k = s.p.booking_links, f"trip:{g['id']}"
        if not L.drop(m, k, who, s.l.t): return no("state")
        try: got = L.make(m, k, amount, until, who, people=[str(j + 1) for j in range(n)] if n > 1 else None, now=s.l.t, apart=apart)
        except (ValueError, KeyError): return no("cannot_pay")
        g["asks"][m] = x; s._done(g); return {"ok": True, "trip": g["id"], "pay": got["code"], "amount": amount, "until": until}
    def paid(s, m, i):
        """Every part of one of our links is in, on the provider's own answer."""
        g, ref = s.g.get(i), s.p.booking_links.t.get(f"{m}|trip:{i}")["parts"][-1]["ref"]; x = g and g["asks"].pop(m, None)
        if x is None: return
        for y in g["legs"]:
            if y["m"] != m or not (n := x["parts"].get(y["order"])): continue
            e, o = s._part(y)
            if x["what"] == "add" and o["state"] == "confirmed":                      # what does not fit any more is not there, and its money is owed back
                s._load(e, m, o, x["adds"], s._has(e, o))
            e.paid(o["id"], n, ref); e.settle(o)
        s._goes(g); s._done(g)
        if x["what"] == "pay": s.m.paid(APP, m, i, ref, s.l.t)

    # ---- nothing today: booked, and paid by its day, or it ends and costs nothing
    def _due_on(s, l): return min(o["free_until"] or 0 for _, o in l) - LATER_S
    def _later(s, who, a):
        g = s._own(who, a); l = [s._part(x) for x in g["legs"]]
        if g["state"] != "held" or any(o["paid"] for _, o in l): return no("state")
        if not all(e.route(e.trip(e.ticket(o["tickets"][0])["trip"]))["rules"].get("later") for e, o in l) or s._due_on(l) <= s.l.t: return no("pay_first")
        for m in {x["m"] for x in g["legs"]}:
            if not s.p.booking_links.drop(m, f"trip:{g['id']}", who, s.l.t): return no("state")
        for e, o in l: e.promise(o["id"])
        g["state"], g["later"] = "confirmed", s._due_on(l); s._done(g); return s._shown(g) | {"pay_by": g["later"]}
    def _owes(s, g): return g["state"] == "confirmed" and g.get("later") and not any(s._part(x)[1]["paid"] for x in g["legs"])
    def _soon(s, g):
        if not s._owes(g): return
        left = g["later"] - s.l.t; m = g["legs"][0]["m"]
        if left <= 0:
            for x in g["legs"]: s.l._cancel(s.l.engine(x["m"]), x["m"], g["who"], {"order": x["order"]})
            g["state"] = "cancelled"; s._done(g); s.p.notifier.notify("booking_pay_by", g["who"], f"late:{g['id']}", s.l.t, business=m, record=g["legs"][0]["order"])
        elif left <= DAY: s.p.notifier.notify("booking_pay_by", g["who"], f"soon:{g['id']}", s.l.t, business=m, record=g["legs"][0]["order"])

    # ---- the price first, then the yes
    def _seen(s, a, was, now, ask):
        tell = {"was": was, "now": now, "ask": ask}
        return {"ok": True, **tell, "seen": False} if a.get("now") is None else no("changed", **tell) if a["now"] != now else None
    def _change(s, who, a):
        """Another trip for one of the ways. leg: 0 there, 1 back."""
        g, to = s._own(who, a), {k: a["to"][k] for k in ("trip", "from", "to")}; n = a["leg"]
        if s._owes(g): return no("pay_first")
        if g["state"] != "confirmed" or n not in range(len(g["legs"])) or any(isinstance(to[k], bool) or not isinstance(to[k], int) for k in ("from", "to")): return no("state")
        x = g["legs"][n]; e, o = s._part(x); r = e.change(o["id"], to, True)
        if not r["ok"]: return r
        if len(g["legs"]) == 2:
            f, q = s._part(g["legs"][1 - n]); y = s._live(f, q)
            if y and ((e.at(to["trip"], to["to"], True) >= f.at(y[0]["trip"], y[0]["from"], True)) if n == 0 else (e.at(to["trip"], to["from"], True) <= f.at(y[0]["trip"], y[0]["to"], True))): return no("too_early")
        more = sum(f.due(q) for i, y in enumerate(g["legs"]) if i != n for f, q in [s._part(y)]); said = s._seen(a, r["was"] + more, r["now"] + more, r["ask"])
        if said: return said
        tell = {"was": r["was"] + more, "now": r["now"] + more, "ask": r["ask"]}
        if not r["ask"]: e.change(o["id"], to); s._done(g); return {"ok": True, **tell, "done": True}
        e.wants(o["id"], to, r["now"]); return s._link(g, x["m"], r["ask"], min(s.l.t + 600, e.at(to["trip"], to["from"], True)), who, {"what": "change", "parts": {x["order"]: r["ask"]}}) | tell
    def _add(s, who, a):
        """More luggage, or dinner, on every way. What is there already is never made smaller here."""
        g, adds = s._own(who, a), s._adds(a["adds"])
        if s._owes(g): return no("pay_first")
        l, was, parts = [s._part(x) for x in g["legs"]], 0, {}
        if g["state"] != "confirmed" or any(not s._live(e, o) or any(t["state"] != "live" or s.l.t >= e.at(t["trip"], t["from"], True) for t in s._live(e, o)) for e, o in l): return no("state")
        for x, (e, o) in zip(g["legs"], l):
            had, r, live = s._has(e, o), e.route(e.trip(s._live(e, o)[0]["trip"]))["rules"], [t for t in s._live(e, o) if t["seat"]]; was += e.due(o); n = kg = 0
            if any(adds[k] < had[k] for k in had): return no("bag_less")
            for k in BAGS:
                if adds[k] > had[k]:
                    if r["bags"]["price"].get(k) is None: return no("not_taken")
                    n += (adds[k] - had[k]) * r["bags"]["price"][k]; kg += (adds[k] - had[k]) * min(BAGS[k], r["bags"]["most_kg"].get(k) or BAGS[k])
            if kg and e.load(live[0]["trip"], live[0]["from"], live[0]["to"]) + kg > e.s["vehicles"][e.trip(live[0]["trip"])["vehicle"]]["hold_kg"]: return no("no_room")
            if adds["meal"] and not had["meal"]:
                if not r.get("meal"): return no("not_taken")
                n += r["meal"] * len(live)
            if adds != had: parts[x["order"]] = n
        if not parts: return no("same")
        ask = sum(parts.values()); said = s._seen(a, was, was + ask, ask)
        if said: return said
        tell = {"was": was, "now": was + ask, "ask": ask}
        if not ask:
            for x, (e, o) in zip(g["legs"], l): s._load(e, x["m"], o, adds, s._has(e, o))
            s._done(g); return {"ok": True, **tell, "done": True}
        if len({x["m"] for x in g["legs"]}) > 1: return no("state")                    # two companies: luggage is added at each of them on the ticket
        return s._link(g, g["legs"][0]["m"], ask, s.l.t + 600, who, {"what": "add", "parts": parts, "adds": adds}) | tell
    def _drop(s, who, a):
        """What waited for its money is put aside."""
        g = s._own(who, a)
        for m, x in list(g["asks"].items()):
            if x["what"] == "pay": continue
            if not s.p.booking_links.drop(m, f"trip:{g['id']}", who, s.l.t): return no("state")
            del g["asks"][m]
        for x in g["legs"]:
            e, o = s._part(x)
            if o.get("want"): e.wants(o["id"], None, 0)
        s._done(g); return {"ok": True}
    def _still(s, g):
        """The ways that can still be given back: a way that has left stays."""
        out = []
        for x in g["legs"]:
            e, o = s._part(x); c = e.costs(o["id"])
            if c["ok"]: out.append((x, e, o, c))
        return out
    def _cost(s, who, a):
        g = s._own(who, a); l = s._still(g); f = sum(c["fee"] for *_, c in l); h = s.m.helps(APP, s._one(g), g["id"], f, s.l.t) if s._one(g) else 0; return {"ok": True, "fee": f, **({"helps": h} if h else {}), "back": sum(c["back"] for *_, c in l)} if l else no("state")
    def _cancel(s, who, a):
        g = s._own(who, a)
        if g["state"] == "held":
            for x in g["legs"]: e, o = s._part(x); e.let_go(o["id"])
            s._look(g)
            if s._one(g): s.m.cancelled(APP, s._one(g), g["id"], 0, s.l.t)
            return {"ok": True, "fee": 0, "back": 0}
        l = s._still(g); fee, back = sum(c["fee"] for *_, c in l), sum(c["back"] for *_, c in l)
        if not l: return no("state")
        if a.get("back") != back: return no("changed", fee=fee, back=back)
        for x, e, o, _ in l: s.l._cancel(e, x["m"], who, {"order": x["order"]})
        if all(e.ticket(i)["state"] in ("cancelled", "moved") for x in g["legs"] for e, o in [s._part(x)] for i in o["tickets"]): g["state"] = "cancelled"
        if s._one(g): s.m.cancelled(APP, s._one(g), g["id"], fee, s.l.t)
        s._done(g); return {"ok": True, "fee": fee, "back": back}
    # ---- waiting for room on a full trip: told once there is a seat for everybody, and nothing is held
    def _wait(s, who, a):
        x = {k: a[k] for k in ("from", "to", "adults", "kids")}; m, t = a["business"], str(a["trip"]); k = f"{who}|{m}|{t}|{x['from']}|{x['to']}"
        if a.get("on") is False: s.w.pop(k); return {"ok": True}
        n = x["adults"] + x["kids"]
        if any(isinstance(y, bool) or not isinstance(y, int) or y < 0 for y in x.values()) or not 1 <= n <= PEOPLE_MOST: raise ValueError("people")
        if s._legs({"legs": [{"business": m, "trip": t, "from": x["from"], "to": x["to"]}]}) is None or s.l.engine(m).at(t, x["from"], True) <= s.l.t: return no("no_trip")
        if s.w.get(k) is None and sum(1 for _, w in s.w.items() if w["who"] == who) >= WAITS_MOST: return no("too_many")
        s.w.put(k, {"who": who, "business": m, "trip": t, **x, "free": False, "n": 0}); s._room(k); return {"ok": True}
    def _room(s, k):
        w = s.w.get(k); e = s.l.engine(w["business"]); t = e.trip(w["trip"])
        if not t or t["state"] != "planned" or e.at(w["trip"], w["from"], True) <= s.l.t: s.w.pop(k); return
        e.sweep(); free = len(e.free(w["trip"], w["from"], w["to"])) >= w["adults"] + w["kids"]
        if free == w["free"]: return
        w = {**w, "free": free, "n": w["n"] + free}; s.w.put(k, w)
        if free: s.p.notifier.notify("booking_place_free", w["who"], f"line-free:{k}:{w['n']}", s.l.t, business=w["business"], record=w["trip"])
    def forget(s, who):
        for k, w in list(s.w.items()):
            if w["who"] == who: s.w.pop(k)
    def tick(s):
        for k, _ in list(s.w.items()): s._room(k)
        for _, g in list(s.g.items()): s._soon(g)
        for _, g in list(s.g.items()):
            if g["state"] == "held": s._look(g)

    # ---- stars from who travelled, and questions before booking
    @staticmethod
    def stars(e):
        """tenths: of five stars, for each company of this business, and only from as many people as elsewhere on LynkBooking."""
        by = {}
        for o in e.s["orders"].values():
            if o.get("review"): by.setdefault(o["company"], []).append(o["review"]["stars"])
        return {c: {"n": len(l), "tenths": (sum(l) * 20 + len(l)) // (2 * len(l)) if len(l) >= STARS_FROM else None} for c, l in by.items()}
    def said(s, o): x = o.get("review"); return x and {"stars": x["stars"], "t": x["t"], "words": s.p.vault.get(x["words"]) if x["words"] else "", "reply": s.p.vault.get(x["reply"]) if x["reply"] else ""}
    def _review(s, e, m, who, a):
        o, n, w = s.l._own(e, m, who, a), a["stars"], str(a.get("words") or "").strip()[:1000]; l = s._live(e, o)
        if o["state"] != "confirmed" or o.get("review") or not l or not s.l.t >= (end := max(e.at(t["trip"], t["to"], True) for t in l)) or s.l.t > end + REVIEW_S: return no("state")
        if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= 5: return no("stars")
        shown, why = BW.given(a, w)
        if why: return no(why)
        o["review"] = {**({"open": True} if shown else {}), "stars": n, "t": s.l.t, "words": s.p.vault.put(f"line|{m}", "booking_review", w) if w else None, "reply": None}; e._t("orders", o["id"]); return {"ok": True}
    def open_words(s, e, m):
        """What travellers gave everybody to read, by company."""
        out = {}
        for i, o in BW.rows(e, "orders"): out.setdefault(o["company"], []).append((i, o))
        return {c: BW.shown(s.p, m, l) for c, l in out.items()}
    def decided(s, e, m, key, hide):
        i = BW.decided(m, BW.rows(e, "orders"), key, hide)
        if i: e._t("orders", i)
        return i
    def _said_bad(s, e, m, who, a):
        i = BW.bad(s.p, m, BW.rows(e, "orders"), a["key"], who); return e._t("orders", i) or {"ok": True} if i else no("none")
    def _reply(s, e, m, who, a):
        o, w = e.order(str(a["order"])), str(a["words"]).strip()[:1000]
        if not e.may(who, "desk"): return no("not_allowed")
        if not o or not o.get("review") or not w or o["review"]["reply"]: return no("state")
        o["review"]["reply"] = s.p.vault.put(f"line|{m}", "booking_review", w); e._t("orders", o["id"]); return {"ok": True}
    def _first(s, m): s.p.bookings.t = s.l.t; return s.p.bookings.orders, type("Any", (), {"service": staticmethod(lambda i: i == "lines")})()
    def _ask_first(s, e, m, who, a): O, any_ = s._first(m); return O._ask_first(any_, m, who, {**a, "service": "lines"})
    def _answers(s, e, m, who, a): O, any_ = s._first(m); return O._answers(any_, m, who, {"service": "lines"})
