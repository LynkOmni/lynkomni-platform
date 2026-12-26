"""The person's side of a shop's gift cards and store credit, scan and pay yourself, and orders waiting for goods (section 7; rules in
catalog/wallet.v1.json and core/wallet.py). Balances come from services/office_money.py and prices from LynkMarket's listings; neither is
copied. A code is returned once and kept only as a digest. Paying is LynkCart's: only the provider's answer confirms it."""
import secrets, time, uuid

from core import market as MK
from core import wallet as W
from core.secrethash import lookup_digest


def _now(n): return time.time() if n is None else n


class Wallet:
    def __init__(s, platform):
        s.p = platform; s.cards, s.sent, s.credits, s.on, s.trips = {}, {}, {}, {}, {}          # (shop, card) -> kept; code digest -> waiting gift; credit id -> (shop, person); shop -> settings; trip -> row
        s.draw = secrets.randbelow                             # who gets a look at the bag: nobody chooses it and nobody can work it out beforehand
        platform.c.store.observers.append(s._observe); platform.checkout.on_answer.append(s._answered)

    # ---- gift cards and store credit
    def _observe(s, m, type_, p, at):
        if type_ == "StoreCreditIssued":
            x = s.p.rewards.members.get(p.get("customer_id"))
            if x: s.credits[p["credit_id"]] = (m, x["person"])

    def give_card(s, m, card, now=None):
        """The till or the pay page sold a card: one code for whoever will keep it. A card somebody keeps already is never given again."""
        if s.p.office_money.balance(m, card) <= 0: raise ValueError("no such card, or nothing is on it")
        if (m, card) in s.cards: raise PermissionError("somebody keeps this card")
        return s._code(m, card, None, "", _now(now))

    def _code(s, m, card, by, words, t, named=False):
        s.sent = {k: v for k, v in s.sent.items() if (v["m"], v["card"]) != (m, card)}                # an older code for the same card ends
        code = secrets.token_urlsafe(W.R["gift"]["code_bytes"]); s.sent[lookup_digest(code)] = {"m": m, "card": card, "by": by, "words": words, "named": named, "until": t + W.R["gift"]["open_days"] * 86400}; return code

    def look(s, code, now=None):
        """What a gift says before it is taken: the shop, what is on it and the sender's words. Who sent it shows only when the sender chose to say so."""
        g = s.sent.get(lookup_digest(code))
        if g is None or _now(now) >= g["until"]: return None
        who = s.p.account.shown_as(g["by"], now) if g.get("named") else None
        return {"business": g["m"], "held": s.p.office_money.balance(g["m"], g["card"]), "words": g["words"], **({"from": who} if who else {})}

    def take(s, person, code, now=None):
        d = lookup_digest(code); g = s.sent.get(d)
        if g is None or _now(now) >= g["until"]: raise KeyError("this code is not open any more")
        if g["by"] == person: raise PermissionError("take the card back instead")
        del s.sent[d]; s.cards[(g["m"], g["card"])] = {"person": person, "secret": secrets.token_hex(16)}; return {"business": g["m"], "card": g["card"], "held": s.p.office_money.balance(g["m"], g["card"])}

    def _mine(s, person, m, card):
        x = s.cards.get((m, card))
        if x is None or x["person"] != person: raise KeyError("not your card")
        return x
    def _waiting(s, m, card, t): return any((v["m"], v["card"]) == (m, card) and t < v["until"] for v in s.sent.values())

    def send(s, person, m, card, words="", now=None, say_from=False):
        s._mine(person, m, card); t = _now(now); words = str(words).strip()
        if len(words) > W.R["gift"]["words_most"]: raise ValueError("a shorter message")
        if s.p.office_money.balance(m, card) <= 0: raise ValueError("nothing is left on this card")
        if sum(1 for v in s.sent.values() if v["by"] == person and t < v["until"]) >= W.R["gift"]["most_waiting"]: raise PermissionError("too many gifts are waiting")
        return s._code(m, card, person, words, t, bool(say_from))

    def take_back(s, person, m, card):
        s._mine(person, m, card); had = len(s.sent); s.sent = {k: v for k, v in s.sent.items() if (v["m"], v["card"]) != (m, card)}; return len(s.sent) < had

    def show(s, person, m, card, now=None):
        """At the till. A card on its way to somebody else is not shown: take it back first."""
        x = s._mine(person, m, card); t = _now(now)
        if s._waiting(m, card, t): raise PermissionError("this card is on its way to somebody")
        return W.show_code(x["secret"], card, t)

    def till_asks(s, m, card, code=None, now=None):
        """The till with the internet: yes, or please check. It never blocks a sale by itself."""
        x = s.cards.get((m, card)); t = _now(now)
        if x is None: return "yes" if s.p.office_money.balance(m, card) > 0 else "please_check"        # a paper card nobody keeps in an account
        return "yes" if code is not None and not s._waiting(m, card, t) and W.show_ok(x["secret"], card, code, t) else "please_check"

    # ---- scan and pay yourself
    def set_scan(s, m, role, on, one_in=None, age_codes=()):
        if role not in ("owner", "manager"): raise PermissionError("only the owner or a manager")
        n = W.R["scan_pay"]["check_one_in_default"] if one_in is None else one_in
        if n not in W.R["scan_pay"]["check_one_in"]: raise ValueError("one trip in 5, 10, 20 or 50")
        s.on[m] = {"on": on is True, "one_in": n, "age": {MK.product_code(c) for c in age_codes} - {None}}

    def start(s, person, m, now=None):
        if not s.on.get(m, {}).get("on"): raise PermissionError("this shop does not offer it")
        for x in s.trips.values():
            if x["person"] == person and x["m"] == m and x["state"] in ("shopping", "paying") and _now(now) < x["until"]: return x["id"]
        i = str(uuid.uuid4()); t = _now(now); s.trips[i] = {"id": i, "m": m, "person": person, "lines": [], "state": "shopping", "until": t + W.R["scan_pay"]["trip_hours"] * 3600, "link": None, "exit": None}; return i

    def _trip(s, person, i, now, states=("shopping",)):
        x = s.trips.get(i)
        if x is None or x["person"] != person: raise KeyError("no such trip")
        if _now(now) >= x["until"] and not s._asked(x) and x["state"] in ("shopping", "paying"): x["state"] = "over"
        if x["state"] not in states: raise PermissionError(x["state"])
        return x

    def _asked(s, x):
        """The provider was asked and has not answered, or said yes: the trip neither changes nor ends meanwhile, so no money is lost."""
        return x["link"] is not None and any(p["link"] == x["link"] and p["state"] != "failed" for p in s.p.checkout.pays.values())

    def _item(s, m, code):
        x = next((v for v in s.p.market.listings.values() if v["merchant"] == m and v["live"] and v.get("code") and v["code"] == MK.product_code(code)), None)
        if x is None: raise KeyError("this shop does not know that code")
        return x

    def scan(s, person, i, code, qty=1000, now=None):
        """Puts an item in the bag, or sets how many (0 takes it out)."""
        x = s._trip(person, i, now); it = s._item(x["m"], code); code = it["code"]; K = W.R["scan_pay"]
        if not isinstance(qty, int) or isinstance(qty, bool) or qty < 0 or qty > K["most_each_milli"] or qty % 1000: raise ValueError("a whole number of items")
        rest = [l for l in x["lines"] if l["code"] != code]
        if qty and len(rest) >= K["most_lines"]: raise ValueError("the bag is full")
        if qty: rest.append({"code": code, "name": it["name"], "price": it["price"], "qty": qty, "staff": W.staff_item({**it, "age": code in s.on[x["m"]]["age"]}), "cleared": False})
        x["lines"] = rest; return s.bag(person, i)

    def bag(s, person, i):
        x = s.trips[i]
        if x["person"] != person: raise KeyError("no such trip")
        return {"id": i, "state": x["state"], "lines": [dict(l) for l in x["lines"]], **W.trip(x["lines"])}

    def staff_ok(s, m, i, code, staff, weight_milli=None, now=None):
        """A person of the shop checked the age, or weighed the item and says its weight. Never the shopper themselves."""
        x = s._trip(s.trips[i]["person"], i, now) if i in s.trips else None
        if x is None: raise KeyError("no such trip")
        l = next(l for l in x["lines"] if l["code"] == MK.product_code(code))
        if x["m"] != m or staff == x["person"]: raise PermissionError("somebody else of the shop checks this")
        if l["price"] is None: raise ValueError("an item without a price is sold at the till")
        if l["staff"] == "weigh":
            if not isinstance(weight_milli, int) or isinstance(weight_milli, bool) or not 0 < weight_milli <= W.R["scan_pay"]["most_each_milli"]: raise ValueError("a whole weight in thousandths")
            l["qty"] = weight_milli
        l["cleared"] = True

    def pay(s, person, i, total, now=None):
        """The total the person saw. A price that changed is asked again and never charged."""
        x = s._trip(person, i, now); changed = []
        for l in x["lines"]:
            p = s._item(x["m"], l["code"])["price"]
            if p != l["price"]: changed.append({"code": l["code"], "was": l["price"], "now": p}); l["price"] = p
        t = W.trip(x["lines"])
        if not x["lines"]: raise ValueError("the bag is empty")
        if t["waits"]: raise PermissionError("staff")
        if changed or total != t["total"]: return {"ask_again": t["total"], "changed": changed}
        if not t["total"]: s._paid(x, _now(now)); return {"total": 0}                       # nothing to pay
        link = s.p.checkout.make(x["m"], "basket", "scan_pay", items=[{"ref": l["code"], "price": l["price"], "qty": l["qty"]} for l in x["lines"]], ref=i, days=1, now=now)
        x["state"], x["link"] = "paying", link["link"]; return {"code": link["code"], "url": link["url"], "total": t["total"]}

    def back_to_shop(s, person, i, now=None):
        """Changes something after all. Only while nothing was paid."""
        x = s._trip(person, i, now, ("paying",))
        if s._asked(x): raise PermissionError("waiting")
        s.p.checkout.stop(x["m"], x["link"], "scan_pay", now=now); x["state"], x["link"] = "shopping", None

    def _answered(s, pay, t):
        x = next((v for v in s.trips.values() if v["link"] == pay["link"]), None); link = s.p.checkout.links[pay["link"]]
        if x and pay["state"] == "confirmed" and x["state"] == "paying" and link["paid"] >= link["total"]: s._paid(x, t)

    def paid_cash(s, m, i, now=None):
        """The till took the cash: the sale itself is the till's own record."""
        x = s.trips[i]
        if x["m"] != m or x["state"] not in ("shopping", "paying"): raise PermissionError(x["state"])
        if W.trip(x["lines"])["waits"] or not x["lines"]: raise PermissionError("staff")
        if s._asked(x): raise PermissionError("waiting")
        if x["link"]: s.p.checkout.stop(m, x["link"], "scan_pay", now=now)
        s._paid(x, _now(now))

    def _paid(s, x, t):
        x["state"] = "paid"; x["exit"] = {"secret": secrets.token_hex(16), "until": t + W.R["scan_pay"]["exit_minutes"] * 60}; x["look"] = s.draw(s.on[x["m"]]["one_in"]) == 0

    def way_out(s, person, i, now=None):
        x = s._trip(person, i, now, ("paid",)); return {"code": W.show_code(x["exit"]["secret"], i, _now(now)), "look": x["look"]}

    def let_out(s, m, i, code, looked=False, now=None):
        """Once. A drawn trip asks for a look at the bag first; what was found is the staff's to sort out with the person, never a flag here."""
        x = s.trips.get(i); t = _now(now)
        if x is None or x["m"] != m: return "unknown"
        if x["state"] == "out": return "used"
        if x["state"] != "paid": return "not_paid"
        if not W.show_ok(x["exit"]["secret"], i, code, t): return "wrong_code"
        if x["look"] and not looked: return "look"
        x["state"] = "out"; return "yes"

    # ---- what a person sees, and leaving
    def mine(s, person, now=None):
        t = _now(now); O = s.p.office_money; credit = {}
        for c, (m, who) in s.credits.items():
            if who == person: credit[m] = credit.get(m, 0) + max(0, O.balance(m, c))
        return {"cards": [{"business": m, "card": c, "held": max(0, O.balance(m, c)), "on_its_way": s._waiting(m, c, t)} for (m, c), x in s.cards.items() if x["person"] == person],
                "credit": [{"business": m, "held": n} for m, n in credit.items() if n],
                "waiting": [{"id": x["id"], "business": x["m"], "product": x["product"], "need": x["need"], "to_come": W.still_waiting(x["need"], x["have"]), "ready": x["told"]} for x in s.p.person_side.waiting.values() if x["person"] == person]}

    def gone(s, person):
        """The account closed: a card goes back to being a paper card, so what was paid for is never lost to the shop's customer who holds its number. A gift already sent stays a gift."""
        s.cards = {k: v for k, v in s.cards.items() if v["person"] != person}; s.sent = {k: {**v, "by": None} if v["by"] == person else v for k, v in s.sent.items()}; s.credits = {k: v for k, v in s.credits.items() if v[1] != person}; s.trips = {k: v for k, v in s.trips.items() if v["person"] != person}
