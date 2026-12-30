"""Buses, trains and boats in the cloud (section 8; blueprint 64.12.12): the one place where a seat on a line is held, sold, changed and shown to a door, for every phone and every desk of
every company, on core/lines.py.

- A page only asks; what the cloud answers counts. A seat is sold for a stretch once. A desk without internet goes on by itself and sends its acts later (`acts`), each counted once, with the
  names its tickets already have. A sale whose seat went meanwhile is kept: that person chooses the next trip or the money back.
- Paid is only the licensed partner's answer (`paid`, or LynkCart's link), or cash a desk took. Money back stays owed until the partner's `refunded`.
- A traveller's name is kept in the vault and the row has only its reference; a ticket's code is kept as a digest and shown again only as a new one, when the older stops. No event carries a
  name, a code, a nation or a seat. A customer's page never sees who has a seat, only which stretch is taken.
- One order is one booking for the log (the events of contract version 14, kind transport), the books (services/booking_office.py) and the reminders (services/booking_automations.py)."""
import hashlib
import time
import unicodedata

from contract.tools.validate_contract import uuid4, uuid7
from core.bookings import DAY, date_of, no
from core.lines import ADDS, KINDS, L as REG, RULES, RAIL, Lines
from services.bookings import CART, CASH, GIVEN, People, _ts
from services.improvements import Table
from services.line_trips import LineTrips

BLOCK, SHOWN_DAYS, KEPT_DAYS, BACK_DAYS, SVCS, CARDS = 1_000_000, 60, 3, 14, ("bus", "train", "ferry"), ("student", "resident")
WAY_MOST, CHANGE_S, WAIT_S, HOLD_S = 3, REG["rail"]["change_min"] * 60, 8 * 3600, RULES["hold"]["pay_s"]             # a journey: at most three parts, minutes to change, hours to wait
SOURCE = {"agent": "partner"}
META = ("n", "linked", "resume", "quiet", "told", "odd", *RAIL)


class LiveLines:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db; s.rows, s.meta, s.pub, s.done, s.desks = Table(db, "ln_rows"), Table(db, "ln_meta"), Table(db, "ln_public"), Table(db, "ln_acts"), Table(db, "ln_desks"); s.ways = Table(db, "ln_ways"); s.over = {"ways": s._ways, "way_hold": s._way_hold, "way_next": s._way_next, "way_drop": s._way_drop, "way_cancel": s._way_cancel}; s.live, s.t = {}, 0; s.code = platform.bookings.code
        links, auto = platform.booking_links, platform.booking_auto; paid, fee, options = links.paid_in_full, auto.fee, auto.options
        links.paid_in_full = lambda m, i: s._all_paid(m, i) if s.pub.get(i) else paid(m, i)
        auto.fee = lambda m, i: s._fee(m, i) if s.pub.get(i) else fee(m, i)
        auto.options = lambda m, i, after: [] if s.pub.get(i) else options(m, i, after)                    # another trip is the company's to offer, never moved by itself
        s.ops = {"look": s._look, "mine": s._mine, "hold": s._hold, "pay": s._pay, "let_go": s._let_go, "codes": s._codes, "cancel": s._cancel, "say": s._say, "bag": s._bag, "meal": s._meal, "give": s._give, "help": s._help, "desk": s._desk, "acts": s._acts, "number": s._number, "pass_buy": s._pass_buy, "pass_pay": s._pass_pay, "pass_use": s._pass_use, "pass_off": s._pass_off}
        act = lambda op: lambda e, by, a: getattr(e, op)(*a, by)                                             # the engine itself asks who may do it
        s.does = {**{op: act(op) for op in ("add_route", "add_vehicle", "add_trip", "set_fares", "set_pass", "set_joined", "set_offer", "set_deck", "set_cars", "put_car", "measure", "set_cabins", "set_night", "put_bed", "put_meal", "no_meal", "refit", "late", "reseat", "cancel_trip", "set_costs", "add_bag", "claim", "claim_yes", "left_out", "other_stop", "platform", "set_help", "delay")},
                  "swap": lambda e, by, a: e.swap(a[0], a[1], by, a[2]), "close_stop": act("close_stop"), "hand": lambda e, by, a: e.hand(a[0], a[1], by, a[2]), "cancel": lambda e, by, a: e.cancel(a[0], "operator", by), "rescue": lambda e, by, a: e.rescue(a[0], a[1], a[2], by), "look": s._a_look, "help_for": lambda e, by, a: e.help_for(a[0]), "sell": s._a_sell}
        s.trips = LineTrips(s)

    # ---- kept and written
    def engine(s, m):
        e = s.live.get(m)
        if e is None:
            x = dict(s.meta.get(m) or {}); st = {"n": 0, "linked": {}, "resume": {}, "quiet": [], "told": {}, "odd": [], **{k: {} for k in RAIL}, **x, **{k: {} for k in KINDS}}
            for key, r in s.rows.items():
                own, kind, i = key.split("|", 2)
                if own == m: st[kind][i] = dict(r)
            for k in KINDS: st[k] = dict(sorted(st[k].items(), key=lambda y: int(y[0][2:])))
            e = s.live[m] = Lines(People(s.p, m), lambda: s.t, s.code, lambda c: c[1:] if c.startswith(GIVEN) else hashlib.sha256(f"{m}|{c}".encode()).hexdigest(), st)
        return e

    def _done(s, m, e):
        s._books(m, e, {i for k, i in e.touched if k == "passes"})
        news = [i for k, i in e.touched if k == "orders"] + [e.ticket(i)["order"] for k, i in e.touched if k == "tickets"]
        for i in sorted(set(news), key=lambda i: int(i[2:])):
            o = e.order(i); told = o.setdefault("told", {"id": uuid7(), "state": "", "paid": 0, "back": 0, "in": False, "top": 0})
            if not s.pub.get(told["id"]): s.pub.put(told["id"], {"m": m, "id": i})
            s._tell(m, e, o, told); e.touched.add(("orders", i))
        for k, i in e.touched:
            r = e.s[k].get(i)
            if r is None: s.rows.pop(f"{m}|{k}|{i}")
            else: s.rows.put(f"{m}|{k}|{i}", r)
        e.touched.clear(); e.made = []; s.meta.put(m, {k: e.s[k] for k in META})

    def _tell(s, m, e, o, told):
        """What the log hears of an order: booked, paid, on board, cancelled, given back. Each once."""
        l, O, ev = [e.ticket(k) for k in o["tickets"]], s.p.booking_office, lambda t, **x: s.p.cloud.event(m, t, {"booking_id": told["id"], **x}, now=s.t)
        if o["state"] == "confirmed" and not told["state"]:
            told["state"], t = "confirmed", l[0]; trip = e.trip(t["trip"]); r = e.route(trip)
            ev("BookingConfirmed", kind="transport", place_id=r["public"], starts_at=_ts(e.at(t["trip"], t["from"])), minutes=r["stops"][t["to"]]["min"] - r["stops"][t["from"]]["min"], guests=len(o["tickets"]), source=SOURCE.get(o["source"], o["source"]), total=o["total"], currency=o["currency"])
            if s._person(o["customer"]): s.p.booking_auto.bind(o["customer"], m, told["id"]); s.p.notifier.notify("booking_confirmed", o["customer"], f"booked:{told['id']}", s.t, business=m, record=told["id"])
        if not told["state"]: return                                       # nothing was booked: what was paid is owed back in full, and the books never knew a booking
        for x in o["paid"][told["paid"]:]:
            told["paid"] += 1; had = sum(p["amount"] for p in o["paid"][:told["paid"]])
            if x["ref"].startswith(CASH): O.taken(m, told["id"], x["amount"], "1000")
            elif x["ref"].startswith("gift:"): O.taken(m, told["id"], x["amount"], "2200")
            elif not x["ref"].startswith(CART): ev("BookingPaid", part="full" if had >= o["total"] and told["paid"] == 1 else "balance", amount=x["amount"], currency=o["currency"], provider_reference=x["ref"])
        live = [t for t in l if t["state"] in ("live", "boarded")]
        if not told["in"] and any(t["state"] == "boarded" for t in live): told["in"] = True; O.owing(m, told["id"], o["owed_back"]); ev("BookingCheckedIn")
        if not live and told["state"] == "confirmed":
            told["state"] = "cancelled"
            if not told["in"]: ev("BookingCancelled", by="customer" if o.get("off_by") == "customer" else "business", fee=min(e.due(o), e.paid_in(o)), currency=o["currency"])
            if o.get("trip_of") and o.get("off_by") != "customer": s.trips.off(o["trip_of"])
        for x in o["back"][told["back"]:]:
            told["back"] += 1
            if x["ref"].startswith(CASH): O.back(m, told["id"], x["amount"], "1000")
            elif x["ref"].startswith("gift:"): O.back(m, told["id"], x["amount"], "2200")
            else: ev("BookingRefunded", amount=x["amount"], currency=o["currency"], provider_reference=x["ref"])

    def _books(s, m, e, ids):
        """A pass is received in advance and is income trip by trip, when the trip has left; what goes back for unused trips was never income."""
        O = s.p.booking_office
        for i in ids:
            p = e.s["passes"].get(i)
            if not p or not p["paid"]: continue
            if "earned" not in p: p["earned"] = 0; O.pass_money(m, sold=p["price"])
            now = p["price"] * sum(1 for u in p["uses"] if (t := e.trip(u["trip"]))["state"] != "cancelled" and t["start"] <= s.t) // p["trips"]
            if now != p["earned"]: O.pass_money(m, earned=now - p["earned"]); p["earned"] = now; e.touched.add(("passes", i))

    # ---- the ways in
    def call(s, person, m, op, a=None, now=None):
        """person: from the signed-in session, never from the page. m: the company; "" for what no single company answers."""
        s.t = int(time.time() if now is None else now); a = a or {}
        if not person or not isinstance(a, dict): return no("none")
        if op == "shelf": return {"ok": True, "rows": s.shelf(a.get("svc"), s.t, True)}
        if not m and (r := s.p.booking_person.call(person, op, a, s.t)) is not None: return r
        if op in s.over:
            try: return s.over[op](person, a)
            except (KeyError, TypeError, ValueError, AttributeError, IndexError): s.live.clear(); return no("none")
        f = s.ops.get(op)
        if f is None or not m: return no("none")
        e = s.engine(m)
        try: r = f(e, m, person, a)
        except (KeyError, TypeError, ValueError, AttributeError, IndexError): s.live.pop(m, None); return no("none")               # nothing is half done
        s._done(m, e); return r

    def said_decided(s, m, key, hide, now):
        """LynkOmni's own staff alone, through services/bookings.py said_decided."""
        s.t = now; e = s.engine(m); i = s.trips.decided(e, m, key, hide)
        if i: s._done(m, e)
        return bool(i)
    def paid(s, order, amount, reference, now=None):
        """The provider's own answer, written by the cloud alone; the same answer twice changes nothing."""
        return s._cloud(order, now, lambda e, i: e.paid(i, amount, reference))
    def refunded(s, order, amount, reference, now=None): return s._cloud(order, now, lambda e, i: e.refunded(i, amount, reference))
    def _cloud(s, order, now, f):
        r = s.pub.get(order)
        if r is None: return no("no_order")
        s.t = int(time.time() if now is None else now); e = s.engine(r["m"]); out = f(s.Pass(s, r["m"], e) if r["id"].startswith("pa") else e, r["id"]); s._done(r["m"], e)
        if not r["id"].startswith("pa") and (w := s.ways.get(e.order(r["id"]).get("way") or "")): s._way_paid(w)
        return {k: v for k, v in out.items() if k not in ("codes", "id")}
    def _all_paid(s, m, order):
        x = s.p.booking_links.state(m, order); s.paid(order, x["amount"], CART + x["link"], s.t or None)

    def tick(s, now=None):
        """The clock: places nobody paid for in time are free again."""
        out = []; s.t = int(time.time() if now is None else now)
        for w in [w for _, w in s.ways.items() if w["state"] == "held"]: s._way_look(w)
        s.trips.tick()
        for m, _ in list(s.meta.items()):
            s.t = int(time.time() if now is None else now); e = s.engine(m); l = e.sweep()
            for i, p in list(e.s["passes"].items()):
                if p["paid"]:
                    if p.get("earned", 0) < p["price"] * len(p["uses"]) // p["trips"]: e.touched.add(("passes", i))              # a trip may have left meanwhile
                elif p["until"] <= s.t: s.p.booking_links.drop(m, p["told"], "clock", s.t); s.pub.pop(p["told"]); del e.s["passes"][i]; e.touched.add(("passes", i))      # asked for and never paid
            s._done(m, e)
            if l: out.append({"business": m, "released": [e.order(i)["told"]["id"] for i in l]})
        return out

    def owed(s, m):
        """What a company owes its travellers: money back, and what its own rule promises on top when it changed their trip."""
        return [{"booking": o["told"]["id"], "amount": o["owed_back"], "on_top": o["told"]["top"], "currency": o["currency"]} for o in s.engine(m).s["orders"].values() if o["owed_back"] or o["told"]["top"]] + [{"booking": p["told"], "amount": s._pass_owes(p), "on_top": 0, "currency": p["currency"]} for p in s.engine(m).s["passes"].values() if s._pass_owes(p)]

    def _fee(s, m, order):
        e = s.engine(m); o = e.order(s.pub[order]["id"]); return 0 if o["free_until"] is not None and s.t <= o["free_until"] else sum((x * o["late_bp"] + 5000) // 10000 for t in map(e.ticket, o["tickets"]) if t["state"] == "live" for x in (t["price"], *((t.get(k) or {}).get("price", 0) for k in ADDS)))

    # ---- names
    def _person(s, who): return not who.startswith("pii_") and "#" not in who
    def _keep(s, m, name):
        name = str(name).strip()[:120]
        if not name: raise ValueError("a ticket needs a name")
        return s.p.vault.put(f"line|{m}", "traveller_name", name)
    def _name(s, who):
        if who.startswith("pii_"): return s.p.vault.get(who) or ""
        person, _, n = who.partition("#"); return f"{s.p.bookings.name(person)}{f' ({n})' if n else ''}"

    # ---- what a customer sees
    def shelf(s, svc=None, now=None, more=False):
        """Every line of every company whose identity check is done, by the company's name: nobody is put first. more: also lines of other kinds that are sold together with others, for a journey with a change."""
        s.t = int(time.time() if now is None else now); out = []
        for m, _ in s.meta.items():
            e, b = s.engine(m), s.p.business.db.execute("select name, username, practice from biz where lynkoid=?", (m,)).fetchone()
            if not b or b[2] or not s.p.account.identity_confirmed(m): continue
            on = {t["route"] for t in e.s["trips"].values() if t["state"] == "planned" and e.end(t) > s.t}
            out += [{"business": m, "name": b[0], "handle": b[1] or "", "route": r["id"], "line": r["name"], "svc": r["svc"], "stops": [x["name"] for x in r["stops"]]} for r in e.s["routes"].values() if r["id"] in on and (svc in (None, "", r["svc"]) or (more and r["rules"].get("joined") is True))]
        return sorted(out, key=lambda x: (x["name"].casefold(), x["line"].casefold(), x["route"]))

    def stops(s, svc, now=None):
        """The names of all stops people can travel between now, once each."""
        return sorted({n for r in s.shelf(svc, now) for n in r["stops"]}, key=str.casefold)

    def find(s, svc, start, to, date, guests=1, now=None):
        """Trips of a day between two stops with enough free seats, and the full price for that many adults: for LynkAssist. The order is the time they leave; nobody is put first."""
        same, out = (lambda a, b: unicodedata.normalize("NFC", a).strip().casefold() == unicodedata.normalize("NFC", b).strip().casefold()), []
        for r in s.shelf(svc, now):
            e = s.engine(r["business"]); e.sweep(); R = e.s["routes"][r["route"]]; a, z = (next((i for i, x in enumerate(R["stops"]) if same(x["name"], n)), None) for n in (start, to))
            if a is None or z is None or a >= z or R["papers"]: continue                                      # with papers to check the person books on the page, where they are asked for
            for t in e.s["trips"].values():
                leaves = e.at(t["id"], a, True)
                if t["route"] != r["route"] or t["state"] != "planned" or leaves <= s.t or a in t["closed"] or z in t["closed"] or date_of(e.at(t["id"], a), R["stops"][a]["zone"]) != date: continue
                free = e.free(t["id"], a, z, {"age": 30})[:guests]
                if len(free) < guests: continue
                out.append({"listing": f"{r['business']}/{t['id']}", "name": r["name"], "what": r["line"], "from": R["stops"][a]["name"], "to": R["stops"][z]["name"], "date": date, "leaves": _ts(leaves), "arrives": _ts(e.at(t["id"], z, True)), "total": sum(e.price(t["id"], a, z, {"age": 30}, x["add"])["total"] for x in free), "currency": R["currency"]})
        return sorted(out, key=lambda x: (x["leaves"], x["name"].casefold(), x["listing"]))

    def _look(s, e, m, who, a):
        """Lines, vehicles and coming trips, and which stretch of which seat is taken: never by whom. A discount code is never here, only the cards anybody may show."""
        e.sweep(); own = e.by_customer.get(who, []); mine, been = {o["id"] for o in own}, {e.ticket(k)["trip"] for o in own for k in o["tickets"]}
        trips = [t for t in e.s["trips"].values() if t["id"] in been or (t["state"] == "planned" and s.t < e.end(t) + t["late_s"] and t["start"] < s.t + SHOWN_DAYS * DAY)]
        rules = lambda r: {**r, "codes": {k: v for k, v in r["codes"].items() if k in CARDS}}
        return {"ok": True, "now": s.t, "photos": s.p.booking_photos.shown(m), "stars": s.trips.stars(e), "said": s.trips.open_words(e, m), "platforms": {k: v for k, v in e.s["platforms"].items() if k.split("|")[0] in {t["id"] for t in trips}}, "routes": [{**{k: v for k, v in r.items() if k != "public"}, "rules": rules(r["rules"])} for r in e.s["routes"].values()], "vehicles": [{k: v[k] for k in ("id", "name", "seats", "lift", "hold_kg", "deck", "cabins") if k in v} for v in e.s["vehicles"].values()],
                "trips": [{k: t[k] for k in ("id", "route", "vehicle", "start", "state", "closed", "late_s", "number") if k in t} for t in trips],
                "beds": {t["id"]: l for t in trips if (l := [{"ref": "", "kind": x["kind"], "n": x["n"]} for x in e.parties(t["id"]) if x["ref"] not in mine])},
                "decks": {t["id"]: l for t in trips if (l := [{"from": x["from"], "to": x["to"], "cm": x["car"]["cm"], "kg": x["car"]["kg"]} for x in e.by_trip.get(t["id"], []) if e._on_deck(x) and e.order(x["order"])["state"] != "released" and x["order"] not in mine])},
                "taken": {t["id"]: {seat: [[x["from"], x["to"]] for x in l if x["order"] not in mine] for seat, l in e.on.get(t["id"], {}).items() if any(x["order"] not in mine for x in l)} for t in trips}}

    def _own(s, e, m, who, a):
        r = s.pub.get(str(a["order"])); o = e.order(r["id"]) if r and r["m"] == m else None
        if o is None or o["customer"] != who: raise KeyError("no such order")
        return o
    def _mine(s, e, m, who, a):
        e.sweep(); e.follow(); out = []
        for o in e.by_customer.get(who, []):
            l = [e.ticket(k) for k in o["tickets"]]
            if o["state"] == "released" and not o["owed_back"] or max(e.end(e.trip(t["trip"])) for t in l) < s.t - 400 * DAY: continue
            out.append(s._card(e, o, l))
        return {"ok": True, "orders": out, "passes": [s._pass_card(e, p) for p in e.s["passes"].values() if p["holder"] == who and (not p["gone"] or s._pass_owes(p) or p["gone"] > s.t - 30 * DAY)]}
    def _card(s, e, o, l):
        money = lambda x: [{"amount": p["amount"], "ref": f"gift:{n}" if p["ref"].startswith("gift:") else str(n)} for n, p in enumerate(x)]
        ids = {t["id"] for t in l}; me = lambda w: w if "#" in w else "" if w == o["customer"] else w
        return {**{k: o[k] for k in ("company", "source", "tickets", "total", "currency", "rule", "free_until", "late_bp", "state", "until", "made", "owed_back", "extra")}, "id": o["told"]["id"], "pass": bool(o.get("pass")), "paid": money(o["paid"]), "back": money(o["back"]), "tickets": [{**{k: v for k, v in t.items() if k not in ("digest", "seen_by", "order", "who")}, "who": me(t["who"]), **({"given": s.p.vault.get(t["given"]) or ""} if t.get("given") else {})} for t in l],
                "bags": [{k: b[k] for k in ("id", "tag", "ticket", "kind", "kg", "price", "steps")} | {"steps": [{"step": x["step"], "place": x["place"], "t": x["t"]} for x in b["steps"]]} for b in e.s["bags"].values() if b["ticket"] in ids], "way": o.get("way") or "", "kind": o.get("kind") or "", "kind_bp": o.get("kind_bp", 0), "trip_of": o.get("trip_of") or "", "review": s.trips.said(o), "waits": bool(o.get("waits")), "told": {t: e.s["told"][t] for t in ids if t in e.s["told"]}, "claims": {t: e.s["claims"][t] for t in ids if t in e.s["claims"]}, "helps": {t: e.s["helps"][t] for t in ids if t in e.s["helps"]}}

    # ---- the traveller's steps
    def _hold(s, e, m, who, a):
        """key: the page's own word for this try, so that a press sent twice after a bad connection holds one place. The person is the first traveller; the others are only numbers."""
        people = [{**{k: p[k] for k in ("age", "lap", "woman", "chair", "seat", "nation", "papers") if p.get(k) is not None}, "who": who if not n else f"{who}#{n + 1}"} for n, p in enumerate(a["people"])]
        car, key = a.get("car"), f"{who}|{str(a['key'])[:60]}"
        if car is not None:                                                        # the place on deck is looked at first, so that nobody holds seats without their vehicle
            e.sweep(); why = None if key in e.keys else e.car_why(str(a["trip"]), a["from"], a["to"], str(car["kind"]), car["cm"])
            if why: return no(why)
        bed = a.get("bed")
        if bed is not None and key not in e.keys:
            e.sweep(); why = e.bed_why(str(a["trip"]), str(bed), sum(1 for p in people if not p.get("lap")))
            if why: return no(why)
        source = a.get("source") if a.get("source") in ("lynkbooking", "own_link") else "lynkbooking"
        r = e.hold(str(a["trip"]), a["from"], a["to"], people, who, key, source, None, str(a.get("code") or ""), None, str(a.get("kind") or ""))
        if r["ok"] and car is not None:
            l = [e.ticket(k) for k in e.order(r["id"])["tickets"]]
            if not any(t.get("car") for t in l):
                c = e.put_car(next(t["id"] for t in l if t["seat"]), str(car["kind"]), car["cm"], m)
                if not c["ok"]: e.let_go(r["id"]); s._done(m, e); return no(c["why"])
        if r["ok"] and bed is not None and not any(e.ticket(k).get("bed") for k in e.order(r["id"])["tickets"]):
            c = e.put_bed(r["id"], str(bed), m)
            if not c["ok"]: e.let_go(r["id"]); s._done(m, e); return no(c["why"])
        if r["ok"]: r = {**r, "total": e.order(r["id"])["total"]}
        s._done(m, e)
        return {"ok": True, "order": e.order(r["id"])["told"]["id"], "total": r["total"], "until": e.order(r["id"])["until"]} if r["ok"] else {k: v for k, v in r.items() if k != "who"}
    def _pay(s, e, m, who, a):
        """What is due now, paid on LynkCart's own page. Only the provider's answer gives tickets."""
        e.sweep(); o = s._own(e, m, who, a); due = e.due(o) - e.paid_in(o) + sum(b["amount"] for b in o["back"]); K, pub = s.p.booking_links, o["told"]["id"]
        if o["state"] == "released": return no("hold_over")
        if o.get("trip_of") and o.get("waits"): return no("state")                         # a way of a journey is paid with the journey (services/line_trips.py)
        if due <= 0: return no("nothing_due") if o["state"] == "confirmed" or o.get("waits") else {**s._free(e, m, o), "order": pub}
        until = o["until"] if o["state"] == "held" else max(e.at(t["trip"], t["from"], True) for t in map(e.ticket, o["tickets"]))
        if not K.drop(m, pub, who, s.t): return no("state")
        try: got = K.make(m, pub, due, until, who, now=s.t)
        except (ValueError, KeyError): return no("cannot_pay")
        return {"ok": True, "order": pub, "pay": got["code"], "amount": due, "until": until}
    def _free(s, e, m, o): e._confirm(o); return {"ok": True}                            # nothing to pay, such as a baby's own trip
    def _let_go(s, e, m, who, a): return e.let_go(s._own(e, m, who, a)["id"])
    def _codes(s, e, m, who, a):
        """The codes of the person's own tickets for the phone they hold now. Each time they are new, and the ones before stop: a picture of an old ticket opens nothing."""
        o = s._own(e, m, who, a); return {"ok": True, "codes": {k: e.new_code(t) for k in o["tickets"] if (t := e.ticket(k))["state"] == "live" and not t.get("given")}} if o["state"] == "confirmed" else no("state")
    def _cancel(s, e, m, who, a):
        o = s._own(e, m, who, a); l = [k for k in o["tickets"] if e.ticket(k)["state"] == "live" and a.get("ticket") in (None, k)]; r = no("state"); o["off_by"] = "customer"
        for k in l: r = e.cancel(k, "customer", who); e.s["told"].pop(k, None)
        return {"ok": True, "owed_back": o["owed_back"]} if r["ok"] else r
    def _say(s, e, m, who, a):
        """One answer for everyone of the booking when the company changed their trip: what was offered, or the money back. What the company's rule promises on top is owed either way when
        there was no place for them."""
        o, desk, done, T = s._own(e, m, who, a), m, False, e.s["told"]
        for k in list(o["tickets"]):
            d = T.get(k)
            if not d or d["kind"] in ("moved", "car", "less") or e.ticket(k)["state"] not in ("live", "boarded"): continue
            r = e.left_out(k, "next" if a["yes"] else "back", desk) if d["kind"] == "left" else e.other_stop(k, d["other"] if a["yes"] else None, desk)
            if not r["ok"]: continue
            done = True; T.pop(k); o["told"]["top"] += r.get("on_top", 0)
            if r.get("car_off") or r.get("less"): T[r["id"]] = {"kind": "car" if r.get("car_off") else "less"}
        return {"ok": True, "owed_back": o["owed_back"]} if done else no("full")
    def _bag(s, e, m, who, a):
        o = s._own(e, m, who, a); k = str(a["ticket"])
        if k not in o["tickets"]: return no("state")
        r = e.add_bag(k, str(a["kind"]), a["kg"], m); return {"ok": True, "price": r["price"], "tag": r["tag"]} if r["ok"] else r

    def _give(s, e, m, who, a):
        """A ticket for somebody else: only their name, kept in the vault. The person sends them the new code; their own has stopped. An empty name takes it back."""
        o, k, w = s._own(e, m, who, a), str(a["ticket"]), str(a.get("name") or "").strip(); t = e.ticket(k) if k in o["tickets"] else None
        if t is None or len(w) > 80: return no("name" if t else "state")
        had = t.get("given"); ref = s.p.vault.put(f"line|{m}", "traveller_name", w) if w else ""; r = e.give(k, ref, who)
        if not r["ok"]:
            if ref: s.p.vault.delete(ref)
            return r
        if had: s.p.vault.delete(had)
        return {"ok": True, "code": r["code"], "given": w}
    def _meal(s, e, m, who, a): return e.put_meal(s._own(e, m, who, a)["id"], who)
    def _help(s, e, m, who, a):
        o = s._own(e, m, who, a); l = [k for k in o["tickets"] if e.ticket(k)["chair"] and e.ticket(k)["state"] == "live"]; return e.help_for(l[0]) if l else no("state")

    # ---- one journey with several companies: each is paid for its own part, and no part is booked before every part is paid
    def _part(s, x): e = s.engine(x["m"]); return e, e.order(s.pub[x["order"]]["id"])
    def _open(s, m, r, alone):
        """May this line be part of a journey: the company said yes to other companies, or it is all its own."""
        b = s.p.business.db.execute("select practice from biz where lynkoid=?", (m,)).fetchone(); return bool(b) and not b[0] and s.p.account.identity_confirmed(m) and (alone or r["rules"].get("joined") is True)
    def _way_hold(s, who, a):
        """legs: business, trip, from and to, in their order. Either every part has its seats, or none."""
        legs, key = a["legs"], f"{who}|{str(a['key'])[:60]}"; had = next((w for _, w in s.ways.items() if w["key"] == key), None)
        if had: return {"ok": True, "way": had["id"]}
        if not isinstance(legs, list) or not 2 <= len(legs) <= WAY_MOST: return no("stops")
        same, alone, last = (lambda x: unicodedata.normalize("NFC", x).strip().casefold()), len({x["business"] for x in legs}) == 1, None
        for x in legs:
            e = s.engine(x["business"]); t = e.trip(str(x["trip"])); r = e.route(t)
            if any(isinstance(x[k], bool) or not isinstance(x[k], int) for k in ("from", "to")) or not 0 <= x["from"] < x["to"] < len(r["stops"]): return no("stops")
            if t["state"] != "planned" or not s._open(x["business"], r, alone): return no("no_trip")
            if last and (last[0] != same(r["stops"][x["from"]]["name"]) or not CHANGE_S <= e.at(t["id"], x["from"], True) - last[1] <= WAIT_S): return no("change")
            last = (same(r["stops"][x["to"]]["name"]), e.at(t["id"], x["to"], True))
        w = {"id": uuid7(), "who": who, "key": key, "made": s.t, "state": "held", "legs": [], "told": []}
        for i, x in enumerate(legs):
            e = s.engine(x["business"]); r = s._hold(e, x["business"], who, {"trip": x["trip"], "from": x["from"], "to": x["to"], "people": [{k: v for k, v in p.items() if k != "seat"} for p in a["people"]], "key": f"{a['key']}:{i}"})
            if not r["ok"]:
                for y in w["legs"]: e, o = s._part(y); e.let_go(o["id"]); s._done(y["m"], e)
                return {**r, "leg": i}
            o = e.order(s.pub[r["order"]]["id"]); o["waits"], o["way"] = True, w["id"]; e._t("orders", o["id"]); s._done(x["business"], e); w["legs"].append({"m": x["business"], "order": r["order"]})
        s.ways.put(w["id"], w); return {"ok": True, "way": w["id"]}
    def _way_paid(s, w):
        """A part was paid. The others are kept a while longer; when every part is paid, all are booked together."""
        if w["state"] != "held": return
        l = [s._part(x) for x in w["legs"]]
        if any(o["state"] != "held" for _, o in l): return s._way_look(w)
        full = all(e.paid_in(o) >= o["total"] for e, o in l)
        for x, (e, o) in zip(w["legs"], l):
            if full: e.goes(o["id"])
            else: o["until"] = s.t + HOLD_S; e._t("orders", o["id"])
            s._done(x["m"], e)
        if full: w["state"] = "confirmed"; s.ways.put(w["id"], w)
    def _way_look(s, w):
        """One part that was not paid in time ends them all; what was paid for another part is owed back in full."""
        if w["state"] != "held": return
        for x in w["legs"]: e = s.engine(x["m"]); e.sweep(); s._done(x["m"], e)
        l = [s._part(x) for x in w["legs"]]
        if all(o["state"] == "held" for _, o in l): return
        for x, (e, o) in zip(w["legs"], l): e.let_go(o["id"]); s._done(x["m"], e)
        w["state"] = "off"; s.ways.put(w["id"], w)
    def _way_wrong(s, w):
        """What does not work any more on a booked journey: `failed`, a part its own company took away, or `late`, a part that comes too late for the next one; with the next trip that can still be reached."""
        if w["state"] != "confirmed": return None
        live = []
        for i, x in enumerate(w["legs"]):
            e, o = s._part(x); l = [t for t in map(e.ticket, o["tickets"]) if e._live(t)]; live.append((e, o, l))
        for i, (_, o, l) in enumerate(live):                                      # its own company took one part away, and others are still to come
            if not l and o.get("off_by") != "customer" and any(t["state"] == "live" for j, (_, _, x) in enumerate(live) if j != i for t in x): return {"kind": "failed", "leg": i, "next": None}
        for i in range(len(live) - 1):
            (e, _, a), (f, _, b) = live[i], live[i + 1]
            if not a or not b or b[0]["state"] != "live": continue
            there = e.at(a[0]["trip"], a[0]["to"], True)
            if there + CHANGE_S > f.at(b[0]["trip"], b[0]["from"], True): n = next(iter(f.next(b[0], there + CHANGE_S, False, sum(1 for t in b if t["seat"]))), None); return {"kind": "late", "leg": i, "next": n}
        return None
    def _ways(s, who, a):
        out = []
        for _, w in s.ways.items():
            if w["who"] != who or w["made"] < s.t - 400 * DAY: continue
            s._way_look(w); x = s._way_wrong(w); out.append({"id": w["id"], "state": w["state"], "legs": [{"business": y["m"], "order": y["order"]} for y in w["legs"]], "wrong": x and {**x, "next": x["next"] and x["next"]["trip"]}})
        return {"ok": True, "ways": out}
    def _own_way(s, who, a):
        w = s.ways.get(str(a["way"]))
        if w is None or w["who"] != who: raise KeyError("no such journey")
        return w
    def _way_next(s, who, a):
        """The first company was late: everybody gets a free seat on the second company's next trip."""
        w = s._own_way(who, a); x = s._way_wrong(w)
        if not x or x["kind"] != "late": return no("state")
        if not x["next"]: return no("full")
        y = w["legs"][x["leg"] + 1]; e, o = s._part(y)
        for t in [t for t in map(e.ticket, list(o["tickets"])) if t["state"] == "live"]:
            r = e.move_to(t["id"], x["next"], y["m"]); e.s["told"].pop(t["id"], None)
            if r["ok"]: e.s["told"][r["id"]] = {"kind": "car" if r.get("car_off") else "less" if r.get("less") else "moved"}
        w["told"] = []; s.ways.put(w["id"], w); s._done(y["m"], e); return {"ok": True}
    def _way_drop(s, who, a):
        """The rest of the journey makes no sense any more: each later company gives back what its own rule allows, and the company that failed owes what they keep."""
        w = s._own_way(who, a); x = s._way_wrong(w)
        if not x: return no("state")
        kept, back = 0, 0
        for y in [y for i, y in enumerate(w["legs"]) if i > x["leg"] or (x["kind"] == "failed" and i != x["leg"])]:
            e, o = s._part(y); had = o["owed_back"]
            for t in [t for t in map(e.ticket, o["tickets"]) if t["state"] == "live"]:
                r = e.cancel(t["id"], "customer", who)
                if r["ok"]: kept += r["fee"]; e.s["told"].pop(t["id"], None)
            o["off_by"] = "customer"; back += o["owed_back"] - had; s._done(y["m"], e)
        y = w["legs"][x["leg"]]; e, o = s._part(y); o["told"]["top"] += kept; e._t("orders", o["id"]); s._done(y["m"], e); return {"ok": True, "owed_back": back, "on_top": kept}
    def _way_cancel(s, who, a):
        """By the traveller: each part by its own company's rule."""
        w = s._own_way(who, a); done = []
        for y in w["legs"]: e, o = s._part(y); done.append(s._cancel(e, y["m"], who, {"order": y["order"]})["ok"] if o["state"] == "confirmed" else e.let_go(o["id"])["ok"]); s._done(y["m"], e)
        if w["state"] == "held": s._way_look(w)
        return {"ok": True} if any(done) else no("state")
    def _way_watch(s, wid, known=False):
        """Tells the traveller once when a journey does not fit together any more."""
        w = s.ways.get(wid); x = w and s._way_wrong(w)
        if not x or x["leg"] in w["told"]: return
        w["told"] = [*w["told"], x["leg"]]; s.ways.put(wid, w); y = w["legs"][x["leg"]]
        if not known: s.p.notifier.notify("booking_trip_changed", w["who"], f"way:{wid}:{x['leg']}:{s.t}", s.t, business=y["m"], record=y["order"], facts={"parts": 1})

    # ---- passes for many trips
    @staticmethod
    def _pass_owes(p): return max(0, (p["price"] * p["left"] // p["trips"] if p["gone"] else 0) + p["late_paid"] - sum(x["amount"] for x in p["back"]))
    def _pass_card(s, e, p):
        return {**{k: p[k] for k in ("company", "currency", "svc", "from", "to", "trips", "left", "price", "made")}, "id": p["told"], "paid": p["price"] if p["paid"] else 0, "owed": s._pass_owes(p), "back": sum(x["amount"] for x in p["back"]), "gone": bool(p["gone"]), "uses": [{"trip": u["trip"], "start": e.trip(u["trip"])["start"], "zone": e.route(e.trip(u["trip"]))["stops"][0]["zone"]} for u in p["uses"]]}
    def _own_pass(s, e, m, who, a):
        r = s.pub.get(str(a["pass"])); p = e.s["passes"].get(r["id"]) if r and r["m"] == m else None
        if p is None or p["holder"] != who: raise KeyError("no such pass")
        return p
    def _pass_buy(s, e, m, who, a):
        """Trips between two stops of one line of this company, both ways, for the price of fewer. The price is the one of the trip the person looks at, and it is worked out here."""
        key = f"{who}|{str(a['key'])[:60]}"; had = next((p for p in e.s["passes"].values() if p["key"] == key), None)
        if had: return {"ok": True, "pass": had["told"], "price": had["price"]}
        t = e.trip(str(a["trip"])); r, x, z = e.route(t), a["from"], a["to"]; rule = r["rules"].get("pass")
        if not rule or t["state"] != "planned" or e.at(t["id"], x, True) <= s.t: return no("no_trip")
        if isinstance(x, bool) or isinstance(z, bool) or not 0 <= x < z < len(r["stops"]): return no("stops")
        price = e.price(t["id"], x, z, {"age": 30}, 0)["total"] * rule["pays"]
        if price <= 0: return no("no_trip")
        i, pub = e._id("pa"), uuid7(); s.pub.put(pub, {"m": m, "id": i})
        e.s["passes"][i] = {"id": i, "holder": who, "trips": rule["trips"], "left": rule["trips"], "price": price, "uses": [], "over": [], "key": key, "told": pub, "company": r["company"], "svc": r["svc"], "currency": r["currency"], "from": r["stops"][x]["name"], "to": r["stops"][z]["name"], "made": s.t, "until": s.t + DAY, "paid": None, "late_paid": 0, "back": [], "gone": 0}
        e._t("passes", i); return {"ok": True, "pass": pub, "price": price}
    def _pass_pay(s, e, m, who, a):
        p, K = s._own_pass(e, m, who, a), s.p.booking_links
        if p["paid"] or p["gone"]: return no("nothing_due")
        if p["until"] <= s.t: return no("hold_over")
        if not K.drop(m, p["told"], who, s.t): return no("state")
        try: got = K.make(m, p["told"], p["price"], p["until"], who, now=s.t)
        except (ValueError, KeyError): return no("cannot_pay")
        return {"ok": True, "pass": p["told"], "pay": got["code"], "amount": p["price"]}
    def _pass_use(s, e, m, who, a):
        """One trip off the pass, for the person themselves, in an ordinary seat between the two stops of the pass. Nobody pays, so it is booked at once."""
        p, t = s._own_pass(e, m, who, a), e.trip(str(a["trip"])); r, key = e.route(t), f"{who}|{str(a['key'])[:60]}"
        if key in e.keys: return {"ok": True, "order": e.order(e.keys[key])["told"]["id"]}
        if not p["paid"] or p["gone"]: return no("not_valid")
        if {r["stops"][a["from"]]["name"], r["stops"][a["to"]]["name"]} != {p["from"], p["to"]} or r["currency"] != p["currency"]: return no("not_valid")
        if any(u["trip"] == t["id"] for u in p["uses"]): return no("already")
        if not p["left"]: return no("empty")
        free = e.free(t["id"], a["from"], a["to"], {"age": 30}); seat = next((y for y in free if y["no"] == a.get("seat")), None) if a.get("seat") else next((y for y in free if not y["add"]), None)
        if seat is None: return no("taken" if a.get("seat") else "full")
        if seat["add"]: return no("not_valid")
        h = e.hold(t["id"], a["from"], a["to"], [{"who": who, "age": 30, "seat": seat["no"], **{k: a[k] for k in ("nation", "papers") if a.get(k)}}], who, key, "lynkbooking")
        if not h["ok"]: return {k: v for k, v in h.items() if k != "who"}
        o = e.order(h["id"]); k = e.ticket(o["tickets"][0]); k["price"], k["worth"], o["total"], o["pass"] = 0, p["price"] // p["trips"], 0, p["id"]
        e.use_pass(p["id"], t["id"], who); e._confirm(o); s._done(m, e); return {"ok": True, "order": o["told"]["id"]}
    def _pass_off(s, e, m, who, a):
        """No more trips: the unused ones are owed back, each at what it cost on the pass. Trips already booked stay booked."""
        p = s._own_pass(e, m, who, a)
        if not p["paid"] or p["gone"] or not p["left"]: return no("state")
        p["gone"] = s.t; e._t("passes", p["id"]); return {"ok": True, "owed_back": s._pass_owes(p)}

    class Pass:
        """The provider's answers for a pass: paid once, given back once each, and never more than is owed."""
        def __init__(x, s, m, e): x.s, x.m, x.e = s, m, e
        def paid(x, i, amount, ref):
            p = x.e.s["passes"][i]
            if not ref or isinstance(amount, bool) or not isinstance(amount, int) or amount != p["price"]: return no("not_whole")
            if p["paid"]:
                if p["paid"]["ref"] != ref and ref not in p.get("more", []): p["more"] = [*p.get("more", []), ref]; p["late_paid"] += amount; x.e._t("passes", i)      # paid twice: owed back
                return {"ok": True}
            p["paid"] = {"amount": amount, "ref": ref, "t": x.s.t}; x.e._t("passes", i); return {"ok": True}
        def refunded(x, i, amount, ref):
            p = x.e.s["passes"][i]
            if any(b["ref"] == ref for b in p["back"]): return {"ok": True}
            if isinstance(amount, bool) or not isinstance(amount, int) or not 0 < amount <= x.s._pass_owes(p): return no("too_much")
            p["back"] = [*p["back"], {"amount": amount, "ref": ref}]; x.s.p.booking_office.pass_back(x.m, amount); x.e._t("passes", i); return {"ok": True}

    # ---- a company's desks
    def _number(s, e, m, who, a):
        """A number of its own for each device: what it makes without internet never has a name another desk gives."""
        if not e.may(who, "crew"): return no("not_allowed")
        k = f"{m}|{str(a['device'])[:60]}"; had = s.desks.get(k)
        if had is None: had = {"n": 1 + sum(1 for x, _ in s.desks.items() if x.startswith(m + "|"))}; s.desks.put(k, had)
        return {"ok": True, "desk": had["n"]}

    def _desk(s, e, m, who, a):
        """All a desk needs to go on by itself: lines, vehicles, trips from some days ago on, and their tickets with names. Who only works on board gets no money and no nation."""
        if not e.may(who, "crew"): return no("not_allowed")
        e.sweep(); e.follow(); full = e.may(who, "desk"); trips = [t for t in e.s["trips"].values() if e.end(t) > s.t - KEPT_DAYS * DAY]; on = {t["id"] for t in trips}; tickets = [t for i in on for t in e.by_trip.get(i, [])]; orders = {t["order"] for t in tickets}
        tickets = [e.ticket(k) for i in sorted(orders, key=lambda i: int(i[2:])) for k in e.order(i)["tickets"]]; on |= {t["trip"] for t in tickets}; ids = {t["id"] for t in tickets}
        bare = lambda t: {**{k: v for k, v in t.items() if k != "given"}, "who": s._name(t.get("given") or t["who"]), **({} if full else {"nation": "", "price": 0, "fee": 0})}; order = lambda o: {**{k: v for k, v in o.items() if k not in ("told", "off_by", "trip_of", "code")}, **({"review": s.trips.said(o)} if o.get("review") else {}), "customer": s._name(o["customer"]), "payer": "", "key": o["id"], **({} if full else {"paid": [], "back": [], "total": 0, "owed_back": 0, "extra": 0})}
        return {"ok": True, "n": e.s["n"], "now": s.t, "checked": s.p.account.identity_confirmed(m), "passes": [{**{k: p[k] for k in ("id", "trips", "left", "price", "company", "svc", "from", "to")}, "holder": s._name(p["holder"]), "uses": [{"trip": u["trip"], "who": "", "t": u["t"]} for u in p["uses"]], "over": []} for p in e.s["passes"].values() if full and p["paid"] and not p["gone"] and p["left"]], "routes": [{k: v for k, v in r.items() if k != "public"} for r in e.s["routes"].values()], "vehicles": list(e.s["vehicles"].values()), "trips": [t for t in e.s["trips"].values() if t["id"] in on],
                "whos": s.p.booking_people.of_desk(m, {i: (e.order(i).get("told") or {}).get("id") for i in orders}) if full else {}, "tickets": [bare(t) for t in tickets], "orders": [order(e.order(i)) for i in sorted(orders, key=lambda i: int(i[2:]))], "bags": [b if full else {**b, "price": 0, "claim": None} for b in e.s["bags"].values() if b["ticket"] in ids], "costs": [c for i, c in e.s["costs"].items() if full and i in on],
                "resume": {k: v for k, v in e.s["resume"].items() if k in ids}, "linked": {k: v for k, v in e.s["linked"].items() if k in ids}, "told": {k: v for k, v in e.s["told"].items() if k in ids}, "platforms": {k: v for k, v in e.s["platforms"].items() if k.split("|")[0] in on}, "staff": {k: v for k, v in e.s["staff"].items() if k[-10:] >= date_of(s.t - DAY, "UTC")}, "ramps": e.s["ramps"], "helps": {k: v for k, v in e.s["helps"].items() if k in ids}, "claims": {k: v for k, v in e.s["claims"].items() if full and k in ids}}

    def _acts(s, e, m, who, a):
        """What a desk did, perhaps without internet, in its order and at its own times. Each counts once. The names the desk gave stay (`n`, from its own block). When the cloud made something
        else than the desk did, what differs is remembered, and a later act on it is refused, so that nobody is ever mixed up with somebody else."""
        if not e.may(who, "crew"): return no("not_allowed")
        out, now = [], s.t
        for x in a["list"][:200]:
            key = f"{m}|{str(x['key'])[:60]}"; had = s.done.get(key)
            if had is None:
                s.t = max(now - BACK_DAYS * DAY, min(now, int(x["t"]))); e = s.engine(m); was, n, codes, code = e.s["n"], x.get("n"), [str(c) for c in x.get("digests") or [] if len(str(c)) == 64], e._code; mine = isinstance(n, int) and not isinstance(n, bool) and n >= BLOCK
                if mine: e.s["n"] = n
                e.made = []; e._code = lambda: GIVEN + codes.pop(0) if codes else code()
                try:
                    if any(w in e.s["odd"] for w in _words(x["a"])) or (x.get("made") and not mine): r = no("changed")
                    else: r = s.does[x["op"]](e, str(x["by"]), x["a"]) if e.may(str(x["by"]), "crew") else no("not_allowed")
                except (KeyError, TypeError, ValueError, AttributeError, IndexError): s.live.pop(m, None); e = s.engine(m); r, code = no("none"), e._code
                finally: e._code = code
                if mine: e.s["n"] = was                                                     # the cloud's own numbers go on where they were
                if mine: e.s["odd"] = (e.s["odd"] + sorted({str(i) for i in x.get("made") or []} ^ set(e.made)))[-500:]
                if r.get("ok"): s._changed(m, e, x["op"], x["a"], r)
                had = {"ok": r.get("ok") is True, "why": r.get("why"), "left": bool(r.get("left_over"))}; s._done(m, e); s.done.put(key, had)
            out.append({"key": x["key"], **{k: had[k] for k in ("ok", "why", "left")}})
        s.t = now; return {"ok": True, "done": out}

    def _a_sell(s, e, by, a):
        """A place sold and given at a desk. If the seat went meanwhile another one is taken; if there is none, the person keeps the ticket and chooses."""
        if not e.may(by, "desk"): return no("not_allowed")
        m = e.people.m; people = [{**{k: v for k, v in p.items() if k in ("age", "lap", "woman", "chair", "seat", "nation", "papers")}, "who": s._keep(m, p["who"])} for p in a["people"]]; customer = people[0]["who"]; key = f"desk|{a['key']}"; n = e.s["n"]; at = (a["trip"], a["from"], a["to"])
        h = e.hold(*at, people, customer, key, "front_desk", None, "", s.t); left = False
        if h.get("why") == "taken": h = e.hold(*at, [{k: v for k, v in p.items() if k != "seat"} for p in people], customer, key, "front_desk", None, "", s.t)
        if not h["ok"]: e.s["n"] = n; h = e.stand(*at, people, customer, key, s.t); left = h["ok"]
        if not h["ok"]: return h
        if left:
            o = e.order(h["id"])
            if a.get("cash"): o["total"] = min(o["total"], a["cash"])                                  # what was asked at the desk is what it cost
        r = e.paid(h["id"], a["cash"], f"{CASH}{a['key']}") if a.get("cash") else e.agree(h["id"], by)
        if e.order(h["id"])["state"] == "held": e._confirm(e.order(h["id"]))
        if left:
            for t in map(e.ticket, e.order(h["id"])["tickets"]):
                if t["seat"]: e.s["told"][t["id"]] = {"kind": "left", "next": next((y["trip"] for y in e.next(t, e.due_at(t), True, len(people))), None), "on_top": e.on_top(t["id"])}
        return {**r, "ok": True, "left_over": left}

    def _a_look(s, e, by, a): r = e.look({"digest": str(a["digest"]), "trip": a["trip"], "stop": a["stop"], "by": by, "t": s.t}); return {"ok": r == "ok", "why": None if r == "ok" else r}

    def _company(s, m): return (s.p.business.db.execute("select name from biz where lynkoid=?", (m,)).fetchone() or [""])[0]

    def _changed(s, m, e, op, a, r):
        """Who has to know: a person left out, a stop that closed, a trip that does not run or runs late. Told once each, on what the person has; what somebody typed at a desk has no account."""
        T, hit, late = e.s["told"], {}, None
        if op == "add_route": e.s["routes"][r["id"]].update(public=uuid4(), company=s._company(m), svc=e.s["routes"][r["id"]].get("svc") if e.s["routes"][r["id"]].get("svc") in SVCS else "bus")
        for x in r.get("left") or [] if op == "swap" else []: T[x["ticket"]] = hit[x["ticket"]] = {"kind": "left", "next": x["next"], "on_top": x["on_top"]}
        for x in r.get("told") or []: T[x["ticket"]] = hit[x["ticket"]] = {"kind": "closed", "end": x["end"], "other": x["other"]}
        for x in r.get("placed") or []: k = e.ticket(x["ticket"])["moved"]; T.pop(x["ticket"], None); T[k] = hit[k] = {"kind": "car" if x.get("car_off") else "less" if x.get("less") else "moved"}
        for x in r.get("back") or [] if op == "no_meal" else r.get("less") or [] if op == "swap" else []: T.setdefault(x, {"kind": "less"}); hit[x] = {}
        for x in r.get("cars") or []: T[x] = hit[x] = {"kind": "car"}
        if op in ("left_out", "other_stop", "cancel"):
            T.pop(a[0], None)
            if r.get("car_off") or r.get("less"): T[r["id"]] = hit[r["id"]] = {"kind": "car" if r.get("car_off") else "less"}
            if op == "left_out": o = e.order(e.ticket(a[0])["order"]); s._done(m, e); o["told"]["top"] += r.get("on_top", 0); e.touched.add(("orders", o["id"]))
        if op == "cancel": hit[a[0]] = {"kind": "off"}
        if op == "platform" and e.s["platforms"][f"{a[0]}|{a[1]}"]["was"] and -900 < e.at(a[0], a[1], True) - s.t < 3 * 3600: hit = {t["id"]: {} for t in e.aboard(a[0]) if t["state"] == "live" and t["from"] == a[1]}      # who may be on the way to the wrong one
        together = [a[0], *(p["trip"] for p in e.parts(a[0]) if s.t < e.at(a[0], p["stop"]))] if op == "late" else []          # the parts of one train are late together until they part
        if op == "late" and a[1] >= 900: late = a[1] // 60; hit = {t["id"]: {} for i in together for t in e.aboard(i) if t["state"] == "live"}
        people, known = {}, set()
        for k in hit: o = e.order(e.ticket(k)["order"]); people.setdefault((o["customer"], o["id"]), 0); people[(o["customer"], o["id"])] += 1
        s._done(m, e)
        for (who, i), n in people.items():
            if not s._person(who): continue
            pub = e.order(i)["told"]["id"]
            if late:                                                               # what else of theirs it breaks is told in one message; when it breaks nothing, only that it is late
                had = sum(1 for _ in s.p.booking_auto.trips.items()); s.p.booking_auto.late(who, m, pub, min(late, 2880), s.t)
                if sum(1 for _ in s.p.booking_auto.trips.items()) > had: known.add(e.order(i).get("way")); continue
                if (w := e.order(i).get("way")) and s._way_wrong(s.ways.get(w)): continue                     # told below, with the choice
                s.p.notifier.notify("booking_trip_changed", who, f"late:{pub}:{late}", s.t, business=m, record=pub, facts={"parts": n})
            else: s.p.notifier.notify("booking_trip_changed", who, f"line:{pub}:{op}:{s.t}", s.t, business=m, record=pub, facts={"parts": n})
        for wid in sorted({w for k in {*hit, *(t["id"] for i in together for t in e.aboard(i))} if (w := e.order(e.ticket(k)["order"]).get("way"))}): s._way_watch(wid, wid in known)


def _words(x):
    if isinstance(x, str): return [x]
    if isinstance(x, dict): return [w for v in x.values() for w in _words(v)]
    return [w for v in x for w in _words(v)] if isinstance(x, list) else []
