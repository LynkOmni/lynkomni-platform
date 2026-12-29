"""One order with several sellers in the cloud, begun from a layout (LL piece 5: E1, E2, E3, E13, E14, F1; owner locked 26 December 2026; section 8). The rules are
core/layout_order.py. Each service keeps its own work and answers through a door: hire things through the Suppliers' Calendar, halls through the halls that a business listed,
and every other earning through the door its service hands in (rooms, rides, goods, verified deliverers). A seller hears of an order only when the host sends it, and then sees
the number of things, the date and the area: never the host, a guest or the layout. A price is worked out here, never taken from the page. Money goes only through
services/layout_money.py, and a part is booked only on the partner's own answer."""
import time

from core import layout_money as LM
from core import layout_order as LO
from core.booking import OWN
from services.improvements import Table
from services.layouts import MAY, Refused


class LayoutOrders:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.h, s.o = platform, Table(db, "lo_halls"), Table(db, "lo_orders"); s.doors = {"E1h": s._hire, "E2": s._hall}
        s.splits = lambda seller: False                                                  # Pay In Parts is switched on by the seller itself
        s.r = Table(db, "lo_outside"); s.charge = lambda seller, amount, cur: 0          # the payment partner's own charge, by its contract; the practice partner takes none
        s.verified = lambda seller, now=None: not platform.seller_bill.stopped(seller, now) and not (s.r.get(seller) or {}).get("stopped")                                                # LynkCheck's own answer is handed in; a seller it stopped gets no new order

    def door(s, earning, f):
        """f(what, part, order): what is price, hold, confirm or release. price gives {"amount", "free_days", "keep_bp"} or None when it cannot be done."""
        if earning not in LM.EARN: raise ValueError(earning)
        s.doors[earning] = f if earning != "E14" else lambda what, part, o: None if part.get("source") not in OWN and not s.p.deliverers.may_deliver(part["seller"], o["now"]) else f(what, part, o)    # only fully verified deliverers

    # ---- hire things and halls
    def _hire(s, what, part, o):
        S = s.p.supply; day = o["day"]; last = o["last"]
        if what == "price":
            n = 0
            for thing, k in part["things"].items():
                x = S.x.get(thing)
                if x is None or x["by"] != part["seller"] or S.free(thing, day, last, o["at"]) < k: return None
                n += x["price"] * k * (last - day + 1)
            return {"amount": n, "free_days": 7, "keep_bp": 0} if n else None
        for thing, k in part["things"].items():
            ref = f"{o['ref']}|{part['id']}|{thing}"
            if what == "hold": S.hold(ref, thing, k, day, last, o["now"])
            elif what == "confirm": S.hold(ref, thing, k, day, last, o["now"]); S.confirm(ref, o["now"])        # a hold that ran out is taken again only while it is free
            else: S.release(ref)
        return True

    def hall(s, m, by, i, x):
        """A hall that a business lets: how many people, its size in centimetres, its price for a day, how long cancelling is free and what is kept after that."""
        s.p.layout_money._may(m, by)
        if any(isinstance(x.get(k), bool) or not isinstance(x.get(k), int) or x[k] < 0 for k in ("most", "w", "h", "price", "free_days", "keep_bp")) or x["keep_bp"] > 10000 or not x["price"]: raise Refused("number")
        s.h.put(f"{m}|{i}", {**{k: x[k] for k in ("most", "w", "h", "price", "free_days", "keep_bp")}, "m": m, "days": {}, "metres": x.get("metres", 0), "stars": x.get("stars", 0), "try": bool(x.get("try"))}); return f"{m}|{i}"

    def halls(s, need, day):
        """Find A Hall For This Layout: where it fits on that day, in the usual order. Nobody pays to stand higher."""
        l = []
        for i, x in s.h.items():
            u = LO.hall_fits(x, need)
            if u is not None and str(day) not in x["days"] and s.verified(x["m"]): l.append({"id": i, "unfit": u, "metres": x["metres"], "price": x["price"], "stars": x["stars"]})
        return LO.best(l)

    def _hall(s, what, part, o):
        x = s.h.get(part["hall"]); d = str(o["day"])
        if x is None or x["m"] != part["seller"]: return None
        ref = f"{o['ref']}|{part['id']}"; mine = x["days"].get(d)
        if what == "price": return None if (mine and mine[0] != ref) or LO.hall_fits(x, o["need"]) is None else {"amount": x["price"], "free_days": x["free_days"], "keep_bp": x["keep_bp"]}
        if what == "hold":
            if mine and mine[0] != ref: raise Refused("taken")
            x["days"] = {**x["days"], d: [ref, "held"]}
        elif what == "confirm":
            if mine and mine[0] != ref: raise Refused("taken")
            x["days"] = {**x["days"], d: [ref, "booked"]}
        elif mine and mine[0] == ref: x["days"] = {k: v for k, v in x["days"].items() if k != d}
        return True

    # ---- the order
    def _get(s, ref):
        r = s.o.get(ref)
        if r is None: raise Refused("none")
        return r

    def _host(s, ref, who):
        r = s._get(ref)
        if r["who"] != who: raise Refused("none")
        return r

    def _do(s, f, *a):
        try: return f(*a)
        except LO.Bad as e: raise Refused(str(e))

    def _ask(s, what, r, i, now): return s.doors[r["extra"][i]["earning"]](what, {**r["extra"][i], "id": i}, {"ref": r["ref"], "day": r["day"], "last": r["last"], "need": r["need"], "at": now, "now": now})

    def _part(s, r, i, x, now, instead=""):
        if x["earning"] not in s.doors: raise Refused("soon")                            # no service or partner there yet: said so, never invented
        if not s.p.layout_links.may(r["layout"][0] if r["layout"] else None, x["earning"]) or not s.p.layout_links.may(x["seller"], x["earning"]): raise Refused("off")     # the business switched this off
        if not s.verified(x["seller"], now): raise Refused("not_verified")
        if (s.p.c.profile(x["seller"]).get("currency") or r["cur"]) != r["cur"]: raise Refused("currency")                                 # a price is never read in another currency
        if x["earning"] == "E14": x = {**x, "source": "own_link" if x["seller"] == (r["extra"].get(x.get("of")) or {}).get("seller") else "lynkbooking"}      # the hirer's own people: no share
        r["extra"] = {**r["extra"], i: {k: v for k, v in x.items() if k != "pay"}}; p = s._ask("price", r, i, now)
        if not p: raise Refused("cannot")
        if p.get("yes"): r["ahead"] = {**r.get("ahead", {}), i: p["yes"]}                 # the seller said yes when it listed this, to the share that it saw there
        r["counts"] = {**r.get("counts", {}), i: {"guests": p.get("guests", 0), "tickets": p.get("tickets", 0)}}
        return LO.part(i, x["earning"], x["seller"], p["amount"], x.get("pay", "online") if p["amount"] else "cash", max(0, r["day"] - p["free_days"]), p["keep_bp"], x.get("of", ""), instead)

    def make(s, ref, who, day, need, area, parts, cur="USD", last=None, layout=None, now=None):
        """parts: {id: {"earning", "seller", "pay", "of", and "things" or "hall" or what its door needs}}. need: people, w, h."""
        t = int(time.time() if now is None else now); last = day if last is None else last
        if s.o.get(ref) is not None: raise Refused("used")
        if day < t // 86400 or not day <= last < day + 60: raise Refused("days")
        r = {"ref": ref, "who": who, "day": day, "last": last, "need": {k: need[k] for k in ("people", "w", "h")}, "area": area.strip()[:60], "extra": dict(parts), "layout": layout, "order": None, "cur": cur}
        l = [s._part(r, i, x, t) for i, x in parts.items()]; r["order"] = s._do(LO.order, ref, cur, l); s.o.put(ref, r); return dict(r["order"])

    def send(s, ref, who, now=None):
        t = int(time.time() if now is None else now); r = s._host(ref, who); new = [p["id"] for p in r["order"]["parts"] if p["state"] == "chosen"]; o = s._do(LO.ask, r["order"]); held = []
        try:
            for i in new: s._ask("hold", r, i, t); held.append(i)
        except Refused:
            for i in held: s._ask("release", r, i, t)
            raise
        for p in o["parts"]:
            if p["id"] in new: s.p.layout_money.offer(f"{ref}|{p['id']}", p["seller"], p["earning"], p["amount"], o["cur"], p["pay"], r["extra"][p["id"]].get("source", "lynkbooking"), s.charge(p["seller"], p["amount"], o["cur"]), now=t, **r.get("counts", {}).get(p["id"], {}))
        r["order"] = o
        for i in new:
            if i in r.get("ahead", {}):
                k = f"{ref}|{i}"; m = LO._get(r["order"], i)["seller"]
                if s.p.shared.role(m, r["ahead"][i]) in MAY: s.reply(m, r["ahead"][i], k, s.p.layout_money.o.get(k)["share"], True, t)
        return dict(s._get(ref)["order"])

    def asked(s, m, by):
        """What a seller sees of the orders that came to it: counts, date, area and its own figures. Nobody's name."""
        s.p.layout_money._may(m, by); out = []
        for ref, r in s.o.items():
            for p in r["order"]["parts"]:
                if p["seller"] == m and p["state"] not in ("chosen",): out.append({"ref": f"{ref}|{p['id']}", "earning": p["earning"], "day": r["day"], "last": r["last"], "area": r["area"], "people": r["need"]["people"], "things": r["extra"][p["id"]].get("things", {}), "state": p["state"], "terms": {k: s.p.layout_money.o.get(f"{ref}|{p['id']}")[k] for k in ("price", "charge", "share", "gets")}})
        return out

    def reply(s, m, by, ref, share, yes=True, now=None):
        """The seller's own yes, to exactly the share that was shown; or its no, which gives the day free again."""
        t = int(time.time() if now is None else now); ref, i = ref.rsplit("|", 1); r = s._get(ref); p = s._do(LO._get, r["order"], i)
        if p["seller"] != m: raise Refused("none")
        if yes: s.p.layout_money.yes(f"{ref}|{i}", m, by, share, t)
        else: s.p.layout_money._may(m, by)
        was = {q["id"]: q["state"] for q in r["order"]["parts"]}; r["order"] = s._do(LO.reply, r["order"], i, yes); s._freed(r, was, t); return dict(r["order"])

    def _freed(s, r, was, t):
        for q in r["order"]["parts"]:
            if q["state"] in LO.ENDED and was.get(q["id"]) not in LO.ENDED: s._ask("release", r, q["id"], t)

    def plans(s, ref, buyer, parts=None, now=None):
        """What is taken and when, for each part that is paid online, by the ways of the buyer's and the seller's country. parts: {id: how many}, where the seller offers it."""
        t = int(time.time() if now is None else now); r = s._get(ref); c = lambda m: s.p.c.profile(m)["country"]  # noqa: E731
        return {p["id"]: s.p.layout_ways.plan(buyer, c(p["seller"]), p["amount"], t // 86400, r["day"], (parts or {}).get(p["id"], 0), s.splits(p["seller"])) for p in r["order"]["parts"] if p["state"] == "agreed" and p["pay"] == "online"}

    def pay(s, ref, who, seen, now=None, buyer=None, parts=None, notice_seen=False):
        """The host pays the total that stood on the screen, by the plans that stood there too. Returns what goes to the partner now; parts paid in person are booked now."""
        t = int(time.time() if now is None else now); r = s._host(ref, who); plans = s.plans(ref, buyer or None, parts, t) if buyer is not None else {}
        if not notice_seen and any(x["in_parts"] and x["setting"]["parts"]["notice"] for x in plans.values()): raise Refused("notice")
        o = {**r["order"], "parts": [{**p, "now": plans[p["id"]]["takes"][0]["amount"] if p["id"] in plans else p["now"]} for p in r["order"]["parts"]]}; o = s._do(LO.pay, o, seen)
        for i, x in plans.items(): k = f"{ref}|{i}"; s.p.layout_ways.drop(k); s.p.layout_ways.agree(k, who, x, s.p.layout_money._sale(k)["share"], True, t)
        for p in o["parts"]:
            if p["state"] in ("waiting", "booked"): s._ask("hold" if p["state"] == "waiting" else "confirm", r, p["id"], t)
        r["order"] = o; s._kept(r, t); return o["due"]

    def paid(s, ref, answer, amount, now=None):
        """The partner's own answer, once. What can no longer be given is owed back at once, and the rest is booked."""
        t = int(time.time() if now is None else now); r = s._get(ref); was = r["order"]; wait = [p["id"] for p in was["parts"] if p["state"] == "waiting"]; late = [p["id"] for p in was["parts"] if p.get("late")]
        o = s._do(LO.paid, was, answer, amount)
        if o is was: return dict(was)
        for p in o["parts"]:
            if p["id"] in wait + late:
                k = f"{ref}|{p['id']}"; a = s.p.layout_ways.a.get(k); first = k
                if a is not None and not a["ended"]: s.p.layout_ways.taken(k, 0, a["takes"][0]["amount"]); first = s.p.layout_money.split(k, [{"how": {"online": "online", "person": "cash"}[x["how"]], "amount": x["amount"], "share": x["share"]} for x in a["takes"]])[0]
                s.p.layout_money.paid(first, f"{answer}|{p['id']}", LO.first(p), t)
        for i in wait:
            try: s._ask("confirm", r, i, t)
            except Refused: o = LO.fail(o, i)
        r["order"] = o; s._kept(r, t); return dict(o)

    def take(s, ref, i, k, answer, amount, now=None):
        """The partner's yes for a later part of the price, on its own day."""
        r = s._get(ref); key = f"{ref}|{i}"; o = s._do(LO.took, r["order"], i, answer, amount)
        if o is not r["order"]: s.p.layout_ways.taken(key, k, amount); s.p.layout_money.paid(f"{key}#{k}", answer, amount, now); r["order"] = o
        return dict(o)

    def not_paid(s, ref):
        r = s._get(ref)
        for p in r["order"]["parts"]:
            if p["state"] == "waiting": s.p.layout_ways.drop(f"{ref}|{p['id']}")
        r["order"] = LO.unpaid(r["order"]); return dict(r["order"])

    def _kept(s, r, t):
        """F1: a layout through which something was booked is kept free for a year after the event."""
        if r["layout"] and any(p["state"] == "booked" for p in r["order"]["parts"]): m, i = r["layout"]; s.p.saved_layouts.booked(m, i, (r["last"] + 1) * 86400)

    def _ended(s, r, f, t, *a):
        was = {q["id"]: q["state"] for q in r["order"]["parts"]}; r["order"] = s._do(f, r["order"], *a); s._freed(r, was, t); return dict(r["order"])

    def fail(s, ref, m, by, i, now=None):
        """The seller itself says that it cannot do it. All of this part is owed back; the others stay."""
        r = s._get(ref); s.p.layout_money._may(m, by)
        if LO._get(r["order"], i)["seller"] != m: raise Refused("none")
        a = s.p.layout_ways.a.get(f"{ref}|{i}")
        if a is not None: r["owes"] = {**r.get("owes", {}), i: s.p.layout_ways.failed(f"{ref}|{i}")["owes"]}     # what the partner no longer keeps is the seller's own debt to the host
        return s._ended(r, LO.fail, int(time.time() if now is None else now), i)

    def cancel(s, ref, who, i, now=None):
        t = int(time.time() if now is None else now); o = s._ended(s._host(ref, who), LO.cancel, t, i, t // 86400); s.p.layout_ways.end(f"{ref}|{i}"); s._fee(ref, o, i, t); return o

    def withdraw(s, ref, who, i, now=None):
        """A country's right to step back from paying in parts within its days: all of it goes back, whatever the seller's own rule says."""
        t = int(time.time() if now is None else now); r = s._host(ref, who); s.p.layout_ways.withdraw(f"{ref}|{i}", who, t); return s._ended(r, LO.fail, t, i)

    # ---- when it was not as promised
    def dispute(s, ref, who, i, asks, why="", now=None):
        """The host says within a week that something was not as promised, and how much should come back. The share of this part is held until they agree. The words stay here."""
        t = int(time.time() if now is None else now); r = s._host(ref, who); p = s._do(LO._get, r["order"], i)
        if p["pay"] != "online": raise Refused("how")
        if p["state"] not in ("booked", "done") or (r.get("talks") or {}).get(i) or not r["day"] <= (t + LM.ZONE) // 86400 <= r["last"] + LM.LM["disputes"]["days"]: raise Refused("late")
        if not LM._whole(asks) or not 0 < asks <= p["taken"]: raise Refused("number")
        r["talks"] = {**(r.get("talks") or {}), i: {"asks": asks, "offers": 0, "state": "open", "at": t, "why": why.strip()[:300]}}; [s.p.layout_money.hold(k, True, t) for k in s.p.layout_money.parts(f"{ref}|{i}")]; return dict(r["talks"][i])

    def _talk(s, r, i, *states):
        x = (r.get("talks") or {}).get(i)
        if x is None or x["state"] not in states: raise Refused("state")
        return x

    def answer(s, ref, m, by, i, amount, now=None):
        """The seller gives back all that was asked, which ends it, or offers less, which the host may take or leave to LynkOmni."""
        s.p.layout_money._may(m, by); r = s._get(ref); x = s._talk(r, i, "open", "offered")
        if LO._get(r["order"], i)["seller"] != m: raise Refused("none")
        if not LM._whole(amount) or amount > x["asks"]: raise Refused("number")
        if amount == x["asks"]: return s._settle(r, i, amount, now)
        r["talks"] = {**r["talks"], i: {**x, "offers": amount, "state": "offered"}}; return dict(r["talks"][i])

    def take_offer(s, ref, who, i, now=None): r = s._host(ref, who); return s._settle(r, i, s._talk(r, i, "offered")["offers"], now)

    def decide(s, ref, i, amount, now=None):
        """A person at LynkOmni decides when the two do not agree; the Control Center's own role check stands before it."""
        r = s._get(ref); x = s._talk(r, i, "open", "offered")
        if not LM._whole(amount) or not x["offers"] <= amount <= x["asks"]: raise Refused("number")
        return s._settle(r, i, amount, now)

    def _settle(s, r, i, amount, now):
        t = int(time.time() if now is None else now); o = r["order"] if LO._get(r["order"], i)["state"] == "done" else s._do(LO.done, r["order"], i); k = f"{r['ref']}|{i}"
        r["order"] = s._do(LO.give, o, i, amount) if amount else o; r["talks"] = {**r["talks"], i: {**r["talks"][i], "gives": amount, "state": "settled"}}; [s.p.layout_money.hold(q, False, t) for q in s.p.layout_money.parts(k)]; s._each_done(r["ref"], i, t); return dict(r["talks"][i])

    def outside(s, ref, who, i, now=None):
        """The host says that a seller asked to be paid outside LynkOmni. A person at LynkOmni looks at it; nothing happens to the seller by itself."""
        r = s._host(ref, who); p = s._do(LO._get, r["order"], i)
        if p["state"] == "chosen": raise Refused("state")
        x = s.r.get(p["seller"]) or {"said": {}, "warned": 0, "stopped": 0}; s.r.put(p["seller"], {**x, "said": {**x["said"], f"{ref}|{i}": int(time.time() if now is None else now)}}); return True

    def outside_true(s, seller, now=None):
        """A person at LynkOmni found it true: a warning first; when it is true again for a later order, no new customers come through LynkOmni. What is booked stays booked."""
        t = int(time.time() if now is None else now); x = s.r.get(seller)
        if x is None or not any(at > x["warned"] for at in x["said"].values()): raise Refused("none")
        x["stopped" if x["warned"] else "warned"] = t
        if not x["stopped"]: s.p.notifier.notify("layout_pay_inside", seller, f"outside:{seller}:{t}", t, record=seller, facts={})
        return "stopped" if x["stopped"] else "warned"

    def outside_over(s, seller): x = s.r[seller]; x["stopped"] = 0; return True                    # a person at LynkOmni lets it sell again

    def lapsed(s, ref, i, now):
        """A part stayed unpaid for three days: the same as a cancelling on that day."""
        t = int(now); r = s._get(ref)
        if LO._get(r["order"], i)["state"] == "booked": o = s._ended(r, LO.cancel, t, i, t // 86400); s._fee(ref, o, i, t)

    def _fee(s, ref, o, i, now):
        """What a seller keeps after a late cancelling is its own from that day, and so is LynkOmni's part of it."""
        p = LO._get(o, i)
        if p["state"] == "cancelled" and p["owed"] == p["back"] < p["amount"] and p["pay"] == "online": s._each_done(ref, i, now)

    def _each_done(s, ref, i, now): [s.p.layout_money.done(k, now) for k in s.p.layout_money.parts(f"{ref}|{i}")]
    def owed(s, ref): return [[p["id"], p["owed"] - p["back"]] for p in s._get(ref)["order"]["parts"] if p["owed"] > p["back"]]

    def given_back(s, ref, i, answer, amount, now=None):
        """The partner's answer to a refund of one part: LynkOmni's share goes back in the same step."""
        r = s._get(ref); o = s._do(LO.given_back, r["order"], i, answer, amount)
        if o is not r["order"]:
            left = amount
            for k in reversed(s.p.layout_money.parts(f"{ref}|{i}")):                      # the last money first, take by take
                x = s.p.layout_money._sale(k); n = min(left, x["amount"] - x["refunded"]) if x["live"] and x["channel"] == 1 else 0
                if n: s.p.layout_money.given_back(k, f"{answer}|{k}", n, now); left -= n
            r["order"] = o; s._fee(ref, o, i, now)
        return dict(o)

    def done(s, ref, i, now=None): r = s._get(ref); r["order"] = s._do(LO.done, r["order"], i); s._each_done(ref, i, now); return dict(r["order"])

    def replace(s, ref, who, i, new, x, now=None):
        """Another seller for a part that failed or was refused. It is chosen and priced here, and sent only when the host presses send again."""
        t = int(time.time() if now is None else now); r = s._host(ref, who); p = s._part(r, new, x, t, i); r["order"] = s._do(LO.replace, r["order"], i, p); return dict(r["order"])
