"""What a seller sets on a payment link and what a buyer tells the shop, in the cloud (LynkCart options, piece 1), on core/checkout_link.py
and the links of services/checkout.py.

- Everything a buyer's page sends is worked out here again: the amount of a sale, the numbers, the details asked, the yes to the terms.
- What a buyer told is kept as one sealed record in the PII vault beside that payment. The owner, a manager or a cashier opens it, every
  look is logged, and it is deleted keep_days after the payment, or once a failed payment can no longer be mended.
- Goods the shop counts are held while the provider decides, for each buyer by itself; the last one is never sold twice.
- A link's address is kept only as a digest: seeing it again gives the same link one more address, and the older ones still open it.
- The yes to the terms is kept with the exact version the buyer saw."""
import hashlib
import json
import time

from core import checkout as C
from core import checkout_link as N
from core import regions

SET, SEE = N.SETUP["setters"], N.SETUP["readers"]


def _now(n): return time.time() if n is None else n


class CheckoutLinks:
    def __init__(s, platform):
        s.p, s.co, s.rules, s.orders = platform, platform.checkout, {}, {}      # merchant -> the shop's own terms; payment id -> what was ordered
        s.co.on_answer.append(s._answered)
        platform.flow.on_tick.append(lambda kind, subjects, now: (s.tick(now), [])[1])

    def _may(s, role, who):
        if role not in who: raise PermissionError("the owner or a manager decides this")

    # ---- the shop's own terms, the same for all its links
    def set_policies(s, m, by, role, terms="", returns="", reach="", now=None):
        s._may(role, SET); p = {"terms": str(terms or "").strip(), "returns": str(returns or "").strip(), "reach": str(reach or "").strip()}
        bad = N.policies_problems(p)
        if bad: return {"refused": bad}
        p["version"] = hashlib.sha256(json.dumps(p, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
        s.rules[m] = p; s.co._signal(m, "CheckoutPoliciesSet", {"version": p["version"]}, _now(now)); return {"version": p["version"]}

    def policies(s, m): return s.rules.get(m, {"terms": "", "returns": "", "reach": "", "version": None})

    # ---- making a link
    def make(s, m, by, role, kind, about, setup=None, amount=None, members=None, suggested=None, goal=None, goods=None, ref=None, side="external", now=None):
        """{link, code, url} or {refused: [[where, why]]}. members: how many people share the amount equally."""
        s._may(role, SET); x = dict(setup or {}); about = str(about or "").strip(); bad = N.setup_problems(kind, x)
        if not about or len(about) > N.L["about"]: bad.insert(0, ["about", "missing" if not about else "long"])
        if x.get("agree") and not s.policies(m)["terms"]: bad.append(["agree", "no_terms"])
        if kind == "collect" and not N._int(members, C.RULES["collect"]["least_members"], C.RULES["collect"]["most_members"]): bad.append(["members", "number"])
        if kind in ("pay_link", "collect", "digital") and not N._int(amount, 1, 10 ** 15): bad.append(["amount", "amount"])
        if bad: return {"refused": bad}
        got = s.co.make(m, kind, by, amount=amount, members=[str(i + 1) for i in range(members)] if kind == "collect" else None, suggested=suggested, goal=goal, goods=goods, ref=ref, days=x.get("days"), side=side, now=now)
        link = s.co.links[got["link"]]
        link["about"], link["times"], link["addresses"] = about, x.get("times"), 1
        link["setup"] = {**{k: x[k] for k in ("goods", "least", "most", "first", "page", "button") if x.get(k) is not None}, "asks": {k: v for k, v in (x.get("asks") or {}).items() if v != "off"},
                         "questions": [{**q, "text": q["text"].strip(), **({"choices": [c.strip() for c in q["choices"] if c.strip()]} if q["kind"] == "choice" else {})} for q in x.get("questions") or []],
                         "agree": bool(x.get("agree")), "after": str(x.get("after") or "").strip(), "closed": str(x.get("closed") or "").strip()}
        return got

    def _mine(s, m, link_id):
        link = s.co.links.get(link_id)
        if not link or link["merchant"] != m or "setup" not in link: raise ValueError("unknown link")
        return link

    def again(s, m, role, link_id, now=None):
        """The link's address to copy or show once more."""
        s._may(role, SEE); link = s._mine(m, link_id)
        if s.co.state(link_id, now) not in ("open", "part_paid"): return {"refused": s.co.state(link_id, now)}
        link["addresses"] += 1; code = s.co._code("link", link_id)
        return {"code": code, "url": s.p.cart.address(m, code)}

    # ---- the buyer's page
    def _found(s, code):
        got = s.co.open_id(code); link = s.co.links.get(got) if got else None
        return link if link and "setup" in link else None

    def _countries(s, m): return sorted({s.co._biz(m)["country"], *s.p.market_abroad.to.get(m, {})})

    def page(s, code, now=None):
        """All the page shows: never who made the link, who paid, or how many more may pay."""
        link = s._found(code)
        if not link: return None
        x, m, base = link["setup"], link["merchant"], s.co.open(code, now); over = base["state"] in ("paid", "full", "ended", "stopped"); rule = s.policies(m)
        out = {**base, "about": link["about"], "button": N.button(link["kind"], x), "closed": x["closed"] if over else "", "policies": {k: rule[k] for k in ("terms", "returns", "reach") if rule[k]}, "version": rule["version"]}
        if over: return out
        if link["kind"] == "sale": out.update(goods=[{k: g[k] for k in ("ref", "name", "price", "least", "most")} for g in x["goods"]], first=N.first_picked(x["goods"]))
        if link["kind"] == "donation": out.update({k: x.get(k) for k in ("least", "most", "first")})
        if link["kind"] == "collect": out["mine"] = s._share(link)[1]
        return {**out, "asks": x["asks"], "questions": x["questions"], "agree": x["agree"], "countries": s._countries(m) if x["asks"].get("address") else []}

    def _share(s, link):
        waiting = [p["member"] for p in s.co.pays.values() if p["link"] == link["id"] and p["state"] == "asked"]
        got = N.share_free(list(link["shares"]), [k for k, v in link["paid_by"].items() if v >= link["shares"][k]], waiting)
        return got, link["shares"].get(got)

    def order(s, code, answers=None, picked=None, amount=None, seen=None, lang="en", now=None):
        """The buyer goes on to pay. `seen`: the total the page showed. {payment, amount} or {refused: [[where, why]]}."""
        t, link = _now(now), s._found(code)
        if not link: return {"refused": [["link", "unknown"]]}
        x, m, a, kind = link["setup"], link["merchant"], dict(answers or {}), link["kind"]; st, rule, member, lines = s.co.state(link["id"], t), s.policies(m), None, []
        if st in ("paid", "full", "ended", "stopped"): return {"refused": [["link", st]]}
        if not regions.enabled(s.co._biz(m)["country"], "paylinks"): return {"refused": [["link", "coming_soon"]]}
        bad = N.answer_problems(x, a, bool(rule["terms"]), s._countries(m))
        if x["agree"] and rule["terms"] and a.get("agreed") is True and a.get("version") != rule["version"]: bad.append(["agree", "changed"])
        if kind == "sale":
            sum_ = N.sale_total(x["goods"], picked or {})
            if sum_ is None: bad.append(["goods", "number"])
            else: amount, lines = sum_["total"], sum_["lines"]
            if sum_ and seen is not None and seen != amount: bad.append(["goods", "changed"])
        elif kind == "donation":
            if not N._int(amount, 1, 10 ** 15): bad.append(["amount", "amount"])
            elif N.range_problem(amount, x.get("least"), x.get("most")): bad.append(["amount", N.range_problem(amount, x.get("least"), x.get("most"))])
        elif kind == "collect":
            member, amount = s._share(link)
            if member is None: return {"refused": [["link", "all_waiting"]]}
        if bad: return {"refused": bad}
        hold = {"merchant": m, "id": link["id"]}
        if lines:
            short = s.p.cart._hold(hold, [{"ref": l["ref"], "qty": l["n"] * 1000} for l in lines], t)
            if short: return {"refused": [["goods", "not_enough"]], "ref": short}
        kept = N.kept(x, a); ref = s.p.vault.put(f"checkout|{m}", "checkout_answers", json.dumps(kept, ensure_ascii=False)) if kept else None
        mail = s.p.vault.put(f"checkout|{m}", "email", kept["email"]) if "email" in kept else None
        try: pid = s.co._ask(link, amount, member, mail, "email" if mail else None, lang, False, bool(mail), t)
        except ValueError as e:
            s.p.cart._settle(hold, False, t); [s.p.vault.drop(r) for r in (ref, mail) if r]; return {"refused": [["amount", str(e)]]}
        s.orders[pid] = {"link": link["id"], "lines": lines, "hold": hold, "told": ref, "mail": mail, "agreed": rule["version"] if x["agree"] and rule["terms"] else None, "at": t}
        return {"payment": pid, "amount": s.co.pays[pid]["amount"]}

    def after(s, payment_id):
        """What the seller says once it is paid: words, and a page of their own the buyer may go to."""
        p = s.co.pays.get(payment_id); link = s.co.links.get(p["link"]) if p else None
        return {"words": link["setup"]["after"], "page": link["setup"].get("page")} if link and "setup" in link and p["state"] == "confirmed" else None

    def _answered(s, p, t):
        o = s.orders.get(p["id"])
        if o is None and p.get("fix_of") in s.orders:                      # paid on a second try: the same order goes on
            o = s.orders[p["id"]] = s.orders.pop(p["fix_of"])
            if p["state"] == "confirmed" and o["lines"]: s.p.cart._hold(o["hold"], [{"ref": l["ref"], "qty": l["n"] * 1000} for l in o["lines"]], t)
        if o is None: return
        o["at"] = t; s.p.cart._settle(o["hold"], p["state"] == "confirmed", t)

    # ---- the seller's list of payments
    def payments(s, m, role, link_id, now=None):
        s._may(role, SEE); link, t = s._mine(m, link_id), _now(now); out = []
        for p in sorted((p for p in s.co.pays.values() if p["link"] == link["id"]), key=lambda p: -p["asked_at"]):
            o = s.orders.get(p["id"], {}); names = {g["ref"]: g["name"] for g in link["setup"].get("goods", ())}
            out.append({"payment": p["id"], "amount": p["amount"], "currency": p["currency"], "state": p["state"], "at": p.get("answered_at", p["asked_at"]), "lines": [{"name": names[l["ref"]], "n": l["n"]} for l in o.get("lines", ())], "told": bool(o.get("told")), "terms": o.get("agreed")})
        return out

    def told(s, m, by, role, payment_id, now=None):
        """What one buyer told the shop; every look is logged, without the words."""
        s._may(role, SEE); o = s.orders.get(payment_id)
        if not o or s.co.links[o["link"]]["merchant"] != m: raise ValueError("unknown payment")
        if not o["told"]: return {}
        s.co._signal(m, "CheckoutAnswersOpened", {"payment_id": payment_id, "link": o["link"], "role": role}, _now(now))
        return json.loads(s.p.vault.get(o["told"]) or "{}")

    def tick(s, now=None):
        """Deletes what a buyer told: keep_days after the payment, or once a failed one can no longer be mended."""
        t = _now(now)
        for pid, o in s.orders.items():
            st = s.co.pays[pid]["state"]; end = o["at"] + (N.SETUP["keep_days"] * C.DAY if st == "confirmed" else C.RULES["fix"]["hours"] * C.HOUR)
            if st != "asked" and t >= end:
                for k in ("told", "mail"):
                    if o[k]: s.p.vault.drop(o[k]); o[k] = None
