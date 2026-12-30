"""One order on LynkBooking in the cloud (section 8; blueprint 64.12.12): what the full pages of tours, tables, visits, classes, halls and stays need beside a single booking
(services/bookings.py), whose engine alone says what is free and what it costs.

- Several bookings of one business (three rooms, eight weeks of a class) are held together or not at all, and paid in one payment.
- A change that costs more, something added and something extra afterwards count only when the partner confirmed the money. If the place went meanwhile, all of it is owed back.
- The customer sees the price first: another price than the one that was seen changes nothing and is said.
- What a business writes about its offer, and questions before booking. Words lie in the vault; who asked is never told to anybody else.
- What a person saved, on their own account: only the offer, until they take it off.

Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}."""
import hashlib
import json
import os

from core import bookings as B
from core import chat as CH
from core import outlinks
from services.booking_talk import code_words
from services.improvements import Table

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "offers.v1.json"), encoding="utf-8") as f:
    OF = json.load(f)
MOST = max(OF["weeks"])                                              # bookings in one order
KINDS = ("order", "add", "move", "tip", "group")                              # what a link of ours pays for
PAGE = {"cat": 40, "about": 2000, "meet": 300, "area": 80, "film": 300}            # a business's words about its offer, and how long each may be
LISTS = {"facts": 30, "langs": 60, "inside": 30, "outside": 30, "bring": 30, "rules": 30, "with": 20}
SAVED_MOST, ASKS_MOST, ASKED_A_DAY, KEPT = 200, 100, 10, 180 * B.DAY  # questions older than half a year and never answered are gone


def film_ok(x):
    """The address of a film or trailer, outside LynkOmni: only a safe web address that looks like no other site. It opens in a new tab after the leaving notice; nothing of it loads on our page."""
    c = outlinks.classify(x); return x.startswith("https://") and c["ok"] and not c["inside"] and not c["look_alike"]


class BookingOrders:
    def __init__(s, live):
        s.b, s.p = live, live.p; db = s.p.c.store.db
        s.o, s.pages, s.asks, s.kept = Table(db, "bo_orders"), Table(db, "bo_pages"), Table(db, "bo_asks"), Table(db, "bo_saved")
        live.money.apps["order"] = s._lent
        s.ops = {"order": s._order, "order_pay": s._pay, "order_book": s._book, "cost": s._cost, "order_cancel": s._cancel, "seen_change": s._change, "order_more": s._more, "add": s._add, "tip": s._tip, "ticket": s._ticket,
                 "adds": lambda e, m, who, a: e.set_adds(a["service"], a["adds"], who), "page": s._page, "ask_first": s._ask_first, "answers_first": s._answers, "ways": s._ways, "cover": s._cover, "lend": s._lend, "gift_worth": s._gift_worth, "order_gift": s._gift, "gift_return": s._gift_return, "answer_first": s._answer, "asked_first": s._asked}

    # ---- several bookings, one order
    def _mine(s, e, m, who, a):
        """The bookings a call is about: a whole order, or a single booking. Only of this person."""
        refs = [a["booking"]] if a.get("booking") else s._of(m, who, a["order"])["refs"]; l = [e.get(s.b._own(e, m, {"booking": r})) for r in refs]
        if any(b["customer"] != who for b in l): raise KeyError("another person's booking")
        return s._still(l)

    @staticmethod
    def _still(l):
        """A room that was given up stands in no one's way: the order is what is left of it."""
        return [b for b in l if b["state"] not in ("released", "cancelled")] or l

    def orders_of(s, m, who):
        """The person's own orders here: which bookings belong together, and who paid a part.
        `gone`: rooms that were given up, whose money is still part of the order."""
        e = s.b.engine(m); on = lambda r: [b["told"]["id"] for b in s._still([e.get(s.b._own(e, m, {"booking": x})) for x in r["refs"]])]
        return [{"id": k.split("|", 1)[1], "refs": (l := on(r)), "gone": [x for x in r["refs"] if x not in l], "parts": s.b._parts(m, f"order:{k.split('|', 1)[1]}"), **s.b.money.card("order", m, k.split("|", 1)[1])} for k, r in s.o.items() if k.startswith(m + "|") and r["who"] == who and "refs" in r]

    def _of(s, m, who, i):
        r = s.o.get(f"{m}|{i}")
        if r is None or r["who"] != who: raise KeyError("no such order")
        return r

    def _order(s, e, m, who, a):
        """key: the page's own word for this try; the same press twice is one order."""
        key, l = str(a["key"])[:60], list(a["list"]); i = hashlib.sha256(f"{m}|{who}|{key}".encode()).hexdigest()[:32]
        if s.o.get(f"{m}|{i}") is not None: return s._shown(i, s._mine(e, m, who, {"order": i}))
        if not key or not 1 <= len(l) <= MOST or len({(e.service(x["service"]) or {}).get("currency") for x in l}) != 1: return B.no("order")
        got = []
        for n, x in enumerate(l):
            r = s.b._hold(e, m, who, {"service": x["service"], "ask": x["ask"], "source": a.get("source")})
            if not r["ok"]:
                for had in got: e.cancel(had["id"], "customer", who)
                return {**r, "at": n}
            got.append(list(e.s["bookings"].values())[-1])
        s.o.put(f"{m}|{i}", {"m": m, "who": who, "refs": [b["told"]["id"] for b in got]}); return s._shown(i, got)

    @staticmethod
    def _shown(i, l):
        return {"ok": True, "order": i, "bookings": [{"id": b["told"]["id"], "state": b["state"], "quote": b["quote"]} for b in l], "total": sum(b["quote"]["total"] for b in l), "until": min((b["until"] for b in l if b["until"]), default=None)}

    def _pay(s, e, m, who, a):
        """What is open of the whole order, by one person or in parts. Only the partner's answer books it."""
        l, n, M = s._mine(e, m, who, a), a.get("n", 1), s.b.money
        if not B.whole(n) or not 1 <= n <= B.R["plus"]["share_max"]: return B.no("guests")
        if M.asks("order", m, a.get("order") or ""): return B.no("lender_asked")
        if any(b["state"] not in ("held", "confirmed") or (b["state"] == "held" and not e._held(b)) for b in l): return B.no("hold_over")
        if n > 1:
            if any(b["paid"] or b["state"] != "held" for b in l): return B.no("state")
            for b in l: e.keep(b["id"], who)
        parts = {b["told"]["id"]: x for b in l if (x := b["quote"]["total"] - e.paid_in(b) + e.given_back(b)) > 0}
        if not parts: return B.no("nothing_due")
        i = a.get("order") or a["booking"]; return s._link(m, "order", i, sum(parts.values()) + (M.due("order", m, i) if a.get("order") else 0), min(b["until"] or b["from"] for b in l), who, {"parts": parts}, n)

    def _link(s, m, kind, i, amount, until, who, x, n=1):
        """One payment of ours on LynkCart's own page. The newest asking counts: an older one that nobody paid stops."""
        L, k = s.p.booking_links, f"{kind}:{i}"
        if not L.drop(m, k, who, s.b.t): return B.no("state")
        try: got = L.make(m, k, amount, until, who, people=[str(j + 1) for j in range(n)] if n > 1 else None, now=s.b.t)
        except (ValueError, KeyError): return B.no("cannot_pay")
        s.o.put(f"{m}|{k}", {"m": m, "who": who, **x}); return {"ok": True, "wait": k, "amount": amount, "pay": got["code"], "until": until}

    def paid(s, m, what, i):
        """Every part of one of our links is in, on the provider's own answer."""
        e, r, ref = s.b.engine(m), s.o.get(f"{m}|{what}:{i}"), s.p.booking_links.t.get(f"{m}|{what}:{i}")["parts"][-1]["ref"]
        if r is None: return
        if what in ("order", "group"):
            for pub, n in r["parts"].items(): e.paid(s.b._own(e, m, {"booking": pub}), n, ref)
            s.b.money.paid("order", m, i, ref, s.b.t)
        elif what == "tip": e.paid(s.b._own(e, m, {"booking": i}), r["amount"], ref)
        else:                                                        # a change or something added: done now, and what cannot be done any more is owed back
            for pub, ask, n in r["asks"]:
                j = s.b._own(e, m, {"booking": pub}); got = e.change(j, ask, r["who"])
                if n: e.paid(j, n, ref)
                r["done"] = [*(r.get("done") or []), got["ok"]]
            s.o.put(f"{m}|{what}:{i}", r)
        s.b._done(m, e)

    def _book(s, e, m, who, a):
        """Paid there: all of it is booked now, or nothing."""
        l = [b for b in s._mine(e, m, who, a) if b["state"] not in ("confirmed", "asked")]
        if not l or any(not e._held(b) for b in l): return B.no("hold_over")
        if a.get("later") is True:                                   # nothing today: due on its day, or it ends and costs nothing (services/booking_stay.py)
            if s.b.stays.due(e, l) is None: return B.no("too_near")
            for b in l: b["later"] = True
            out = [s.b._out(e, e.book(b["id"])) for b in l]; return {"ok": True, "bookings": [{"id": x["id"], "state": x["state"], "code": x.get("code")} for x in out]}
        if any(b["quote"]["total"] and (not e.service(b["service"])["cash"] or e.paid_in(b) < (b["quote"]["total"] if b["quote"]["rule"] == "fixed" else b["quote"]["deposit"])) for b in l): return B.no("pay_first")
        out = [s.b._out(e, e.book(b["id"])) for b in l]; return {"ok": True, "bookings": [{"id": x["id"], "state": x["state"], "code": x.get("code")} for x in out]}

    # ---- the price first, then the yes
    def _cost(s, e, m, who, a):
        """What cancelling costs now, and what comes back."""
        l = s._mine(e, m, who, a); fee = [0 if b["state"] in ("held", "asked") else min(e.fee_now(b), b["quote"]["total"]) for b in l]
        if any(b["state"] not in ("held", "asked", "confirmed") or b["from"] <= s.b.t for b in l): return B.no("state")
        return {"ok": True, "fee": sum(fee), **({"helps": n} if (n := s.b.money.helps("order", m, s._last(e, m, who, a) or "", sum(fee), s.b.t)) else {}), "back": sum(max(0, e.paid_in(b) - e.given_back(b) - f) for b, f in zip(l, fee))}

    def _cancel(s, e, m, who, a):
        c = s._cost(e, m, who, a)
        if not c["ok"]: return c
        if a.get("back") != c["back"]: return B.no("changed", back=c["back"], fee=c["fee"])
        for b in s._mine(e, m, who, a): e.cancel(b["id"], "customer", who)
        if (i := s._last(e, m, who, a)): s.b.money.cancelled("order", m, i, sum(e.get(s.b._own(e, m, {"booking": r}))["fee"] or 0 for r in s._of(m, who, i)["refs"]), s.b.t)
        return c
    def _last(s, e, m, who, a):
        """The order this ends, with the last of its bookings; None: something of it stays."""
        on = lambda r: e.get(s.b._own(e, m, {"booking": r}))["state"] not in ("released", "cancelled") and r != a.get("booking")
        return a["order"] if a.get("order") else next((k.split("|", 1)[1] for k, r in s.o.items() if k.startswith(m + "|") and r["who"] == who and a["booking"] in r.get("refs", []) and not any(on(x) for x in r["refs"])), None)

    # ---- the cover, a lender and a gift, before it is paid (services/booking_money.py)
    def _x(s, e, m, who, a):
        l = s._mine(e, m, who, {"order": a["order"]}); return {"app": "order", "m": m, "id": a["order"], "who": who, "total": sum(b["quote"]["total"] for b in l), "open": sum(b["quote"]["total"] - e.paid_in(b) + e.given_back(b) for b in l), "currency": l[0]["quote"]["currency"], "from": min(b["from"] for b in l), "until": min(b["until"] or b["from"] for b in l), "held": all(b["state"] == "held" and e._held(b) for b in l), "free": min((q["free_until"] or 0) if (q := b["quote"])["late_fee"] else b["from"] for b in l), "now": s.b.t}
    def _ways(s, e, m, who, a): return {"ok": True, **s.b.money.ways(s._x(e, m, who, a))}
    def _cover(s, e, m, who, a):
        if s.p.booking_links.state(m, f"order:{a['order']}") and not s.p.booking_links.drop(m, f"order:{a['order']}", who, s.b.t): return B.no("state")
        return s.b.money.cover(s._x(e, m, who, a), a.get("price"))
    def _lend(s, e, m, who, a):
        x = s._x(e, m, who, a); r = s.b.money.lend(x, a["plan"], a.get("yes"))
        if r["ok"]:
            for b in s._mine(e, m, who, {"order": a["order"]}): e.keep(b["id"], who)
        return r
    def _lent(s, m, i, amount, reference, now):
        """The lender paid the business: the same as any other payment, or nothing at all when the place is gone."""
        s.b.t = int(now); e = s.b.engine(m); e.tick(); r = s.o.get(f"{m}|{i}"); l = [e.get(s.b._own(e, m, {"booking": b})) for b in r["refs"]]
        ok = all(b["state"] == "held" for b in l) and sum(b["quote"]["total"] - e.paid_in(b) for b in l) == amount
        if ok:
            for b in l: e.paid(b["id"], b["quote"]["total"] - e.paid_in(b), reference)
        s.b._done(m, e); return ok
    def _gift_worth(s, e, m, who, a):
        g = e.plus._gift(s.b._typed(a["code"])); return {"ok": True, "amount": g["amount"], "until": g["until"]} if g and g["paid"] and not g["used"] and s.b.t <= g["until"] and g["currency"] == a["currency"] else B.no("no_gift")
    def _gift(s, e, m, who, a):
        """A gift pays as much of the order as it can; what is over stays on a new code, given once."""
        code, paid, left = s.b._typed(a["code"]), 0, 0; l = [b for b in s._mine(e, m, who, a) if b["state"] == "held" and e._held(b) and b["quote"]["total"] > e.paid_in(b)]
        if not l or s.b.money.asks("order", m, a["order"]): return B.no("state")
        if not s.p.booking_links.drop(m, f"order:{a['order']}", who, s.b.t): return B.no("state")
        for b in l:
            had, rest = e.paid_in(b), s.b.code(); r = e.plus.use_gift(b["id"], code, rest)
            if not r["ok"]: return r if not paid else {"ok": True, "paid": paid, "left": 0}
            paid += e.paid_in(b) - had; left = r["rest"]; code = rest
            if not left: break
        return {"ok": True, "paid": paid, "left": left, **({"gift": code} if left else {})}
    def _gift_return(s, e, m, who, a):
        """What a gift paid for something that is not taken comes back as gifts, never as money."""
        out = []
        for i in s._of(m, who, a["order"])["refs"]:
            c = s.b.code(); r = e.plus.gift_back(s.b._own(e, m, {"booking": i}), c)
            if r["ok"]: out.append({"code": c, "amount": e.s["plus"]["gifts"][r["id"]]["amount"]})
        return {"ok": True, "gifts": out} if out else B.no("nothing_owed")

    def _change(s, e, m, who, a):
        """Another day, time or number for every booking of it; `now`: the new price that was seen. Without it the price is only told."""
        l, asks = s._mine(e, m, who, a), [{**s.b._ask({"ask": x}), **({"service": x["service"]} if x.get("service") else {})} for x in a["asks"]]
        if len(l) != len(asks) or any(not x or "adds" in x for x in asks): return B.no("order")
        return s._look(e, m, who, a, l, asks, "move")

    def _more(s, e, m, who, a):
        """One more booking for an order that is booked, such as another room: its whole price first, then held until it is paid like the rest."""
        l, x = s._mine(e, m, who, a), a["one"]; v = e.service(x["service"]); q = s.b._price(e, m, who, {"service": x["service"], "ask": x["ask"]})
        if not q["ok"]: return q
        if q["why_not"] or v["currency"] != l[0]["quote"]["currency"] or len(l) >= MOST: return B.no(q["why_not"] or "order")
        if any(b["state"] != "confirmed" for b in l): return B.no("state")
        was = sum(b["quote"]["total"] for b in l); tell = {"was": was, "now": was + q["quote"]["total"], "ask": q["quote"]["total"]}
        if a.get("now") is None: return {"ok": True, **tell}
        if a["now"] != tell["now"]: return B.no("changed", **tell)
        r = s.b._hold(e, m, who, {"service": x["service"], "ask": x["ask"], "source": "lynkbooking", "key": a.get("key")})
        if not r["ok"]: return r
        k, o = f"{m}|{a['order']}", s._of(m, who, a["order"]); pub = list(e.s["bookings"].values())[-1]["told"]["id"]
        if pub not in o["refs"]: s.o.put(k, {**o, "refs": [*o["refs"], pub]})
        return {"ok": True, **tell, "held": True}

    def _add(s, e, m, who, a):
        """More of what the business sells with it. What was bought before stays."""
        l = s._mine(e, m, who, a); return s._look(e, m, who, a, l, [{"adds": s.b._ask({"ask": {"adds": a["adds"]}})["adds"]}] + [{"adds": b["ask"].get("adds") or []} for b in l[1:]], "add")

    def _look(s, e, m, who, a, l, asks, what):
        got = [e.can_move(b["id"], x, who) for b, x in zip(l, asks)]; bad = next((g for g in got if isinstance(g, str)), None)
        if bad: return B.no(bad)
        was, now = sum(b["quote"]["total"] for b in l), sum(g["total"] for g in got); more = [max(0, min(g["total"] - b["quote"]["total"], g["total"] - e.paid_in(b) + e.given_back(b))) if e.paid_in(b) else (0 if s.b.stays.in_time(g) else g["total"]) if b.get("later") else 0 if e.service(x.get("service") or b["service"])["cash"] or not x.get("service") else g["total"] for b, g, x in zip(l, got, asks)]; tell = {"was": was, "now": now, "ask": sum(more)}
        if a.get("now") is None: return {"ok": True, **tell}
        if a["now"] != now: return B.no("changed", **tell)
        if sum(more): return s._link(m, what, a.get("order") or a["booking"], sum(more), min(s.b.t + B.R["hold"]["pay_s"], *(b["from"] for b in l)), who, {"asks": [[b["told"]["id"], x, n] for b, x, n in zip(l, asks, more)]}) | tell
        for b, x in zip(l, asks):
            if not e.change(b["id"], x, who)["ok"]: raise ValueError("it changed meanwhile")          # nothing is half done
        return {"ok": True, **tell, "done": True}

    def _tip(s, e, m, who, a):
        r = e.tip(s.b._own(e, m, a), a["amount"], who); return r if not r["ok"] else s._link(m, "tip", a["booking"], a["amount"], s.b.t + B.DAY, who, {"amount": a["amount"]})

    def _ticket(s, e, m, who, a):
        """The code of the person's own ticket for the phone in their hand: a fresh one each time, and the one before stops opening doors."""
        b = s._mine(e, m, who, {"booking": a["booking"]})[0]; return {"ok": True, "id": a["booking"], "code": e._ticket(b)} if b["state"] == "confirmed" else B.no("state")

    # ---- what a business writes about its offer
    def _page(s, e, m, who, a):
        """Kept beside the service. Its price, times and places are never written here: those are the service's own."""
        if not e.may(who, "set_up") or not e.service(a["service"]): return B.no("not_allowed")
        x, w = a["page"], (e.service(a["service"]).get("listed") or {}).get("svc") or a.get("svc") or a["page"].get("svc")
        if set(x) - {*PAGE, *LISTS, "from_age", "later", "svc"} or any(not isinstance(x.get(k, ""), str) or len(x.get(k, "")) > n for k, n in PAGE.items()): return B.no("page")
        if any(not isinstance(x.get(k, []), list) or len(x.get(k, [])) > n or any(not isinstance(y, str) or not y.strip() or len(y) > 200 for y in x.get(k, [])) for k, n in LISTS.items()): return B.no("page")
        if w not in OF["ways"] or (x.get("cat") and x["cat"] not in OF["cats"][w]) or set(x.get("facts", [])) - set(OF["facts"][w]) or not B.whole(x.get("from_age", 0)) or x.get("from_age", 0) > 21: return B.no("page")
        if x.get("later", False) not in (True, False): return B.no("page")
        if x.get("film") and not film_ok(x["film"]): return B.no("link")
        s.pages.put(f"{m}|{a['service']}", {**x, "svc": w}); return {"ok": True}

    def page_of(s, m, service):
        r = s.pages.get(f"{m}|{service}"); return None if r is None else dict(r)

    # ---- questions before booking
    def _ask_first(s, e, m, who, a):
        """Anybody signed in asks; the business answers, and only then others read both, never who asked."""
        w, key = str(a["words"]).strip()[:500], str(a["key"])[:60]; mine = [r for k, r in s.asks.items() if r["who"] == who and s.b.t - r["t"] < B.DAY]
        if not w or not key or not e.service(a["service"]): return B.no("name")
        i = hashlib.sha256(f"{m}|{who}|{key}".encode()).hexdigest()[:24]
        if s.asks.get(i) is not None: return {"ok": True, "id": i}
        if len(mine) >= ASKED_A_DAY: return B.no("too_many")
        s.asks.put(i, {"m": m, "service": a["service"], "who": who, "t": s.b.t, "q": s.b._keep(m, "booking_question", CH.mask(w, code_words(a.get("lang") or "en"))["text"]), "a": None, "at": None}); return {"ok": True, "id": i}

    def _words(s, r, mine=False): return {"q": s.p.vault.get(r["q"]), "a": s.p.vault.get(r["a"]) if r["a"] else None, "t": r["t"], **({"mine": True} if mine else {})}
    def _answers(s, e, m, who, a):
        l = [(i, r) for i, r in s.asks.items() if r["m"] == m and r["service"] == a["service"] and (r["a"] or r["who"] == who)]; return {"ok": True, "asks": [{"id": i, **s._words(r, r["who"] == who)} for i, r in l[-ASKS_MOST:]]}
    def _asked(s, e, m, who, a):
        """What waits for an answer, for a desk."""
        if not e.may(who, "desk"): return B.no("not_allowed")
        return {"ok": True, "asks": s.waiting(m)}
    def waiting(s, m): return [{"id": i, "service": r["service"], **s._words(r)} for i, r in s.asks.items() if r["m"] == m and not r["a"]][-ASKS_MOST:]

    def _answer(s, e, m, who, a):
        r, w = s.asks.get(a["id"]), str(a["words"]).strip()
        if not e.may(who, "desk") or r is None or r["m"] != m: return B.no("not_allowed")
        if not w: return B.no("name")
        old, r["a"], r["at"] = r["a"], s.b._keep(m, "booking_question", CH.mask(w, code_words(a.get("lang") or "en"))["text"]), s.b.t; s.asks.put(a["id"], r)
        if old: s.p.vault.delete(old)
        else: s.p.notifier.notify("booking_message", r["who"], f"asked:{a['id']}", s.b.t, business=m, record=a["id"])
        return {"ok": True}

    # ---- what a person saved
    def save(s, person, kind, i, on=True):
        """kind: the service; i: the offer. Kept only as long as the person wants it, on their own account."""
        k = f"{person}|{str(kind)[:20]}|{str(i)[:120]}"
        if not on: s.kept.pop(k); return {"ok": True}
        if k not in s.kept and sum(1 for x, _ in s.kept.items() if x.startswith(f"{person}|")) >= SAVED_MOST: return B.no("too_many")
        s.kept.put(k, {"kind": str(kind)[:20], "id": str(i)[:120], "t": s.b.t}); return {"ok": True}
    def saved(s, person): return [{"kind": r["kind"], "id": r["id"]} for k, r in s.kept.items() if k.startswith(f"{person}|")]
    def forget(s, person):
        """The account is closed: nothing of the person stays here."""
        for k, _ in s.kept.items():
            if k.startswith(f"{person}|"): s.kept.pop(k)
        for i, r in s.asks.items():
            if r["who"] == person: r["who"] = ""; s.asks.put(i, r)

    def tick(s, now):
        for i, r in s.asks.items():
            if not r["a"] and r["t"] + KEPT <= now: s.p.vault.delete(r["q"]); s.asks.pop(i)
