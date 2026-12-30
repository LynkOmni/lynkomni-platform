"""Rented vehicles in the cloud (section 8; blueprint 64.12.12; catalog/cars.v1.json): the one place where a car, a van, a truck, a motorbike or a bicycle is promised to somebody, for every
phone and every desk of every rental business, on core/cars.py and services/live_desk.py.

- A page only asks; what the cloud answers counts. A desk without internet goes on by itself and sends its acts later. A vehicle it promised while another desk took the last one stays promised:
  that person has none yet and is told, and chooses the money back or waits for the business's offer.
- Booked only on the licensed partner's answer, or cash a desk took. A deposit is only what the bank or the desk said; it never enters the books. Money back stays owed until `refunded`.
- A customer's name is kept in the vault and the row has only its reference. No event carries a name, a licence, a plate or a place. Another customer's page sees only which days of which class
  are taken, never by whom, and a plate only once the vehicle is handed to them."""
import json, os

from contract.tools.validate_contract import uuid4
from core.bookings import DAY, at, date_of, no
from core.cars import KINDS, LIVE, RULES, SHOP, SMALL, C, Cars
from services import booking_words as BW
from services.bookings import CASH, _ts
from services.live_desk import KEPT, LiveDesk, People

HOLD_S, SHARE_S, REVIEW_S = C["hold_s"], 7200, 60 * DAY
STARS_FROM = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "booking-find.v1.json"), encoding="utf-8"))["find"]["stars_from"]
PLANS = {"late", "recall", "stolen", "out", "swap", "back", "sell", "cancel", "no_show", "fixed", "add_car"}             # after these the plan may be another one


class Rentals(LiveDesk):
    PREFIX, KINDS, META, RECORD = "rn", KINDS, ("n", "rules", "odd", "told", *SMALL), "rentals"

    def __init__(s, platform):
        super().__init__(platform); desk = lambda f: lambda e, by, a: f(e, by, a) if e.may(by, "desk") else no("not_allowed"); act = lambda op: lambda e, by, a: getattr(e, op)(*a, by)
        s.ops |= {**s.money_ops(), "look": s._look, "mine": s._mine, "hold": s._hold, "pay": s._pay, "let_go": s._let_go, "cancel": s._cancel, "say": s._say, "longer": s._longer, "extend": s._extend, "flight": s._flight, "driver": s._driver, "accident": s._accident, "deposit_ask": s._deposit_ask, "deposit_take": s._deposit_take, "desk": s._desk, "price": s._price, "share": s._share, "book": s._book, "change": s._change, "drop": s._drop, "cost": s._cost, "ready": s._ready, "ask_first": s._ask_first, "answers_first": s._answers, "review": s._review, "review_reply": s._reply, "said_bad": s._said_bad}
        s.does = {**{op: act(op) for op in ("set_rules", "set_rate", "set_shop", "fixed", "seen", "no_show", "late", "damage", "cleaning", "toll", "stolen", "recall", "swap")}, "set_branch": s._a_branch, "add_car": s._a_car, "sell": s._a_sell,
                  "cash": desk(lambda e, by, a: e.paid(a[0], a[1], CASH + str(a[2]))), "cash_back": desk(lambda e, by, a: e.refunded(a[0], a[1], CASH + str(a[2]))), "deposit": desk(lambda e, by, a: e.deposit(*a)), "released": desk(s._a_released), "cancel": desk(lambda e, by, a: e.cancel(a[0], by)), "begged": s._a_begged,
                  "out": lambda e, by, a: e.out(a[0], a[1], by, a[2] if len(a) > 2 else None), "back": lambda e, by, a: e.back(a[0], a[1], by), "accident": desk(lambda e, by, a: e.accident(*a)), "again": desk(lambda e, by, a: {"ok": True})}

    # ---- the engine of one business
    def fresh(s): return {"n": 0, "rules": dict(RULES), "odd": [], "told": {}, **{k: {} for k in SMALL}}
    def make(s, m, st):
        e = Cars(People(s.p, m), lambda: s.t, st)
        if not e.s["branches"]:                                                       # the business itself is its first branch, in its own country, until it says more
            from core.regions import business_currency, country
            c = s.p.business.db.execute("select country, name from biz where lynkoid=?", (m,)).fetchone(); e.s["branches"]["b0"] = {"id": "b0", "name": c[1], "country": c[0], "zone": country(c[0])["tz"], "open": 480, "close": 1080, "keybox": False, "public": uuid4()}
            e.s["rules"]["currency"] = business_currency(None, c[0]); e.touched.add(("branches", "b0"))
        return e

    def tell(s, m, e, r, told):
        """What the log hears of a rental: booked, paid, handed out, cancelled, given back. Each once."""
        ev, q, a = lambda t, **x: s.p.cloud.event(m, t, {"booking_id": told["id"], **x}, now=s.t), r["quote"], r["ask"]
        if r["state"] in ("confirmed", "out", "back") and not told["state"]:
            told["state"] = "confirmed"; ev("BookingConfirmed", kind="rental", place_id=e.s["branches"][a["out"]]["public"], starts_at=_ts(a["from"]), minutes=max(1, (a["to"] - a["from"]) // 60), guests=max(1, len(a["drivers"])), source=r["source"], total=q["total"], currency=q["currency"])
            if s._person(r["customer"]): s.p.booking_auto.bind(r["customer"], m, told["id"]); s.p.notifier.notify("booking_confirmed", r["customer"], f"booked:{told['id']}", s.t, business=m, record=told["id"])
        if not told["state"]: return                                       # nothing was booked: what was paid is owed back in full, and the books never knew a booking
        s.money(m, r, told, q["total"])
        if r["out"] and not told["in"]: told["in"] = True; ev("BookingCheckedIn")
        if r["state"] == "cancelled" and told["state"] == "confirmed":
            told["state"] = "cancelled"; fee = e.paid_in(r) - r["owed_back"] - sum(b["amount"] for b in r["back"])
            if r["why"] == "no_show": ev("BookingNoShow", fee=fee, currency=q["currency"])
            else:
                ev("BookingCancelled", by="customer" if r.get("off_by") == "customer" else "business", fee=fee, currency=q["currency"])
                if r.get("off_by") != "customer": s.p.bookings.money.off(s.PREFIX, m, told["id"])
        s.returned(m, r, told)

    def fee(s, m, pub): e = s.engine(m); return e.fee(e.rental(s.pub[pub]["id"]))
    def owed(s, m): return [{"booking": r["told"]["id"], "amount": r["owed_back"], "currency": r["quote"]["currency"]} for r in s.engine(m).s["rentals"].values() if r["owed_back"]]

    def _plan(s, m, e):
        """The plan after a change. Whoever has no vehicle now is told once; whoever has one again needs no choice any more."""
        T = e.s["told"]
        for g in dict.fromkeys((r["ask"]["out"], r["ask"].get("kind") or "car") for r in e.s["rentals"].values() if r["state"] == "confirmed"):
            for i in e.again(*g)["without"]:
                r = e.rental(i)
                if r["state"] != "confirmed" or i in T: continue
                T[i] = {"kind": "without"}; s._done(m, e)
                if s._person(r["customer"]): s.p.notifier.notify("booking_trip_changed", r["customer"], f"rental:{r['told']['id']}:{s.t}", s.t, business=m, record=r["told"]["id"], facts={"parts": 1})
        for i in [i for i in T if e.rental(i)["state"] != "confirmed" or i in e.s["plan"]]: del T[i]
    def changed(s, m, e, op, a, r):
        if op in PLANS or e.s["told"]: s._plan(m, e)

    # ---- what a customer sees
    def shelf(s, now=None):
        """Every rental business whose identity check is done and that has vehicles with prices, by its name: nobody is put first."""
        out = []
        for m, _ in s.meta.items():
            e, b = s.engine(m), s.open_to_all(m); kinds = sorted({c["kind"] for c in e.s["cars"].values() if c["state"] == "ok" and f"{c['kind']}|{c['cls']}" in e.s["rates"]})
            if b and kinds: out.append({**b, "kinds": kinds, "branches": [x["name"] for x in e.s["branches"].values()]})
        return sorted(out, key=lambda x: (x["name"].casefold(), x["business"]))
    def find(s, ask, now=None):
        """For LynkAssist: the least a car costs from each branch for so many days, from when it opens that day, for somebody of 30 with a car licence. Only what is really free."""
        out = []
        for x in s.shelf(ask.get("now") if now is None else now) if not ask.get("needs") else []:
            e = s.engine(x["business"]); e.sweep()
            for b in e.s["branches"].values():
                start = max(at(ask["date"], b["open"], b["zone"]), -(-s.t // 1800) * 1800 + 3600); found = []
                if date_of(start, b["zone"]) != ask["date"] or start >= at(ask["date"], b["close"], b["zone"]): continue
                for cls in sorted({c["cls"] for c in e.s["cars"].values() if c["branch"] == b["id"] and c["kind"] == "car" and c["state"] == "ok"}):
                    a = {"cls": cls, "kind": "car", "out": b["id"], "back": b["id"], "from": start, "to": start + max(1, ask["nights"]) * DAY, "drivers": [{"who": "", "age": 30, "licence": {"kinds": ["B"], "ends": "9999-12-31", "abroad": False}, "checked": None}]}; q = e.quote(a)
                    if not isinstance(q, str) and not e.problems(a) and e.free(a): found.append(q)
                if found: q = min(found, key=lambda q: q["total"]); out.append({"listing": f"{x['business']}/{b['id']}", "name": x["name"], "total": q["total"], "currency": q["currency"], "date": ask["date"]})
        return out

    def view(s, pub):
        """One view of a rental for booking for work (services/booking_work.py)."""
        r = s.pub.get(pub)
        if r is None: return None
        m = r["m"]; e = s.engine(m); x = e.rental(r["id"]); a, q = x["ask"], x["quote"]; fee = e.fee(x)
        return {"m": m, "customer": x["customer"], "state": {"out": "checked_in", "back": "checked_in"}.get(x["state"], x["state"]), "total": q["total"], "fee": fee, "currency": q["currency"], "from": a["from"], "until": x["until"] if x["state"] == "held" else None, "kind": "rental", "what": s._company(m), "zone": e.s["branches"][a["out"]]["zone"],
                "keep": lambda who: None, "stop": lambda who, now: s.call(who, m, "cancel", {"order": pub}, now)}
    def _company(s, m): return (s.p.business.db.execute("select name from biz where lynkoid=?", (m,)).fetchone() or [""])[0]

    def _look(s, e, m, who, a):
        """Branches, prices, rules, the fleet without plates, and the days that are taken: never by whom."""
        e.sweep(); return {"ok": True, "now": s.t, "branches": [{k: v for k, v in b.items() if k != "public"} for b in e.s["branches"].values()], "rates": e.s["rates"], "rules": e.s["rules"], "ages": e.s["ages"], "shop": {**e.s["shop"], "codes": {}} if e.s["shop"] else None, "stars": s.stars(e), "said": BW.shown(s.p, m, BW.rows(e, "rentals")), "photos": s.p.booking_photos.shown(m),
                "cars": [{k: c[k] for k in ("id", "kind", "cls", "branch", "model", "colour", "fitted", "countries", "state")} for c in e.s["cars"].values() if c["state"] != "sold"],
                "taken": [{**{k: r["ask"][k] for k in ("cls", "kind", "out", "back", "from", "to", "needs", "colour", "countries") if k in r["ask"]}, "state": r["state"], "until": r["until"], "due": r["due"], "home": r["home"], "at": r["out"]["at"] if r["out"] else None, "car": r["car"] if r["state"] == "out" else None} for r in e.s["rentals"].values() if r["state"] in LIVE and r["customer"] != who]}

    def beside(s, e, m, who, a):
        r = a.get("rec") or s._own(e, m, who, a); t = r["quote"]["total"]; return r, {"total": t, "open": t - e.paid_in(r) + sum(b["amount"] for b in r["back"]), "currency": r["quote"]["currency"], "from": r["ask"]["from"], "until": r["until"], "free": r["ask"]["from"] - (q["cancel_free_h"] * 3600 if (q := r["quote"]["rules"])["late_fee_bp"] else 0), "held": r["state"] == "held" and r["until"] > s.t}
    def _mine(s, e, m, who, a):
        e.sweep(); return {"ok": True, "orders": [s._card(e, r) for r in e.by_customer.get(who, []) if not (r["state"] == "cancelled" and not r["owed_back"] and not r["paid"]) and r["due"] > s.t - KEPT]}
    def _card(s, e, r):
        c = e.car(r["car"]) if r["car"] else None; me = lambda w: w.partition("#")[2]; bare = lambda x: x and {k: x[k] for k in ("km", "fuel", "at")}
        return {**{k: r[k] for k in ("quote", "state", "until", "made", "due", "accident", "home", "owed_back", "keep")}, "id": r["told"]["id"], "ask": {**r["ask"], **s._spot(r), "drivers": [{"n": me(d["who"]), "age": d["age"], "licence": d["licence"], "checked": d["checked"]} for d in r["ask"]["drivers"]]}, "car": c and {"id": c["id"], "name": c["name"], "plate": c["plate"]}, "out": bare(r["out"]), "in": bare(r["in"]),
                "used": [{**u, "proof": u["proof"] if u["what"] not in ("damage", "cleaning") else ""} for u in r["used"]], "deposits": [{k: d[k] for k in ("amount", "state", "free_on")} for d in r["deposits"]], **s.p.bookings.money.card(s.PREFIX, s.pub.get(r["told"]["id"])["m"], r["told"]["id"]), "paid": [{"amount": p["amount"], "ref": f"gift:{n}" if p["ref"].startswith("gift:") else str(n)} for n, p in enumerate(r["paid"])], "back": [{"amount": p["amount"], "ref": f"gift:{n}" if p["ref"].startswith("gift:") else str(n)} for n, p in enumerate(r["back"])], "why": "no_show" if r["why"] == "no_show" else "", "told": e.s["told"].get(r["id"]), **({"pay_by": s._due_on(r)} if r.get("later") and not r["paid"] else {}), **({"beg": {**g, "ask": {k: v for k, v in g["ask"].items() if k not in ("spot", "club")}}} if (g := r.get("beg")) and s.t < g["t"] + (2 * DAY if g["ok"] is None else DAY) else {}), "review": s._said(r), "ready": r.get("ready"), "parts": s.p.bookings._parts(e.people.m, r["told"]["id"]) if r["state"] == "held" else [], "card": {"ready": s.p.deposits.ready(e.people.m), "now": s.p.deposits.shown(e.people.m, r["told"]["id"])}}

    # ---- stars once the vehicle is back: only who had it, once; the words are for the business alone
    @staticmethod
    def stars(e):
        """tenths: of five stars, and only from as many as elsewhere on LynkBooking; no name goes with it."""
        l = [r["review"]["stars"] for r in e.s["rentals"].values() if r.get("review")]; return {"n": len(l), "tenths": (sum(l) * 20 + len(l)) // (2 * len(l)) if len(l) >= STARS_FROM else None}
    def _said(s, r): x = r.get("review"); return x and {"stars": x["stars"], "t": x["t"], "words": s.p.vault.get(x["words"]) if x["words"] else "", "reply": s.p.vault.get(x["reply"]) if x["reply"] else ""}
    def _review(s, e, m, who, a):
        r, n, w = s._own(e, m, who, a), a["stars"], str(a.get("words") or "").strip()[:1000]
        if r["state"] != "back" or r.get("review") or s.t > r["in"]["at"] + REVIEW_S: return no("state")
        if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= 5: return no("stars")
        shown, why = BW.given(a, w)
        if why: return no(why)
        r["review"] = {**({"open": True} if shown else {}), "stars": n, "t": s.t, "words": s.p.vault.put(f"booking|{m}", "booking_review", w) if w else None, "reply": None}; e._t("rentals", r["id"]); return {"ok": True}
    def _said_bad(s, e, m, who, a):
        i = BW.bad(s.p, m, BW.rows(e, "rentals"), a["key"], who); return e._t("rentals", i) or {"ok": True} if i else no("none")
    def said_decided(s, m, key, hide, now):
        """LynkOmni's own staff alone, through services/bookings.py said_decided."""
        s.t = now; e = s.engine(m); i = BW.decided(m, BW.rows(e, "rentals"), key, hide)
        if i: e._t("rentals", i); s._done(m, e)
        return bool(i)
    def _reply(s, e, m, who, a):
        r, w = e.rental(str(a["rental"])), str(a["words"]).strip()[:1000]
        if not e.may(who, "desk"): return no("not_allowed")
        if not r or not r.get("review") or not w or r["review"]["reply"]: return no("state")
        r["review"]["reply"] = s.p.vault.put(f"booking|{m}", "booking_review", w); e._t("rentals", r["id"]); return {"ok": True}
    def _spot(s, r): return {k: s.p.vault.get(r["ask"][k]) for k in ("spot", "club") if r["ask"].get(k)}

    # ---- the customer's steps
    def _drivers(s, who, l, first=0):
        if not isinstance(l, list) or len(l) > 6: raise ValueError("drivers")
        return [{"who": f"{who}#{n + first + 1}" if n + first else who, "age": int(d["age"]), "licence": {"kinds": [str(k)[:4] for k in d["licence"]["kinds"]], "ends": str(d["licence"]["ends"])[:10], "abroad": d["licence"]["abroad"] is True} if d.get("licence") else None, "checked": None} for n, d in enumerate(l)]
    def _ask(s, e, a):
        x = {"cls": int(a["cls"]), "kind": str(a.get("kind") or "car"), "out": str(a["out"]), "back": str(a["back"]), "from": a["from"], "to": a["to"]}
        if any(isinstance(x[k], bool) or not isinstance(x[k], int) for k in ("from", "to")) or x["to"] - x["from"] > 400 * DAY: raise ValueError("times")
        if a.get("seats"): x["seats"] = max(0, min(4, int(a["seats"])))
        if a.get("needs"): x["needs"] = [str(n)[:40] for n in a["needs"]][:6]
        x.update(s._with(a))
        if a.get("countries"): x["countries"] = [str(n)[:2] for n in a["countries"]][:8]
        return x
    @staticmethod
    def _with(a):
        """What goes with a rental: extras, the cover and a code."""
        x = {}
        if a.get("adds"): x["adds"] = [{"kind": str(y["kind"])[:40], "n": y["n"]} for y in a["adds"]][:30]
        if a.get("protect") and a["protect"] != "basic": x["protect"] = str(a["protect"])[:10]
        if a.get("code"): x["code"] = str(a["code"])[:20]
        if a.get("flight"): x["flight"] = "".join(k for k in str(a["flight"]).upper() if k.isascii() and k.isalnum())[:8]
        return x
    def _more_drivers(s, e, ask, drivers):
        """A business that asks money for further drivers gets it when they are booked."""
        k = next((y for y in e.s["shop"].get("extras", []) if y["kind"] == "more_driver" and y["price"]), None); return k is None or drivers - 1 <= next((y["n"] for y in ask.get("adds") or [] if y["kind"] == "more_driver"), 0)
    def _price(s, e, m, who, a):
        """The whole price of an ask, also with a code; nothing is held."""
        q = e.quote({**s._ask(e, a["ask"]), "drivers": s._drivers(who, a["drivers"])}); return no(q) if isinstance(q, str) else {"ok": True, "quote": q}
    # where it is brought to is kept like a name: only the reference stands in the row
    @staticmethod
    def _brought(ask): return any(y["kind"] in ("deliver", "collect") for y in ask.get("adds") or [])
    @staticmethod
    def _words(a): return str(a.get("spot") or "").strip()[:120]
    def _put(s, m, a): return s.p.vault.put(f"booking|{m}", "booking_answer", s._words(a))
    def _hold(s, e, m, who, a):
        """key: the page's own word for this try, so that a press sent twice after a bad connection holds one vehicle."""
        if not s._more_drivers(e, a["ask"], len(a["drivers"])): return no("adds")
        ask = s._ask(e, a["ask"])
        if s._brought(ask):
            if not s._words(a["ask"]): return no("spot")
            ask["spot"] = s._put(m, a["ask"])
        n = "".join(k for k in str(a["ask"].get("club") or "").upper() if not k.isspace() and k != "-")         # the number in the business's own club: kept like a name, and only the business reads it
        if n and e.s["shop"].get("club"):
            if not (4 <= len(n) <= 24 and n.isascii() and n.isalnum()): return no("club")
            ask["club"] = s.p.vault.put(f"booking|{m}", "booking_answer", n)
        r = e.book({**ask, "drivers": s._drivers(who, a["drivers"])}, {"customer": who, "key": f"{who}|{str(a['key'])[:60]}", "source": a["source"] if a.get("source") in ("lynkbooking", "own_link") else "lynkbooking"})
        if not r["ok"]: return r
        s._done(m, e); x = e.rental(r["id"]); return {"ok": True, "order": x["told"]["id"], "total": x["quote"]["total"], "until": x["until"]}
    def _pay(s, e, m, who, a):
        """What is due now, paid on LynkCart's own page: the price, and later only what was really used. Only the provider's answer counts."""
        e.sweep(); r = s._own(e, m, who, a); due = e.bill(r["id"])["open"]
        if r["state"] == "cancelled": return no("hold_over")
        if r["state"] == "confirmed" and r.get("want"): e.wants(r["id"], None, 0)
        if due <= 0:
            if r["state"] == "held": r["state"] = "confirmed"; e._t("rentals", r["id"]); return {"ok": True, "order": r["told"]["id"]}
            return no("nothing_due")
        return s.ask_money(m, who, r["told"]["id"], due, r["until"] if r["state"] == "held" else max(s.t, r["due"]) + 30 * DAY)
    def _share(s, e, m, who, a):
        """Several people each pay their part; the vehicle is kept meanwhile."""
        e.sweep(); r, n = s._own(e, m, who, a), a["n"]
        if r["state"] != "held" or r["paid"]: return no("state")
        if isinstance(n, bool) or not isinstance(n, int) or not 2 <= n <= 9: return no("guests")
        r["until"] = max(r["until"], min(s.t + SHARE_S, r["ask"]["from"])); e._t("rentals", r["id"]); return s.ask_money(m, who, r["told"]["id"], r["quote"]["total"], r["until"], n)
    def _book(s, e, m, who, a):
        """Paid at the desk: only where the business takes that."""
        r = s._own(e, m, who, a)
        if a.get("later") is not True: return no("pay_first") if not e.s["shop"].get("there") else e.promise(r["id"])
        if not e.pay_by(r): return no("pay_first")                              # nothing today: due on its day, or it ends and costs nothing
        x = e.promise(r["id"]); r["later"] = bool(x["ok"]) or r.get("later", False); return x
    @staticmethod
    def _due_on(r): return r["ask"]["from"] - r["quote"]["rules"]["cancel_free_h"] * 3600 - SHOP["later_before_s"]
    def clock(s, m, e):
        """Paid later: the person is told the day before; not paid by its time, the rental ends and costs nothing."""
        for i, r in list(e.s["rentals"].items()):
            if not r.get("later") or r["state"] != "confirmed" or r["paid"]: continue
            left = s._due_on(r) - s.t; k = r["told"]["id"]
            if left <= 0: r["off_by"] = "customer"; e.cancel(i, r["customer"]); s.p.notifier.notify("booking_pay_by", r["customer"], f"late:{k}", s.t, business=m, record=k)
            elif left <= DAY: s.p.notifier.notify("booking_pay_by", r["customer"], f"soon:{k}:{r['ask']['from']}", s.t, business=m, record=k)
        return super().clock(m, e)
    def _change(s, e, m, who, a):
        """Another day, class or place, more with it or a better cover: the price first (`now` is the one that was seen). A dearer one counts once the partner confirmed the money."""
        r, x = s._own(e, m, who, a), a["ask"]; ask = {**{k: str(x[k]) for k in ("out", "back") if k in x}, **{k: x[k] for k in ("cls", "from", "to") if k in x}, **s._with({**r["ask"], **{k: x[k] for k in ("adds", "protect") if k in x}})}
        c, start, end = ({**r["ask"], **ask}[k] for k in ("cls", "from", "to"))
        if any(isinstance(k, bool) or not isinstance(k, int) for k in (c, start, end)) or end - start > 400 * DAY or start > s.t + 730 * DAY: raise ValueError("times")
        if s._brought(ask) and not r["ask"].get("spot"):
            if not s._words(x): return no("spot")
            if a.get("now") is not None: ask["spot"] = s._put(m, x)
        had = {y["kind"]: y["n"] for y in r["ask"].get("adds") or []}; new = {y["kind"]: y["n"] for y in ask.get("adds") or []}; order = list(SHOP["protect"])
        if any(new.get(k, 0) < n for k, n in had.items()) or order.index(ask.get("protect") or "basic") < order.index(r["ask"].get("protect") or "basic"): return no("too_late")
        g = r.get("beg"); house = s.t > r["ask"]["from"] - r["quote"]["rules"]["cancel_free_h"] * 3600 and bool(set(x) - {"adds", "protect"}) and not (g and g["ok"] and {k: v for k, v in g["ask"].items() if k != "spot"} == {k: v for k, v in ask.items() if k != "spot"} and s.t < g["t"] + DAY)      # after free cancelling the business says yes first
        t = e.change(r["id"], ask, True); tell = {k: t.get(k) for k in ("was", "now", "ask")}
        if not t["ok"]: return t
        if r.get("later") and not r["paid"] and start < r["ask"]["from"] and not e.pay_by(r, start): return no("pay_first")
        if a.get("now") is None: return {"ok": True, **tell, **({"house": True} if house else {})}
        if a["now"] != t["now"]: return no("changed", **tell)
        if house:
            e.beg(r["id"], ask, t["now"]); B = s.p.bookings; B.t = s.t; B.stays._house(m, f"car-change:{r['told']['id']}:{s.t}", r["told"]["id"]); return {"ok": True, **tell, "wait": True}
        e.beg(r["id"], None, 0)
        if not t["ask"]: return {"ok": True, **tell, "done": True} if e.change(r["id"], ask)["ok"] else no("full")
        e.wants(r["id"], ask, t["now"]); return s.ask_money(m, who, r["told"]["id"], t["ask"], min(s.t + HOLD_S, r["ask"]["from"])) | tell
    def _a_begged(s, e, by, a):
        x = e.begged(a[0], a[1], by)
        if x["ok"]: r = e.rental(a[0]); s.p.notifier.notify("booking_message", r["customer"], f"car-answer:{r['told']['id']}:{s.t}", s.t, business=e.people.m, record=r["told"]["id"])
        return x
    def _drop(s, e, m, who, a):
        r = s._own(e, m, who, a); e.beg(r["id"], None, 0); return e.wants(r["id"], None, 0) if s.p.booking_links.drop(m, r["told"]["id"], who, s.t) else no("state")
    def _cost(s, e, m, who, a):
        r = s._own(e, m, who, a); had = e.paid_in(r) - sum(b["amount"] for b in r["back"]) - r["owed_back"]; f = e.fee(r)
        return no("state") if r["state"] != "confirmed" or r["ask"]["from"] <= s.t else {"ok": True, "fee": f, **({"helps": n} if (n := s.p.bookings.money.helps(s.PREFIX, m, r["told"]["id"], f, s.t)) else {}), "back": max(0, had - f)}
    def _ready(s, e, m, who, a): return e.ready(s._own(e, m, who, a)["id"], a.get("stated") is True)
    # a question before booking lies with those of the other services; here it is about the whole business
    def _first(s, m): return s.p.bookings.orders, s.p.bookings.engine(m), type("Any", (), {"service": staticmethod(lambda i: i == "cars")})()
    def _ask_first(s, e, m, who, a):
        O, _, any_ = s._first(m); s.p.bookings.t = s.t; return O._ask_first(any_, m, who, {**a, "service": "cars"})
    def _answers(s, e, m, who, a): O, b, _ = s._first(m); return O._answers(b, m, who, {"service": "cars"})
    def _let_go(s, e, m, who, a):
        r = s._own(e, m, who, a); return e.cancel(r["id"], who) if r["state"] == "held" else no("state")
    def _cancel(s, e, m, who, a):
        r = s._own(e, m, who, a)
        if a.get("back") is not None and (c := s._cost(e, m, who, a)).get("back") != a["back"]: return no("changed", **{k: c.get(k) for k in ("fee", "back")})
        f = e.fee(r) if r["state"] == "confirmed" else 0; r["off_by"] = "customer"; x = e.cancel(r["id"], who); s._after(m, e)
        if x["ok"]: s.p.bookings.money.cancelled(s.PREFIX, m, r["told"]["id"], f, s.t)
        return {"ok": True, "owed_back": r["owed_back"]} if x["ok"] else x
    def _after(s, m, e):
        if e.s["told"]: s._plan(m, e)
    def _say(s, e, m, who, a):
        """There is no vehicle for them after all: they take all their money back. It is the business that broke its word, so nothing is kept."""
        r = s._own(e, m, who, a)
        if r["id"] not in e.s["told"]: return no("state")
        x = e.cancel(r["id"], m); s._plan(m, e); return {"ok": True, "owed_back": r["owed_back"]} if x["ok"] else x
    def _longer(s, e, m, who, a):
        """Until another day: what it costs more, whether the same vehicle is free, and which others are."""
        x = e.longer(s._own(e, m, who, a)["id"], a["to"])
        return x if not x["ok"] else {"ok": True, "pays": x["pays"], "same": x["same"], "others": [{"id": i, "name": c["name"], "kind": c["kind"], "cls": c["cls"]} for i in x["other_for_me"] for c in (e.car(i),)]}
    def _extend(s, e, m, who, a):
        r = s._own(e, m, who, a); x = e.extend(r["id"], a["to"], str(a["car"]) if a.get("car") else None)
        if x["ok"]: s._plan(m, e)
        return x
    def _flight(s, e, m, who, a): return e.flight(s._own(e, m, who, a)["id"], a["lands"])
    def _driver(s, e, m, who, a):
        r = s._own(e, m, who, a); return e.add_driver(r["id"], s._drivers(who, [a["driver"]], len(r["ask"]["drivers"]))[0]) if len(r["ask"]["drivers"]) < 6 else no("state")
    def _accident(s, e, m, who, a):
        x = e.accident(s._own(e, m, who, a)["id"], str(a["step"]))
        if x["ok"] and a["step"] == "replacement": s._plan(m, e)
        return x

    # ---- the deposit on the customer's card (services/deposits.py)
    def _deposit_ask(s, e, m, who, a):
        r = s._own(e, m, who, a); dep = r["quote"]["rate"]["deposit"]
        if r["state"] != "confirmed" or not dep: return no("state")
        return s.p.deposits.ask(m, r["told"]["id"], "rental", who, dep, r["quote"]["currency"], s.t)
    def _a_released(s, e, by, a):
        """A deposit left at the desk is given back there; one on a card is let go by the partner, and stands until it says so."""
        r = e.rental(a[0]); x = r and s.p.deposits.live(e.people.m, r["told"]["id"]); return s.p.deposits.free(e.people.m, r["told"]["id"]) if x and x["ref"] == a[1] else e.released(*a)
    def _deposit_take(s, e, m, who, a):
        """What is still open on the bill after the return, every line of it with its proof, comes out of the deposit."""
        r = e.rental(str(a["rental"])); due = e.bill(r["id"])["open"]
        if not e.may(who, "desk"): return no("not_allowed")
        return s.p.deposits.take(m, r["told"]["id"], due, f"bill:{due}") if r["state"] == "back" and due > 0 else no("nothing_due")
    def deposit_news(s, x, what, reference, t, free_on):
        """The partner answered; written by the cloud alone."""
        s.t = t; e = s.engine(x["m"]); i = s.pub[x["pub"]]["id"]; b = e.rental(i)["ask"]["out"]
        if what == "held": e.deposit(i, x["amount"], reference)
        elif what == "taken": e.paid(i, x["taken"], reference)
        if what in ("freed", "taken"): e.released(i, x["ref"], free_on or date_of(t, e.s["branches"][b]["zone"]))
        s._done(x["m"], e)
    def deposit_ends(s, x):
        """When nobody has a reason to keep it any more: at once when nothing was rented, two days after the return when the bill is paid, a month after it in any case."""
        e = s.engine(x["m"]); r = e.rental(s.pub[x["pub"]]["id"])
        return 0 if r["state"] == "cancelled" else None if r["state"] != "back" else r["in"]["at"] + (30 if e.bill(r["id"])["open"] > 0 else 2) * DAY

    # ---- a business's desks
    def _desk(s, e, m, who, a):
        """All a desk needs to go on by itself. Who only works in the yard gets no money, no licence and no report of a theft."""
        if not e.may(who, "see"): return no("not_allowed")
        e.sweep(); full = e.may(who, "desk"); l = [r for r in e.s["rentals"].values() if r["state"] in LIVE or r["due"] > s.t - 60 * DAY or (r["state"] == "back" and e.bill(r["id"])["open"] > 0) or r["owed_back"]]
        def bare(r):
            x = {k: v for k, v in r.items() if k not in ("told", "off_by")} | {"customer": s._name(r["customer"]), "payer": s._name(r["payer"]), "key": r["id"], "ask": {**r["ask"], **s._spot(r), "drivers": [{**d, "who": s._name(d["who"])} for d in r["ask"]["drivers"]]}, "drive": [{**d, "who": s._name(d["who"])} for d in r["drive"]]} | ({"review": s._said(r)} if r.get("review") else {})
            return x if full else x | {"quote": {**r["quote"], "lines": [], "tax": 0, "total": 0}, "used": [], "paid": [], "back": [], "owed_back": 0, "deposits": [], "ask": {**x["ask"], "drivers": [{**d, "licence": None} for d in x["ask"]["drivers"]]}}
        return {"ok": True, "n": e.s["n"], "now": s.t, "checked": s.p.account.identity_confirmed(m), "branches": [{k: v for k, v in b.items() if k != "public"} for b in e.s["branches"].values()], "rates": e.s["rates"], "rules": e.s["rules"], "ages": e.s["ages"], "shop": e.s["shop"] or None, "cars": list(e.s["cars"].values()),
                "rentals": [bare(r) for r in l], "whos": {r["id"]: w for r in l if full and (w := s.p.booking_people.at_desk(m, r["told"]["id"]))}, "plan": e.s["plan"], "tolls": sorted(e.s["tolls"]) if full else [], "told": e.s["told"], "on_card": [r["id"] for r in l if full and r["state"] == "back" and (x := s.p.deposits.live(m, r["told"]["id"])) and x["state"] == "held"]}

    def _a_branch(s, e, by, a):
        """A branch of this business. Its country is the business's own unless the desk names another one that has a pack."""
        from core.regions import country
        i, x = a; own = next(iter(e.s["branches"].values())); land = str(x.get("country") or own["country"]); r = e.set_branch(i, {**x, "country": land, "zone": country(land)["tz"] if land != own["country"] else own["zone"]}, by)
        if r["ok"]: e.s["branches"][r["id"]].setdefault("public", uuid4())
        return r
    def _a_car(s, e, by, a):
        x = a[0]; return e.add_car({k: x[k] for k in ("branch", "kind", "cls", "name", "plate", "model", "colour", "fitted", "litres", "electric") if k in x} | {"countries": [str(c)[:2] for c in x["countries"]][:12]} if x.get("countries") else {k: x[k] for k in ("branch", "kind", "cls", "name", "plate", "model", "colour", "fitted", "litres", "electric") if k in x}, by)
    def _a_sell(s, e, by, a):
        """Promised at a desk. When another desk took the last vehicle meanwhile, the promise stays: the person has none yet, and is offered one or the money back."""
        if not e.may(by, "desk"): return no("not_allowed")
        m, ask = e.people.m, a["ask"]; name = str(a["customer"]); ref = s._keep(m, name); ask = {**ask, "drivers": [{**d, "who": ref if str(d["who"]) == name else s._keep(m, d["who"])} for d in ask["drivers"]]}
        x, left = {"customer": ref, "key": f"desk|{a['key']}", "source": "front_desk"}, False; n = e.s["n"]; r = e.book({**ask, "from": max(ask["from"], s.t)}, x)
        if not r["ok"] and r["why"] in ("full", "not_fitted"): e.s["n"] = n; r = e.stand(ask, x); left = r["ok"]
        if not r["ok"]: return r
        q = e.rental(r["id"])["quote"]
        if a["cash"] and a["cash"] != q["total"]: q["total"] = a["cash"]; q["tax"] = min(q["tax"], q["total"])                       # what was asked at the desk is what it cost
        e.paid(r["id"], a["cash"], f"{CASH}{a['key']}") if a["cash"] else None; e.rental(r["id"])["state"] = "confirmed"; return {**r, "left_over": left}
