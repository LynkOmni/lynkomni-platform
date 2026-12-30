"""Events and cinema in the cloud (section 8; blueprint 64.12.12; catalog/shows.v1.json): the one place where a place in a house is promised to somebody, for every phone and every desk of every
organiser, on core/shows.py and services/live_desk.py.

- A page only asks; what the cloud answers counts. A place is held for ten minutes at the price of that moment and is somebody's only on the licensed partner's answer, for nothing when it costs
  nothing, or for cash a desk took. Money back stays owed until `refunded`.
- A ticket goes to somebody else by a link and only for no more than was paid. Whoever takes it pays the partner, and what they paid is owed back to who had it before: nobody sends money to a
  stranger and LynkOmni holds none.
- When an event moves, the tickets stay good and each buyer may take the money instead; when it falls away, all of it goes back. Whoever has a ticket is told each time, once.
- Names typed at a desk are kept in the vault, codes only as digests. No event carries a name, a code or a seat. Another customer sees only which places are taken, never by whom."""
import hashlib
import json
import secrets

from contract.tools.validate_contract import uuid4
from core import layouts as LY
from core.bookings import DAY, date_of, no
from core.shows import KINDS, SMALL, SOLD, R, Shows, whole
from services.bookings import CASH, _ts
from services.improvements import Table
from services.live_desk import KEPT, LiveDesk, People


def draw(): return secrets.token_hex(16)


class Events(LiveDesk):
    PREFIX, KINDS, META, RECORD, LEND_S = "sw", KINDS, ("n", "odd", "public", *SMALL), ("orders", "passes"), 900     # places are few: a lender has a quarter of an hour

    def __init__(s, platform):
        super().__init__(platform); act = lambda op: lambda e, by, a: getattr(e, op)(*a, by); role = lambda what, f: lambda e, by, a: f(e, by, a) if e.may(by, what) else no("not_allowed")
        s.ops |= {**s.money_ops(), "cost": s._cost, "look": s._look, "mine": s._mine, "hold": s._hold, "pay": s._pay, "let_go": s._let_go, "codes": s._codes, "cancel": s._cancel, "choose": s._choose, "give": s._give, "ungive": s._ungive, "link": s._link, "take": s._take, "desk": s._desk, "join": s._join, "leave": s._leave, "buy_pass": s._buy_pass, "pass_back": s._pass_back, "split": s._split}; s.lines = Table(platform.c.store.db, "sw_line")
        s.does = {"add_event": lambda e, by, a: e.add_event(s._drawn(a[0]), by), "layout": lambda e, by, a: e.layout(a[0], s._drawn({"sections": a[1], "plan": a[2] if len(a) > 2 else None})["sections"], by, a[2] if len(a) > 2 else None), "off": act("off"), "move": act("move"), "say": act("say"), "sell": role("desk", s._a_sell), "cancel": role("desk", lambda e, by, a: s._off(e, a[0], by, "business")),
                  "add_plan": act("add_plan"), "end_plan": act("end_plan"), "sell_pass": role("desk", s._a_pass), "pass_off": role("desk", lambda e, by, a: e.cancel_pass(a[0], by)), "cash_back": role("desk", lambda e, by, a: s._back(e, a[0], a[1], CASH + str(a[2]))), "scan": lambda e, by, a: e.scan(str(a[0]), a[1], by, "out" if a[2] == "out" else "in", a[3]), "gates": act("gates"), "gate_net": act("gate_net"), "add_snack": act("add_snack"), "end_snack": act("end_snack"), "hand": lambda e, by, a: e.hand(str(a[0]), by), "most": act("most"), "people_in": act("people_in")}

    # ---- the engine of one organiser
    def _biz(s, m): return s.p.business.db.execute("select country, name from biz where lynkoid=?", (m,)).fetchone()
    def zone(s, m): from core.regions import country; return country(s._biz(m)[0])["tz"]
    def cur(s, m): from core.regions import business_currency; return business_currency(None, s._biz(m)[0])
    def fresh(s): return {"n": 0, "odd": [], "public": "", **Shows.empty()}
    def make(s, m, st): st["public"] = st["public"] or uuid4(); return Shows(People(s.p, m), lambda: s.t, s.p.bookings.code, lambda c: hashlib.sha256(f"{m}|{c}".encode()).hexdigest(), st)
    @staticmethod
    def _drawn(x):
        """A picture of the house comes from LynkLayout, and every seat that is sold is one of it."""
        if x.get("plan"):
            if LY.problems(x["plan"]) or x["plan"].get("guests"): raise ValueError("the picture")
            have = {w.casefold() for w in LY.names(x["plan"]).values()}
            area = tuple(f"{p['name']} ".casefold() for p in x["plan"]["parts"] if p["kind"] == "area" and p.get("name"))          # chairs beside a standing place have its name and a number
            if any(f"{r['id']}{i}".casefold() not in have and not r["id"].casefold().startswith(area or "\0") for q in x["sections"] for r in q["rows"] for i in range(1, r["seats"] + 1) if i not in (r.get("not") or [])): raise ValueError("a seat that is not there")
        return x
    @staticmethod
    def acct(o): return o.setdefault("acct", {"paid": [], "back": [], "owed_back": 0, "way": "online"})
    @staticmethod
    def _kept(o): return o["kept"] if o.get("kept") else sum(x["price"] * x["n"] for x in o["snacks"]) if o.get("handed") else 0          # what somebody already had at the counter is paid
    def _in(s, o): return sum(p["amount"] for p in s.acct(o)["paid"])
    def _out(s, o): return sum(b["amount"] for b in s.acct(o)["back"])
    def due(s, o): return max(0, o["total"] - s._in(o) + s._out(o)) if o["state"] != "off" else 0

    def tell(s, m, e, o, told):
        """What the log hears of an order: booked, paid, come, cancelled, given back. Each once."""
        if "visits" in o: return s._pass_books(m, e, o, told)
        v, a, cur, who = e.event(o["event"]), s.acct(o), s.cur(m), o["customer"]; ev = lambda t, **x: s.p.cloud.event(m, t, {"booking_id": told["id"], **x}, now=s.t); a["owed_back"] = max(0, s._in(o) - (s._kept(o) if o["state"] == "off" else o["total"]) - s._out(o))
        if o["state"] == "held": return
        if o["state"] == "booked" and not told["state"]:
            told["state"] = "confirmed"; ev("BookingConfirmed", kind=v["kind"], place_id=e.s["public"], starts_at=_ts(v["at"]), minutes=v["minutes"], guests=len(o["tickets"]), source=o["source"], total=o["total"], currency=cur)
            if s._person(who): s.p.booking_auto.bind(who, m, told["id"])
            if s._person(who) and not s._season(e, o): s.p.notifier.notify("booking_confirmed", who, f"booked:{told['id']}", s.t, business=m, record=told["id"])
        if not told["state"]: return                                       # nothing was booked: what was paid is owed back in full, and the books never knew a booking
        r = {**a, "quote": {"currency": cur}}; s.money(m, r, told, o["total"])
        if not told["in"] and any(e.ticket(k)["state"] in ("in", "out") for k in o["tickets"]): told["in"] = True; ev("BookingCheckedIn")
        news = f"moved{v['moved']}" if o["ask"] else ""                      # what is cancelled is told by the booking automations
        if o["state"] == "off" and told["state"] == "confirmed": told["state"] = "cancelled"; ev("BookingCancelled", by=o.get("off_by") or "business", fee=s._kept(o), currency=cur); o.get("off_by") == "customer" or s.p.bookings.money.off(s.PREFIX, m, told["id"])
        if news and news != told.get("news"):
            told["news"] = news
            if s._person(who): s.p.notifier.notify("booking_trip_changed", who, f"show:{told['id']}:{news}", s.t, business=m, record=told["id"], facts={"parts": 1})
        s.returned(m, r, told)
    def fee(s, m, pub): return 0
    def owed(s, m): e = s.engine(m); return [{"booking": o["told"]["id"], "amount": s.acct(o)["owed_back"], "currency": s.cur(m)} for o in (*e.s["orders"].values(), *e.s["passes"].values()) if s.acct(o)["owed_back"]]
    def _pass_books(s, m, e, p, told):
        """A pass in the books: received in advance when it is paid, income visit by visit, what goes back was never income, and what nobody used is income when it ends."""
        a, O, box = s.acct(p), s.p.booking_office, lambda ref: "1000" if ref.startswith(CASH) else "2200" if ref.startswith("gift:") else "1010"; a["owed_back"] = max(0, s._in(p) - (0 if p["state"] == "off" else p["total"]) - s._out(p))
        for x in a["paid"][told["paid"]:]: told["paid"] += 1; O.pass_money(m, sold=x["amount"], account=box(x["ref"]))
        for x in a["back"][told["back"]:]: told["back"] += 1; O.pass_back(m, x["amount"], box(x["ref"]))
        if p["state"] != "booked": return
        if not told["state"]:
            told["state"] = "confirmed"
            if s._person(p["customer"]): s.p.notifier.notify("booking_confirmed", p["customer"], f"booked:{told['id']}", s.t, business=m, record=told["id"])
        been = sum(1 for t in e.s["tickets"].values() if t.get("pass") == p["id"] and t["state"] in ("in", "out")); told["over"] = s._pass_over(e, p); now = p["total"] if told["over"] else min(p["total"], p["price"] * been // p["visits"])
        if now != told.get("earned", 0): O.pass_money(m, earned=now - told.get("earned", 0)); told["earned"] = now
    def _pass_over(s, e, p):
        """Its days are over, and so is every event it was used for."""
        return s.t >= max([p["ends"], *(e.event(t["event"])["at"] + e.event(t["event"])["minutes"] * 60 for t in e.s["tickets"].values() if t.get("pass") == p["id"] and t["state"] != "gone")])

    # ---- the line before a sale: everybody who came before it opens has the same chance, whoever comes later stands behind them
    def _line(s, e, m, v):
        """Who may buy now and who waits, in their order. The order of those who came early is drawn only once the sale is open, so nobody can know it before."""
        k = f"{m}|{v['id']}"; x = s.lines.get(k); x = json.loads(json.dumps(dict(x))) if x else {"draw": "", "who": {}}; L = R["event"]["line"]
        if s.t < v["opens"] or v["stopped"] or s.t >= v["at"]: return x, []
        if not x["draw"]: x["draw"] = draw()
        rank = lambda i: (1, x["who"][i]["n"]) if x["who"][i]["t"] >= v["opens"] else (0, hashlib.sha256(f"{x['draw']}|{i}".encode()).hexdigest())
        for i in [i for i, w in x["who"].items() if w["until"] and w["until"] <= s.t]: del x["who"][i]          # their turn is over: the next one comes in, and they may stand in line again
        wait = sorted((i for i, w in x["who"].items() if not w["until"]), key=rank); room = min(L["at_once"] - sum(1 for w in x["who"].values() if w["until"]), sum(max(0, e.free(v["id"], c["id"])) for c in v["sections"]))
        for i in wait[:max(0, room)]:
            x["who"][i]["until"] = s.t + L["turn_s"]
            s.p.notifier.notify("booking_your_turn", i, f"turn:{k}:{x['who'][i]['n']}", s.t, business=m, record=v["id"])
        s.lines.put(k, x); return x, wait[max(0, room):]
    def clock(s, m, e):
        for p in e.s["passes"].values():
            if p["state"] == "booked" and not p["told"].get("over") and s._pass_over(e, p): e._t("passes", p["id"])
        for v in e.s["events"].values():
            if v.get("line"):
                if v["stopped"] or s.t >= v["at"]: s.lines.pop(f"{m}|{v['id']}", None)               # nobody has to be remembered any more
                elif s.t >= v["opens"]: s._line(e, m, v)
        return e.sweep()
    def _join(s, e, m, who, a):
        v = e.event(str(a["event"]))
        if not v or not v.get("line") or v["stopped"] or s.t >= v["at"]: return no("no_event")
        k = f"{m}|{v['id']}"; x = s.lines.get(k); x = json.loads(json.dumps(dict(x))) if x else {"draw": "", "who": {}}
        if who not in x["who"]: x["n"] = x.get("n", 0) + 1; x["who"][who] = {"t": s.t, "n": x["n"], "until": 0}; s.lines.put(k, x)
        return {"ok": True, "line": s._stand(e, m, who, v)}
    def _leave(s, e, m, who, a):
        k = f"{m}|{a['event']}"; x = s.lines.get(k)
        if x and who in x["who"]: x = json.loads(json.dumps(dict(x))); del x["who"][who]; s.lines.put(k, x)
        return {"ok": True}
    def _stand(s, e, m, who, v):
        """Where this person stands: in line before the opening (place 0), so many before them, or their turn until a time."""
        x, wait = s._line(e, m, v); w = x["who"].get(who); return None if not w else {"event": v["id"], "place": wait.index(who) + 1 if who in wait else 0, "until": w["until"] or None}

    # ---- money
    def paid(s, pub, amount, reference, now=None):
        """The provider's own answer, written by the cloud alone; the same answer twice changes nothing. Only now a place is somebody's."""
        return s._cloud(pub, now, lambda e, i: s._got(e, i, amount, reference))
    def refunded(s, pub, amount, reference, now=None): return s._cloud(pub, now, lambda e, i: s._back(e, i, amount, reference))
    def _got(s, e, i, amount, ref):
        o = s.rec(e, i); a = s.acct(o); kind, book = ("passes", e.book_pass) if "visits" in o else ("orders", e.book)
        if not whole(amount, 1) or not ref: return no("not_whole")
        if any(p["ref"] == ref for p in a["paid"]): return {"ok": True}
        e.sweep(); a["paid"].append({"amount": amount, "ref": ref}); e._t(kind, i)
        return no("time_over") if o["state"] == "off" else book(i) if o["state"] == "held" and s.due(o) <= 0 else {"ok": True}
    def _back(s, e, i, amount, ref):
        o = s.rec(e, i); a = s.acct(o)
        if any(b["ref"] == ref for b in a["back"]): return {"ok": True}
        if not whole(amount, 1) or amount > a["owed_back"]: return no("not_whole")
        a["back"].append({"amount": amount, "ref": ref}); e._t("passes" if "visits" in o else "orders", i); return {"ok": True}
    def _off(s, e, i, who, by):
        r = e.cancel(i, who)
        if r["ok"]: e.order(i)["off_by"] = by
        return r

    # ---- what a customer sees
    def _on(s, e): return sorted((v for v in e.s["events"].values() if not v["stopped"] and v["at"] + v["minutes"] * 60 > s.t), key=lambda v: (v["at"], v["id"]))
    def shelf(s, now=None):
        """Every organiser whose identity check is done, by its name: nobody is put first."""
        out = []
        for m, _ in s.meta.items():
            b, l = s.open_to_all(m), s._on(s.engine(m)); l += [p for p in s.engine(m).s["plans"].values() if p["on"] and not p["events"]]
            if b and l: out.append({**b, "hall": any((v.get("listed") or {}).get("svc") == "space" and s.p.bookings._checked(m, v) for v in s.p.bookings.engine(m).s["services"].values()), "event": any(v["kind"] == "event" for v in l), "cinema": any(v["kind"] == "cinema" for v in l)})
        return sorted(out, key=lambda x: (x["name"].casefold(), x["business"]))
    def _look(s, e, m, who, a):
        """What is on, its prices and which places are taken: never by whom."""
        e.sweep(); return {"ok": True, "now": s.t, "photos": s.p.booking_photos.shown(m), "zone": s.zone(m), "currency": s.cur(m), "snacks": e.s["house"].get("snacks") or [], "events": [{**v, "sold": {x["id"]: [e.n.get((v["id"], x["id"]), {}).get(j, 0) for j in range(len(x["phases"]))] for x in v["sections"]}, "taken": e.seats(v["id"])} for v in s._on(e)], "plans": [{**p, "place": e.season_seat(p["id"]) if p["events"] else ""} for p in e.s["plans"].values() if e.plan_open(p)]}
    def _mine(s, e, m, who, a):
        e.sweep(); l = [o for o in e.s["orders"].values() if o["customer"] == who and o["made"] > s.t - KEPT and not (o["state"] == "off" and not s._in(o))]; return {"ok": True, "orders": [s._card(e, o) for o in l], "passes": [s._pass_card(e, p) for p in e.s["passes"].values() if p["customer"] == who and (p["state"] != "off" or s.acct(p)["owed_back"]) and p["ends"] > s.t - 30 * DAY], "lines": [y for v in s._on(e) if v.get("line") and (y := s._stand(e, m, who, v))]}
    def _pass_card(s, e, p): return {**{k: p[k] for k in ("plan", "name", "kind", "until", "state", "price", "total", "visits", "most", "events", "seat", "section", "ends", "lost", "made")}, "left": e.left(p["id"]), "back_until": e.pass_back_until(p), **s._money(p), **s._mcard(p)}
    @staticmethod
    def _season(e, o): p = e.s["passes"].get(o.get("pass") or ""); return bool(p and p["events"])
    def _card(s, e, o):
        v = e.event(o["event"]); return {"with": [{"id": f["told"]["id"], "seat": t["seat"] or t["section"], "price": t["price"], "state": f["state"], "taken": not f["friend"]} for f in e.s["orders"].values() if f.get("with") == o["id"] for t in [e.ticket(f["tickets"][0] if f["tickets"] else o["tickets"][0])]], "snacks": o.get("snacks") or [], "handed": bool(o.get("handed")), "pass": o.get("pass") and e.s["passes"][o["pass"]]["told"]["id"], "season": s._season(e, o), **{k: o[k] for k in ("until", "state", "total", "ask", "made")}, "event": {k: v[k] for k in ("id", "name", "kind", "at", "minutes", "stopped")}, "back_until": e.back_until(o), **s._money(o), **s._mcard(o),
                "tickets": [{k: t[k] for k in ("id", "section", "seat", "price", "state", "group") if k in t} for t in map(e.ticket, o["tickets"])], "gives": [{k: g[k] for k in ("id", "tickets", "price", "taker")} | {"taker": bool(g["taker"])} for g in e.s["gives"].values() if g["order"] == o["id"] and g["state"] == "open"]}
    def _mcard(s, o): i = o["told"]["id"]; return s.p.bookings.money.card(s.PREFIX, s.pub.get(i)["m"], i)
    def _money(s, o): a = s.acct(o); return {"id": o["told"]["id"], "way": a["way"], "paid": s._in(o) - s._out(o), "owed": a["owed_back"], "due": s.due(o), "gift": s._gifted(o)}

    # ---- the cover, a lender and a gift beside places (services/booking_money.py)
    def put_in(s, e, i, amount, ref): return s._got(e, i, amount, ref)
    def put_out(s, e, i, amount, ref): return s._back(e, i, amount, ref)
    def _gifted(s, o):
        """What a gift paid and is owed back: it comes back as a gift."""
        a, f = s.acct(o), lambda l: sum(y["amount"] for y in l if y["ref"].startswith("gift:")); return max(0, min(a["owed_back"], f(a["paid"]) - f(a["back"])))
    def beside(s, e, m, who, a):
        o = a.get("rec") or s._own(e, m, who, a); pack = "visits" in o; v = None if pack else e.event(o["event"]); at = o["ends"] if pack else v["at"]
        return o, {"total": o["total"], "open": s.due(o), "currency": s.cur(m), "from": at, "until": o["until"], "free": at if pack or o.get("friend") or o.get("pass") else e.back_until(o) or 0, "held": o["state"] == "held" and o["until"] > s.t}
    def _helps(s, e, m, o): return s.p.bookings.money.helps(s.PREFIX, m, o["told"]["id"], o["total"], s.t) if "visits" not in o else 0
    def _cost(s, e, m, who, a):
        """What giving the places back costs now. Too late for the house's own rule, only an insurer helps."""
        o = s._own(e, m, who, a)
        if o["state"] != "booked": return no("state")
        if (u := e.back_until(o)) is not None and s.t <= u: return {"ok": True, "fee": 0, "back": s._in(o) - s._out(o)}
        h = s._helps(e, m, o); return {"ok": True, "fee": o["total"], "back": 0, "helps": h} if h else no("too_late")

    # ---- the customer's steps
    def _begun(s, e, m, r):
        """Held; what costs nothing is theirs at once."""
        if not r["ok"]: return r
        o = s.rec(e, r["id"])
        if o["state"] == "held" and not o["total"]: e.book(o["id"])
        s._done(m, e); return {"ok": True, "order": o["told"]["id"], "amount": s.due(o)}
    def _hold(s, e, m, who, a):
        """key: the page's own word for this try, so that a press sent twice after a bad connection keeps the places once."""
        if sum(1 for o in e.s["orders"].values() if o["customer"] == who and o["state"] == "held") >= 5: return no("too_many")
        v = e.event(str(a["event"]))
        if v and v.get("line") and s.t >= v["opens"] and f"{who}|{str(a['key'])[:60]}" not in e.keys and not (s._stand(e, m, who, v) or {}).get("until"): return no("line")
        seats = [str(q)[:80] for q in a.get("seats") or []][:30]
        r = s._begun(e, m, e.hold(str(a["event"]), str(a["section"]), who, {"key": f"{who}|{str(a['key'])[:60]}", "source": a["source"] if a.get("source") in ("lynkbooking", "own_link") else "lynkbooking", "adult": a.get("adult") is True, "needs_chair": a.get("needs_chair") is True, "snacks": a.get("snacks") or {}, "club": a.get("club"), "kids": a.get("kids") or 0, "seniors": a.get("seniors") or 0, **({"pass": s._own(e, m, who, {"order": a["pass"]})["id"]} if a.get("pass") else {}), **({"seats": seats} if seats else {"n": a.get("n", 1)})}))
        if r["ok"] and v.get("line"): s._leave(e, m, who, a)                      # somebody else may come in now
        return r
    def _pay(s, e, m, who, a):
        e.sweep(); o = s._own(e, m, who, a); d = s.due(o)
        if o["state"] == "off": return no("hold_over")
        return s.ask_money(m, who, o["told"]["id"], d, max(s.t + 60, o["until"])) if d > 0 else no("nothing_due")
    def _let_go(s, e, m, who, a):
        o = s._own(e, m, who, a); return no("state") if s._season(e, o) else e.cancel_pass(o["id"], who) if "visits" in o and o["state"] == "held" else e.let_go(o["id"])
    def _buy_pass(s, e, m, who, a):
        """A pass, or a place for a whole season: theirs, and worth something, only once the partner confirmed the payment."""
        if sum(1 for p in e.s["passes"].values() if p["customer"] == who and p["state"] == "held") >= 3: return no("too_many")
        return s._begun(e, m, e.buy(str(a["plan"]), who, {"key": f"{who}|{str(a['key'])[:60]}", "adult": a.get("adult") is True, "needs_chair": a.get("needs_chair") is True, "source": "lynkbooking", **({"seat": str(a["seat"])[:80]} if a.get("seat") else {})}))
    def _pass_back(s, e, m, who, a):
        p = s._own(e, m, who, a); r = e.cancel_pass(p["id"], who)
        if r["ok"]: s._done(m, e); return {"ok": True, "owed_back": s.acct(p)["owed_back"]}
        return r
    def _codes(s, e, m, who, a):
        """The codes for the phone in the person's hand now. Each time they are new, and the ones before stop: a picture of an old ticket opens nothing."""
        r = e.codes_of(s._own(e, m, who, a)["id"]); return r
    def _cancel(s, e, m, who, a):
        o = s._own(e, m, who, a); f = 0; r = s._off(e, o["id"], who, "customer")
        if r.get("why") == "too_late" and a.get("fee") == o["total"] and s._helps(e, m, o):
            r = e.give_up(o["id"], who); f = o["total"]
            if r["ok"]: o["off_by"] = "customer"
        if r["ok"]: s.p.bookings.money.cancelled(s.PREFIX, m, o["told"]["id"], f, s.t); s._done(m, e); return {"ok": True, "owed_back": s.acct(o)["owed_back"]}
        return r
    def _choose(s, e, m, who, a):
        o = s._own(e, m, who, a); r = e.choose(o["id"], who, "money" if a["what"] == "money" else "day")
        if r["ok"] and o["state"] == "off": o["off_by"] = "customer"
        return r
    def _give(s, e, m, who, a): r = e.give(s._own(e, m, who, a)["id"], who, [str(k) for k in a["tickets"]][:30], a["price"]); return {"ok": True, "give": r["id"], "code": r["code"]} if r["ok"] else r
    def _ungive(s, e, m, who, a): return e.ungive(str(a["give"]), who)
    def _link(s, e, m, who, a):
        """What somebody reads who opened a link: the event, the places and the price, never from whom."""
        e.sweep(); f = e.friend(str(a["code"]))
        if f: v, t = e.event(f["event"]), e.ticket(f["tickets"][0]); return {"ok": True, "zone": s.zone(m), "currency": s.cur(m), "name": s._biz(m)[1], "event": {k: v[k] for k in ("id", "name", "kind", "at", "minutes", "adult")}, "price": t["price"], "tickets": [{k: t[k] for k in ("section", "seat")}], "until": f["until"], "own": f["customer"] == who}
        g = e.link(str(a["code"])); v = g and e.event(g["event"])
        if not g or g["taker"] or v["stopped"] or s.t >= v["at"]: return no("none")
        return {"ok": True, "zone": s.zone(m), "currency": s.cur(m), "name": s._biz(m)[1], "event": {k: v[k] for k in ("id", "name", "kind", "at", "minutes", "adult")}, "price": g["price"], "tickets": [{k: e.ticket(t)[k] for k in ("section", "seat")} for t in g["tickets"]], "own": e.order(g["order"])["customer"] == who}
    def _split(s, e, m, who, a):
        o = s._own(e, m, who, a); i = o["id"]
        if s.p.bookings.money.asks(s.PREFIX, m, o["told"]["id"]): return no("lender_asked")
        r = e.split(i, who)
        if r["ok"]: s.p.bookings.money.cancelled(s.PREFIX, m, o["told"]["id"], 0, s.t)                 # a cover was for all of it
        if not r["ok"]: return r
        s._done(m, e); return {"ok": True, "codes": {e.order(j)["told"]["id"]: c for j, c in r["codes"].items()}}
    def _take(s, e, m, who, a):
        if e.friend(str(a["code"])): return s._begun(e, m, e.join(str(a["code"]), who, {"adult": a.get("adult") is True}))
        return s._begun(e, m, e.take(str(a["code"]), who, {"key": f"{who}|{str(a['key'])[:60]}", "adult": a.get("adult") is True}))

    # ---- an organiser's desks
    def _desk(s, e, m, who, a):
        """All a desk or a door needs to go on by itself: events of two days ago and later with every ticket's digest. Who only stands at a door gets no money of others."""
        if not e.may(who, "see"): return no("not_allowed")
        e.sweep(); full = e.may(who, "desk"); live = {v["id"] for v in e.s["events"].values() if v["at"] > s.t - 2 * DAY}; l = [o for o in e.s["orders"].values() if (o["event"] in live and (o["state"] != "off" or s._in(o))) or s.acct(o)["owed_back"]]; ev = live | {o["event"] for o in l}; ids, who_is = {o["id"] for o in l}, {}                                                          # one person's tickets belong together for the limit, and nobody learns whose they are
        bare = lambda o: {**{k: o[k] for k in ("id", "event", "tickets", "made", "until", "state", "total", "source", "ask", "give")}, **{k: o[k] for k in ("snacks", "handed", "pass", "with", "friend") if k in o}, "customer": s._name(o["customer"]) if full else "", "key": o["id"], "acct": {**s._money(o), "id": o["id"]} if full else {"id": o["id"], "way": "online", "paid": 0, "owed": 0, "due": 0}}
        return {"ok": True, "n": e.s["n"], "now": s.t, "checked": s.p.account.identity_confirmed(m), "currency": s.cur(m), "zone": s.zone(m), "house": e.s["house"], "events": [v for v in e.s["events"].values() if v["id"] in ev], "orders": [bare(o) for o in l], "whos": s.p.booking_people.of_desk(m, {o["id"]: (o.get("told") or {}).get("id") for o in l}) if full else {}, "tickets": [{**t, "owner": who_is.setdefault(t["owner"], f"p{len(who_is)}")} for t in e.s["tickets"].values() if t["order"] in ids and t["state"] != "gone"],
                "plans": [p for p in e.s["plans"].values() if p["on"]], "passes": [{**{k: v for k, v in p.items() if k not in ("told", "acct")}, "before": e.used.get(p["id"], 0) - sum(1 for t in e.s["tickets"].values() if t.get("pass") == p["id"] and t["order"] in ids and t["state"] != "gone"), "customer": s._name(p["customer"]) if full else "", "key": p["id"], "acct": {**s._money(p), "id": p["id"]} if full else {"id": p["id"], "way": "online", "paid": 0, "owed": 0, "due": 0}} for p in e.s["passes"].values() if (p["state"] != "off" and p["ends"] > s.t - 2 * DAY) or s.acct(p)["owed_back"]], "gives": [{**g, "digest": ""} for g in e.s["gives"].values() if g["state"] == "open" and g["order"] in ids], "told": {}}
    def _a_sell(s, e, by, a):
        """Sold at a desk for cash. digests: of the codes that were printed or shown there. A place somebody else had by then is refused, and the desk is told."""
        v, x, w = a; r = e.hold(v, x, e.s["passes"][w["pass"]]["customer"] if w.get("pass") else s._keep(e.people.m, w["customer"]), {"key": f"desk|{w['key']}", "source": "front_desk", "adult": w.get("adult") is True, "needs_chair": w.get("needs_chair") is True, "kids": w.get("kids") or 0, "seniors": w.get("seniors") or 0, "snacks": w.get("snacks") or {}, **({"pass": str(w["pass"])} if w.get("pass") else {}), **({"seats": w["seats"]} if w.get("seats") else {"n": w.get("n", 1)})})
        if not r["ok"]: return r
        o = e.order(r["id"]); s.acct(o)["way"] = "cash"
        if o["state"] == "held":
            if o["total"]: s.acct(o)["paid"].append({"amount": o["total"], "ref": f"{CASH}{o['id']}"})
            e.book(o["id"]); l = [str(d) for d in w.get("digests") or [] if len(str(d)) == 64]
            if len(l) == len(o["tickets"]): e.codes_of(o["id"], l)
        return {"ok": True, "id": o["id"]}

    def _a_pass(s, e, by, a):
        """A pass sold at a desk for cash. A season's place somebody else had by then is refused, and the desk is told."""
        i, w = a; r = e.buy(i, s._keep(e.people.m, w["customer"]), {"key": f"desk|{w['key']}", "source": "front_desk", "adult": True, "needs_chair": True, **({"seat": w["seat"]} if w.get("seat") else {})})
        if not r["ok"]: return r
        p = e.s["passes"][r["id"]]; s.acct(p)["way"] = "cash"
        if p["state"] == "held": s.acct(p)["paid"].append({"amount": p["total"], "ref": f"{CASH}{p['id']}"}); e.book_pass(p["id"])
        return {"ok": True, "id": p["id"]}

    # ---- LynkAssist and booking for work
    def find(s, svc, ask, now=None):
        """What is on that day, for LynkAssist: the lowest full price for so many people. The order is the name's."""
        out = []
        for b in s.shelf(now):
            if not b[svc]: continue
            e = s.engine(b["business"])
            for v in s._on(e):
                if v["kind"] != svc or v["opens"] > s.t or date_of(v["at"], s.zone(b["business"])) != ask["date"]: continue
                l = [e.price(v["id"], x, ask["guests"]) for x in v["sections"] if (x["kind"] == "chair") == ("wheelchair" in ask["needs"]) and e.free(v["id"], x["id"]) >= ask["guests"]]
                if l and ask["guests"] <= v["limit"]: out.append({"listing": f"{b['business']}/{v['id']}", "name": v["name"], "date": ask["date"], "total": min(l), "currency": s.cur(b["business"])})
        return out
    def view(s, pub):
        r = s.pub.get(pub)
        if r is None: return None
        m = r["m"]; e = s.engine(m); o = s.rec(e, r["id"])
        if "visits" in o: return {"m": m, "customer": o["customer"], "state": {"held": "held", "off": "cancelled", "booked": "confirmed"}[o["state"]], "total": o["total"], "fee": 0, "currency": s.cur(m), "from": e.event(o["events"][0])["at"] if o["events"] else o["ends"], "until": o["until"] if o["state"] == "held" else None, "kind": o["kind"], "what": o["name"], "zone": s.zone(m), "keep": lambda who: None, "stop": lambda who, now: s.call(who, m, "pass_back", {"order": pub}, now)}
        v = e.event(o["event"]); st = {"held": "held", "off": "cancelled", "booked": "checked_in" if any(e.ticket(k)["state"] in SOLD[1:] for k in o["tickets"]) else "confirmed"}[o["state"]]
        return {"m": m, "customer": o["customer"], "state": st, "total": o["total"], "fee": 0, "currency": s.cur(m), "from": v["at"], "until": o["until"] if st == "held" else None, "kind": v["kind"], "what": v["name"], "zone": s.zone(m), "keep": lambda who: None, "stop": lambda who, now: s.call(who, m, "cancel", {"order": pub}, now)}
