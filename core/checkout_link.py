"""What a seller sets on a payment link and what a buyer tells the shop (LynkCart options, piece 1), on catalog/checkout.v1.json setup:
goods with their numbers, how often a link may be paid, an open amount with a least and a most, the details and questions asked, terms,
and the seller's own words. Pure functions, whole minor units; services/checkout_links.py runs them, ts/src/checkoutlink.ts is the port."""
import re

from core.cart import off
from core.chat import mask
from core.checkout import RULES, link_days, whole
from core.phone import check_email

SETUP = RULES["setup"]
L, Q = SETUP["longest"], SETUP["questions"]


def _t(x): return str(x or "").strip()
def _int(n, least, most): return not isinstance(n, bool) and isinstance(n, int) and least <= n <= most


def private(text):
    """A card number is in it, in any script's digits: it is never taken as an answer."""
    return "card" in mask("".join(str(int(c)) if c.isdigit() and not c.isascii() and c.isdecimal() else c for c in _t(text)))["found"]


def goods_problem(goods):
    """goods: [{ref, name, price, least, most}] for one of each. Why they cannot be sold by a link, or None."""
    if not goods: return "empty"
    if len(goods) > SETUP["most_goods"] or len({g["ref"] for g in goods}) != len(goods): return "many"
    for g in goods:
        if not _int(g["price"], 1, 10 ** 15): return "price"
        if not _int(g["least"], 0, SETUP["most_of_one"]) or not _int(g["most"], 1, SETUP["most_of_one"]) or g["least"] > g["most"]: return "number"
    return None


def web_page(text):
    """The seller's own page after paying: a plain https address on a named host, or None."""
    t = _t(text)
    m = re.fullmatch(r"https://([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::443)?(/[^\s<>\"'\\]*)?", t, re.I)
    return t if m and len(t) <= 500 and not re.fullmatch(r"[\d.]+", m.group(1)) else None


def setup_problems(kind, x):
    """[[where, why]] for what the seller typed. Every part may be left out."""
    out = []
    many = RULES["kinds"][kind]["payers"] == "many"
    if x.get("times") is not None and not (many and _int(x["times"], 1, SETUP["most_times"])): out.append(["times", "number"])
    if x.get("days") is not None:
        try: link_days(x["days"])
        except ValueError: out.append(["days", "number"])
    if kind == "sale":
        bad = goods_problem(x.get("goods") or [])
        if bad: out.append(["goods", bad])
    if kind == "donation":
        least, most, first = (x.get(k) for k in ("least", "most", "first"))
        for k, v in (("least", least), ("most", most), ("first", first)):
            if v is not None and not _int(v, 1, 10 ** 15): out.append([k, "amount"])
        if not out and least is not None and most is not None and least > most: out.append(["most", "below"])
        if not out and first is not None and ((least is not None and first < least) or (most is not None and first > most)): out.append(["first", "outside"])
    for k, way in (x.get("asks") or {}).items():
        if k not in SETUP["asks"] or way not in SETUP["ask_ways"]: out.append([f"ask:{k}", "kind"])
    qs = x.get("questions") or []
    if len(qs) > Q["most"]: out.append(["questions", "many"])
    for n, q in enumerate(qs):
        if q.get("kind") not in Q["kinds"]: out.append([f"q:{n}", "kind"])
        elif not _t(q.get("text")): out.append([f"q:{n}", "empty"])
        elif len(_t(q["text"])) > Q["longest"]: out.append([f"q:{n}", "long"])
        elif q["kind"] == "choice":
            c = [_t(v) for v in q.get("choices") or [] if _t(v)]
            if not Q["fewest_choices"] <= len(c) <= Q["most_choices"] or len(set(c)) != len(c) or any(len(v) > Q["longest_choice"] for v in c): out.append([f"q:{n}", "choices"])
    for k in ("after", "closed"):
        if len(_t(x.get(k))) > L[k]: out.append([k, "long"])
    if _t(x.get("page")) and not web_page(x["page"]): out.append(["page", "address"])
    out += price_problems(kind, x)
    out += receive_problems(kind, x.get("receive") or [])
    if x.get("button") is not None and x["button"] not in SETUP["button_words"]: out.append(["button", "kind"])
    return out


def receive_problems(kind, rows):
    """rows: [{name, kind, fee, first, last}], the days from today it takes at least and at most. Only goods are received."""
    R = SETUP["receive"]
    if not rows: return []
    if kind != "sale": return [["receive", "kind"]]
    out = [["receive", "many"]] if len(rows) > R["most"] or len({_t(r.get("name")) for r in rows}) != len(rows) else []
    for n, r in enumerate(rows):
        if r.get("kind") not in R["kinds"]: out.append([f"r:{n}", "kind"])
        elif not _t(r.get("name")) or len(_t(r["name"])) > R["longest_name"]: out.append([f"r:{n}", "name"])
        elif not _int(r.get("fee"), 0, 10 ** 15): out.append([f"r:{n}", "fee"])
        elif not _int(r.get("first"), 0, R["longest_days"]) or not _int(r.get("last"), r["first"], R["longest_days"]): out.append([f"r:{n}", "days"])
    return out


def price_problems(kind, x):
    """Prices the seller set by hand in other currencies: {currency: whole minor units}, on a payment request or on every item of a link."""
    sets = [g.get("prices") or {} for g in x.get("goods") or []] if kind == "sale" else [x.get("prices") or {}]
    if kind not in ("sale", "pay_link") and sets[0]: return [["prices", "kind"]]
    if any(not re.fullmatch(r"[A-Z]{3}", c) or not _int(v, 1, 10 ** 15) for s in sets for c, v in s.items()): return [["prices", "amount"]]
    if any(set(s) != set(sets[0]) for s in sets): return [["prices", "every_item"]]
    return [["prices", "many"]] if sets and len(sets[0]) > SETUP["own_prices"]["most"] else []


def hand_price(kind, x, currency, total=None, paid=0, amount=None, picked=None, promo=None, receive=None):
    """The seller's own price in the buyer's currency for exactly this, or None: then the dated rate is used, never a guess."""
    if kind == "pay_link": return (x.get("prices") or {}).get(currency) if total is not None and not paid and amount == total else None
    if kind != "sale" or (receive and receive["fee"]) or (promo and not promo.get("off_bp")): return None
    s = sale_total(x["goods"], picked or {}); by = {g["ref"]: (g.get("prices") or {}).get(currency) for g in x["goods"]}
    if s is None or any(by[l["ref"]] is None for l in s["lines"]): return None
    whole_ = sum(by[l["ref"]] * l["n"] for l in s["lines"]); return whole_ - off(whole_, promo)


def order_total(goods, picked, promo=None, receive=None):
    """{goods, discount, delivery, total, lines}: the goods, less what a code takes off them, and then the way to receive them."""
    s = sale_total(goods, picked)
    if s is None: return None
    d, fee = off(s["total"], promo), receive["fee"] if receive else 0
    return {"goods": s["total"], "discount": d, "delivery": fee, "total": s["total"] - d + fee, "lines": s["lines"]}


def change_problems(kind, old_amount, amount, paid, used, times):
    """Why a running link cannot be changed like this. used: payments confirmed or waiting; paid: money or a payment that waits."""
    out = [["amount", "paid_already"]] if amount != old_amount and paid else []
    return out + ([["times", "below_used"]] if times is not None and times < used else [])


def may_restart(state): return state in ("stopped", "ended")


def copy_problem(name, held):
    """A name for one more copy of the link: only the seller sees it."""
    n, c = _t(name), SETUP["copies"]
    if not n: return "empty"
    if len(n) > c["longest"]: return "long"
    if any(_t(h).casefold() == n.casefold() for h in held): return "same"
    return "many" if len(held) >= c["most"] else None


def remind_due(asked_at, told, now): return not told and now - asked_at >= SETUP["remind"]["after_hours"] * 3600


def policies_problems(p):
    """The shop's own terms, return rules and how buyers reach it, the same for all its links."""
    return [[k, "long"] for k in ("terms", "returns", "reach") if len(_t(p.get(k))) > L[k]]


def button(kind, x): return x.get("button") or SETUP["buttons"][kind]


def full(times, paid, waiting):
    """The link was paid as often as the seller allowed; one that waits for the provider holds its place."""
    return times is not None and paid + waiting >= times


def sale_total(goods, picked):
    """{total, lines: [{ref, n, amount}]} for the numbers a buyer chose, or None when one is outside its least and most or nothing is left."""
    lines, known = [], {g["ref"]: g for g in goods}
    if any(r not in known for r in picked): return None
    for g in goods:
        n = picked.get(g["ref"], 0)
        if not _int(n, g["least"], g["most"]): return None
        if n: lines.append({"ref": g["ref"], "n": n, "amount": n * g["price"]})
    total = sum(x["amount"] for x in lines)
    return {"total": whole(total), "lines": lines} if total else None


def first_picked(goods):
    """What the page starts with: the least of each, and one when there is only one kind of item. Never more than the buyer must take."""
    return {g["ref"]: max(g["least"], 1 if len(goods) == 1 else 0) for g in goods}


def range_problem(amount, least, most):
    if least is not None and amount < least: return "too_little"
    return "too_much" if most is not None and amount > most else None


def asked(x, receive):
    """What this buyer is asked: whoever picks the order up is never asked for a delivery address."""
    how = next((r for r in x.get("receive") or [] if r["name"] == receive), None)
    return {**x, "asks": {**(x.get("asks") or {}), "address": "off"}} if how and how["kind"] == "pickup" else x


def answer_problems(x, a, terms=False, countries=None):
    """[[where, why]] for what a buyer typed. a: {email, name, company, tax, phone, phone_ok, address, country, answers: [..], agreed}.
    `phone_ok` is the phone field's own check for the country (core/phone.py). terms: the shop has terms this link asks a yes for."""
    out, asks = [], x.get("asks") or {}
    for k in SETUP["asks"]:
        way = asks.get(k, "off")
        if way == "off": continue
        v = _t(a.get(k))
        if not v:
            if way == "must": out.append([k, "missing"])
        elif k == "email":
            if check_email(v)["state"] != "ok": out.append([k, "format"])
        elif k == "phone":
            if not a.get("phone_ok"): out.append([k, "format"])
        elif len(v) > L[k]: out.append([k, "long"])
        elif private(v): out.append([k, "private"])
    if asks.get("address", "off") != "off" and _t(a.get("address")) and countries is not None and a.get("country") not in countries: out.append(["country", "not_there"])
    if asks.get("company", "off") != "off" and (len(_t(a.get("tax"))) > L["tax"]): out.append(["tax", "long"])
    got = a.get("answers") or []
    for n, q in enumerate(x.get("questions") or []):
        v = _t(got[n] if n < len(got) else "")
        if not v:
            if q.get("must"): out.append([f"q:{n}", "missing"])
        elif len(v) > Q["longest_answer"]: out.append([f"q:{n}", "long"])
        elif q["kind"] == "number" and not re.fullmatch(r"\d{1,15}", "".join(str(int(c)) if c.isdecimal() else c for c in v)): out.append([f"q:{n}", "number"])
        elif q["kind"] == "choice" and v not in [_t(c) for c in q["choices"]]: out.append([f"q:{n}", "choice"])
        elif private(v): out.append([f"q:{n}", "private"])
    if terms and x.get("agree") and a.get("agreed") is not True: out.append(["agree", "missing"])
    return out


def kept(x, a):
    """Only what was asked is kept, never anything else the page sent."""
    asks = x.get("asks") or {}
    out = {k: _t(a.get(k)) for k in SETUP["asks"] if asks.get(k, "off") != "off" and _t(a.get(k))}
    if "company" in out and _t(a.get("tax")): out["tax"] = _t(a["tax"])
    if "address" in out and a.get("country"): out["country"] = a["country"]
    got = a.get("answers") or []
    rows = [[_t(q["text"]), _t(got[n])] for n, q in enumerate(x.get("questions") or []) if n < len(got) and _t(got[n])]
    if rows: out["answers"] = rows
    return out


def share_free(members, paid, waiting):
    """The next share nobody has paid or is paying: the shares of a group are equal but for the odd smallest unit, and carry no names."""
    return next((m for m in members if m not in paid and m not in waiting), None)
