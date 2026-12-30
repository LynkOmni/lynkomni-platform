"""Paying a LynkMarket order with the shop's own cards, and a bill on a company's name (catalog/market.v1.json paying). The same rules as
ts/src/marketpay.ts; contract/vectors/market.v1.json (paying) proves both agree. Splitting over cards is LynkCart's (core/cart.py split)."""
import re

from core import market as M

R = M.MARKET["paying"]


def company_problem(name, number):
    """Why a company cannot stand on the bill, or None: name, number. The number may be left out: not every business has one."""
    name, number, C = " ".join(str(name).split()), str(number or "").strip(), R["company"]
    if not C["shortest_name"] <= len(name) <= C["longest_name"]: return "name"
    return "number" if number and (len(number) > C["longest_number"] or not re.fullmatch(r"[^\W_]+(?:[ ./-]?[^\W_]+)*", number)) else None


def back_split(amount, money_left):
    """{money, credit}: what goes back goes first to where money came from, the rest is store credit of the shop."""
    n = min(amount, max(0, money_left)); return {"money": n, "credit": amount - n}


def spread(off, values):
    """What a reward takes off, shared over the lines of an order by what each costs, so a line given back gives back its own part. Whole
    minor units that add up exactly; the units left over go to the first lines with room."""
    total = sum(values); off = min(off, total); out = [off * v // total if total else 0 for v in values]; left = off - sum(out)
    for i, v in enumerate(values):
        n = min(left, v - out[i]); out[i] += n; left -= n
    return out


def fee_for_shop(money, delivery, seller_pays, matched):
    """What a matched delivery costs the shop: the part of the fee it pays, and what the buyer's money does not cover because cards paid.
    {cost, taken}: taken by the payment partner from what was paid online, the rest is owed to who brought it."""
    if not matched: return {"cost": 0, "taken": 0}
    short = max(0, delivery - money); cost = seller_pays + short
    return {"cost": cost, "taken": min(seller_pays, max(0, money - delivery))}


def payout_orders(payouts, lines, orders):
    """Every payout with the orders behind it, newest first, and the paid orders in none yet. payouts: core/office_money.py payouts;
    lines: the payment partner's report [{ref, amount, provider_fee, lynkomni_part, payout}]; orders: [{ref, order, paid}] paid online.
    other is what the payout holds beside these orders, so each payout adds up exactly."""
    by, out = {o["ref"]: o for o in orders if o["ref"]}, []
    for p in reversed(payouts):
        rows = [{"order": by[l["ref"]]["order"], "paid": l["amount"], "fee": l["provider_fee"], "part": l["lynkomni_part"], "left": l["amount"] - l["provider_fee"] - l["lynkomni_part"]} for l in lines if l["payout"] == p["id"] and l["ref"] in by]
        out.append({**p, "rows": rows, "other": p["amount"] - sum(r["left"] for r in rows)})
    known = {p["id"] for p in payouts}; done = {l["ref"] for l in lines if l["payout"] in known}
    return {"payouts": out, "waiting": [{"order": o["order"], "paid": o["paid"]} for o in orders if o["ref"] not in done]}


def shops_part(total, delivery, matched):
    """What the shop itself sold for: a matched delivery's fee belongs to who brought it."""
    return total - (delivery if matched else 0)
