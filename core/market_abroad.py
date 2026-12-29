"""Selling to buyers in other countries (catalog/market.v1.json abroad). The same rules as ts/src/marketabroad.ts;
contract/vectors/market.v1.json (abroad) proves both agree. The buyer sees one full amount before paying, import costs included."""
import re

from core import market as M

R = M.MARKET["abroad"]
_CC = re.compile(r"[A-Z]{2}")


def rows_problems(rows, home):
    """One reason for each of the shop's rows, or None: country, fee, days. rows: [{to, fee, more, days: [least, most]}]: fee for the first
    kilogram, more for each further one that is started."""
    seen, out = set(), []
    for x in rows:
        d = x.get("days") or [0, 0]
        why = "country" if not _CC.fullmatch(str(x.get("to") or "")) or x["to"] == home or x["to"] in seen else "fee" if not M.whole(x.get("fee")) or not M.whole(x.get("more")) else \
            "days" if len(d) != 2 or not all(M.whole(n) for n in d) or not 1 <= d[0] <= d[1] <= R["days_most"] else None
        if not why: seen.add(x["to"])
        out.append(why)
    return out


def facts_problems(category, f):
    """What is missing before this item may be offered abroad: kind, what, origin, grams, code. The customs number may be left out: the partner finds it."""
    what, code, out = " ".join(str(f.get("what") or "").split()), str(f.get("code") or "").replace(".", "").replace(" ", ""), []
    if category not in R["categories"]: out.append("kind")
    if not R["what_least"] <= len(what) <= R["what_most"]: out.append("what")
    if not _CC.fullmatch(str(f.get("origin") or "")): out.append("origin")
    if not M.whole(f.get("grams")) or not 1 <= f["grams"] <= R["grams_most"]: out.append("grams")
    if code and not (code.isascii() and code.isdigit() and R["code_digits"][0] <= len(code) <= R["code_digits"][1]): out.append("code")
    return out


def weight(lines):
    """Whole grams of [{grams, qty_milli}], every started gram counted."""
    return sum(-(-x["grams"] * x["qty_milli"] // 1000) for x in lines)


def fee(row, grams): return row["fee"] + row["more"] * max(0, -(-grams // 1000) - 1)


def totals(goods, shop_fee, costs):
    """{goods, delivery, import, total}: one full amount; nothing is left for the door."""
    i = costs["duty"] + costs["tax"] + costs["clearance"]; return {"goods": goods, "delivery": shop_fee, "import": i, "total": goods + shop_fee + i}
