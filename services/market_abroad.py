"""LynkMarket for buyers in other countries, in the cloud (LynkMarket options, piece 12), on core/market_abroad.py. It opens only where the
partner that guarantees the import costs is signed in both countries; until then the shop may prepare everything. The import costs are
the partner's: they never reach the shop's income or LynkOmni."""
import time

from core import market as M
from core import market_abroad as MA
from core import regions
from services.import_cost_partners import SandboxImportCosts

MAY = ("owner", "manager")


class MarketAbroad:
    def __init__(s, platform, partner=None): s.p, s.partner, s.to, s.facts, s.quotes = platform, partner or SandboxImportCosts(), {}, {}, {}

    def _may(s, m, role):
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        return s.p.market._biz(m)

    def set_countries(s, m, rows, role="owner"):
        """Which countries the shop also sends to; nothing changes while a row is wrong. An empty list ends it."""
        home = s._may(m, role)["country"]; why = MA.rows_problems(rows, home)
        if any(why) or len(rows) > MA.R["most_countries"]: return {"why": why}
        s.to[m] = {x["to"]: {"to": x["to"], "fee": x["fee"], "more": x["more"], "days": list(x["days"])} for x in rows}; return {"kept": True}

    def set_facts(s, m, listing, f, role="owner"):
        s._may(m, role); x = s.p.market.listings.get(listing)
        if not x or x["merchant"] != m: raise ValueError("unknown listing")
        why = MA.facts_problems(x["category"], f)
        if why: return {"why": why}
        s.facts[listing] = {"what": " ".join(f["what"].split()), "origin": f["origin"], "grams": f["grams"], "code": str(f.get("code") or "").replace(".", "").replace(" ", "") or None}; return {"kept": True}

    def open(s, a, b): return regions.enabled(a, "market_abroad") and regions.enabled(b, "market_abroad")

    def quote(s, m, items, to, offers=None, now=None):
        """{id, goods, delivery, duty, tax, clearance, import, total, currency, days, until} or {why: coming_soon | not_there | not_these | not_allowed | no_answer}."""
        t, k = time.time() if now is None else now, s.p.market; b = k._biz(m); row = s.to.get(m, {}).get(to); L = [(k.listings[i["listing"]], i["qty_milli"]) for i in items]
        if any(x["merchant"] != m for x, _ in L): raise ValueError("unknown listing")
        if not row: return {"why": "not_there"}
        bad = [x["id"] for x, _ in L if x["id"] not in s.facts or x["category"] not in MA.R["categories"]]
        if bad: return {"why": "not_these", "items": bad}
        if not s.open(b["country"], to): return {"why": "coming_soon"}
        priced, _, _ = s.p.market_offers.price(m, L, t, None, None, 0); rows = [{"price": x["price"], "qty_milli": q, **({"off": n} if n else {})} for x, q, n in priced]; goods = sum(M.line_value(r) for r in rows)
        ship = MA.fee(row, MA.weight([{"grams": s.facts[x["id"]]["grams"], "qty_milli": q} for x, q in L]))
        c = s.partner.costs(b["country"], to, b["currency"], [{**{n: s.facts[x["id"]][n] for n in ("what", "origin", "code", "grams")}, "qty_milli": q, "value": M.line_value(r)} for (x, q), r in zip(L, rows)], ship)
        if not c.get("ok"): return {"why": "not_allowed" if c.get("reason") == "not_allowed" else "no_answer"}
        if any(not M.whole(c[n]) for n in ("duty", "tax", "clearance")): return {"why": "no_answer"}        # never rounded, never guessed
        q = {"id": c["id"], "merchant": m, "to": to, "currency": b["currency"], "days": list(row["days"]), "until": t + 60 * MA.R["quote_minutes"], **MA.totals(goods, ship, c), **{n: c[n] for n in ("duty", "tax", "clearance")}, "items": {x["id"]: n for x, n in L}}
        s.quotes[c["id"]] = q; return {k: v for k, v in q.items() if k not in ("merchant", "items")}

    def held(s, m, quote, lines, goods, t):
        """The quote an order uses: the same shop, the same items at the same price, and still held. None: it is asked again and shown again."""
        q = s.quotes.get(quote); return q if q and q["merchant"] == m and t <= q["until"] and q["items"] == {l["listing"]: l["qty_milli"] for l in lines} and q["goods"] == goods else None

    def left(s, o):
        """The parcel left the shop: from now on the partner owes customs what it guaranteed. An order that ended before costs nobody anything."""
        if o.get("abroad"): s.partner.paid(o["abroad"]["id"], o["id"])
