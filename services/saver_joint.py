"""Joint offers (SAVER everywhere, part 5): shops of one street, centre or event count a buyer's things together. Each shop says its own yes
to the steps and to LynkOmni's share, gives the discount on its own part only and sees only its own sales; any shop leaves when it wants.
Things of shops that did not say yes are never counted. One currency and one area for an offer; never a price below a shop's own lowest."""
import copy

from core import saver_tool as R

U = R.U


class JointOffers:
    def __init__(s, tool): s.t, s.offers, s.sales, s.n = tool, {}, {}, 0

    def _able(s, m, area):
        if not R.TOOL["tiers"][s.t.tier(m, area)]["joint"]: return "plan_joint"
        return "" if R.is_open(area, s.t._country(m)) else "law"

    def propose(s, m, by, name, area, steps, shops, day, least=None, now=None):
        """An offer asked of other shops. The asking shop's own yes is still to come, like everyone's. {"offer": id} or {"why": [...]}."""
        if not s.t._may(m, by): return {"why": ["not_allowed"]}
        r = {**R.start(area, f"joint{s.n + 1}", name), "steps": [list(x) for x in steps], **({"least": least} if least is not None else {})}
        bad = R.problems(r, s.t.tier(m, area), 0); no = s._able(m, area); all_ = [m, *dict.fromkeys(x for x in shops if x != m)]
        if no: bad.append(no)
        if len(all_) < 2: bad.append("two_shops")
        if len({s.t.p.c.profile(x)["currency"] for x in all_}) > 1: bad.append("other_currency")
        if bad: return {"why": bad}
        s.n += 1; s.offers[r["id"]] = {"rule": r, "by": m, "day": day, "shops": {x: {"yes": False, "rate": 0} for x in all_}}
        for x in all_: s.t._emit(x, "SaverRuleKept", {"rule": r["id"], "area": area, "steps": len(r["steps"])}, now)
        return {"offer": r["id"]}

    def answer(s, m, by, id_, yes, agreed_rate, day, now=None):
        """One shop's own yes, to the steps and to the share it will pay, or its way out at any time; "" when it is written."""
        o = s.offers.get(id_)
        if not o or m not in o["shops"]: return "no_such_offer"
        if not s.t._may(m, by): return "not_allowed"
        area, x = o["rule"]["area"], o["shops"][m]
        if yes:
            no = s._able(m, area)
            if no: return no
            if agreed_rate != R.full_rate(area, s.t.tier(m, area)): return "see_cut"
            s.t.first.setdefault(m, day)
        if x["yes"] != bool(yes):
            x.update(yes=bool(yes), rate=agreed_rate if yes else 0); s.t._emit(m, "SaverSwitched", {"rule": id_, "on": bool(yes), "rate_bps": x["rate"]}, now)
        return ""

    def look(s, m, by):
        """The offers of one shop: who takes part, and only its own figures."""
        if not s.t._may(m, by): return []
        out = []
        for id_, o in s.offers.items():
            if m in o["shops"]:
                mine = [x for (i, shop, _), x in s.sales.items() if i == id_ and shop == m]
                out.append({"offer": id_, "name": o["rule"]["name"], "steps": o["rule"]["steps"], "shops": {x: v["yes"] for x, v in o["shops"].items()}, "on": s.on(id_), "sales": len(mine), "given": sum(x["saved"] for x in mine), "share": sum(x["cut"] for x in mine)})
        return out

    def _in(s, id_): return [m for m, x in s.offers[id_]["shops"].items() if x["yes"] and not s._able(m, s.offers[id_]["rule"]["area"])]
    def on(s, id_): return len(s._in(id_)) >= 2

    def quote(s, id_, baskets, day):
        """One basket with things of several shops: {shop: lines}. Each shop's part, what it gives and LynkOmni's share on it; None when fewer than
        two shops of the offer are in the basket or nothing is saved. A shop's things never lower another shop's income."""
        o = s.offers.get(id_); shops = [m for m in (s._in(id_) if o else []) if baskets.get(m)]
        if len(shops) < 2: return None
        r = o["rule"]; lines = [{**l, "id": f"{m}|{l['id']}", **({"group": f"{m}|{l['group']}"} if l.get("group") else {})} for m in shops for l in baskets[m]]
        tier = min((s.t.tier(m, r["area"]) for m in shops), key=lambda t: -R.full_rate(r["area"], t)); p, out = R.price_with(r, lines, tier)
        if p["count"] < r["steps"][0][0] or p["pay"] >= p["without_saver"]: return None
        dear = max((i for i, l in enumerate(lines) if not l.get("partner")), key=lambda i: (lines[i]["price"], -i)); parts, at = {}, 0
        for m in shops:
            n = len(baskets[m]); mine = range(at, at + n); at += n; normal, pay = sum(lines[i]["price"] for i in mine), sum(out[i] for i in mine); top = s.t.ceiling(m)
            base = sum(out[i] for i in mine if i != dear and not lines[i].get("partner") and lines[i].get("goods") not in R.NEVER); rate = R.rate(r["area"], s.t.tier(m, r["area"]), s.t.first.get(m, ""), day)
            parts[m] = {"normal": normal, "pay": pay, "saved": normal - pay, "rate": rate, "cut": min(base * rate // U, top) if top is not None and normal > pay else 0, "lines": [out[i] for i in mine]}
        return {"offer": id_, "count": p["count"], "normal": p["normal"], "pay": p["pay"], "saved": p["normal"] - p["pay"], "percent": (p["normal"] - p["pay"]) * 100 // p["normal"], "parts": parts}

    def sold(s, sale, baskets, q, day, cash, now=None):
        """Each shop's own part as its own sale, once; no shop's record says what was bought elsewhere."""
        o = s.offers[q["offer"]]
        for m, x in q["parts"].items():
            k = (q["offer"], m, sale)
            if k in s.sales: continue
            s.sales[k] = y = {"id": f"{q['offer']}|{sale}", "day": day, "area": o["rule"]["area"], "lines": copy.deepcopy(baskets[m]), "each": x["lines"], "pay": x["pay"], "saved": x["saved"], "cut": x["cut"], "rate": x["rate"], "cash": bool(cash)}
            s.t._share(m, y, y["cut"], day, now); s.t._emit(m, "SaverGiven", {"sale": sale, "rule": q["offer"], "area": y["area"], "count": q["count"], "saved": y["saved"], "share": y["cut"], "taken_by": "bill" if cash else "partner"}, now)

    def _keeps(s, id_, sale, m, keep):
        """What the things a buyer keeps from one shop cost: with their own number and the other shops' things of that day, never less than was
        paid for them and never more than the shop got. (pay, each thing's part, whether a step still counts)."""
        o, x = s.offers[id_], s.sales[(id_, m, sale)]; ids = {l["id"] for l in keep}
        rest = [(k[1], v["lines"]) for k, v in s.sales.items() if k[0] == id_ and k[2] == sale and k[1] != m]; lines = [{**l, "id": f"{k}|{l['id']}"} for k, L in [(m, keep), *rest] for l in L]
        p, out = R.price_with(o["rule"], lines, s.t.tier(m, x["area"])) if lines else (None, []); hit = p is not None and p["count"] >= o["rule"]["steps"][0][0]; each = out[: len(keep)] if hit else [l["price"] for l in keep]
        return min(max(sum(e for l, e in zip(x["lines"], x["each"]) if l["id"] in ids), sum(each)), x["pay"]), each

    def price_of(s, id_, sale, m, kept): return s._keeps(id_, sale, m, list(kept))[0] if kept else 0

    def give_back(s, id_, sale, m, back, day, now=None):
        """Things of one shop come back to it: it returns what was paid for them, less what the rest of its own part now costs more. The other shops
        keep what they were paid and never pay for it. The kept things are priced with their own number and the others' of that day."""
        x = s.sales.get((id_, m, sale))
        if not x: raise ValueError("unknown sale")
        keep = [l for l in x["lines"] if l["id"] not in back]
        if len(keep) == len(x["lines"]): raise ValueError("nothing of this sale comes back")
        pay, each = s._keeps(id_, sale, m, keep); cut = x["cut"] * pay // x["pay"] if x["pay"] and pay < sum(l["price"] for l in keep) else 0
        refund, less = x["pay"] - pay, x["cut"] - cut
        x.update(lines=keep, each=each, pay=pay, saved=sum(l["price"] for l in keep) - pay, cut=cut)
        s.t._share(m, x, -less, day, now); s.t._emit(m, "SaverGivenBack", {"sale": sale, "rule": id_, "refund": refund, "share_back": less}, now)
        return {"refund": refund, "pay": pay, "share_back": less}


class JointSale:
    """One order of a joint basket, asked in the same words as services/saver_tool.py: what a shop's own order needs to know, nothing more."""
    def __init__(s, joint, offer, sale): s.j, s.o, s.n = joint, offer, sale
    def lines(s, m, _): return s.j.sales[(s.o, m, s.n)]["lines"]
    def price_of(s, m, _, kept): return s.j.price_of(s.o, s.n, m, kept)
    def give_back(s, m, _, kept, now=None):
        ids = {l["id"] for l in kept}; back = [l["id"] for l in s.lines(m, _) if l["id"] not in ids]
        return s.j.give_back(s.o, s.n, m, back, s.j.t.day(m, now), now) if back else {"refund": 0, "share_back": 0}
