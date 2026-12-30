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

from core import cart as K
from core import checkout as C
from core import checkout_link as N
from core import regions
from core.secrethash import lookup_digest

SET, SEE = N.SETUP["setters"], N.SETUP["readers"]


def _now(n): return time.time() if n is None else n


class CheckoutLinks:
    def __init__(s, platform):
        s.p, s.co, s.rules, s.orders, s.quotes = platform, platform.checkout, {}, {}, {}      # merchant -> the shop's own terms; payment id -> what was ordered
        s.co.on_answer.append(s._answered)
        s.failed = []                          # bills LynkInv could not make: the sale still posts and the shop is told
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
        bad += s._set_problems(m, x)
        if kind in ("pay_link", "collect", "digital") and not N._int(amount, 1, 10 ** 15): bad.append(["amount", "amount"])
        if bad: return {"refused": bad}
        got = s.co.make(m, kind, by, amount=amount, members=[str(i + 1) for i in range(members)] if kind == "collect" else None, suggested=suggested, goal=goal, goods=goods, ref=ref, days=x.get("days"), side=side, now=now)
        link = s.co.links[got["link"]]
        link["about"], link["times"], link["copies"], link["history"], link["reminds"] = about, x.get("times"), [], [], {}
        link["setup"] = s._kept_setup(x); link["at"] = {}; link["at"][lookup_digest(got["code"])] = None
        return got

    def _set_problems(s, m, x):
        """What only the cloud knows: the ways to pay this shop's provider offers, and its own discount codes."""
        bad = []; can = s._ways(m)
        if x.get("ways") is not None and (not x["ways"] or any(w not in can for w in x["ways"])): bad.append(["ways", "none" if not x["ways"] else "not_offered"])
        if str(x.get("code") or "").strip() and s._promo_key(m, x["code"]) not in s.p.cart.promos: bad.append(["code", "unknown"])
        return bad

    def _ways(s, m): return [w for w in s.p.cart._country_ways(s.co._biz(m)["country"]) if w in s.p.cart.signed(m, s.co._biz(m)["country"])]
    def _promo_key(s, m, text): return (m, lookup_digest(m + "|" + (K.code_text(text) or "")))

    def _kept_setup(s, x):
        return {**{k: x[k] for k in ("goods", "least", "most", "first", "page", "button", "ways", "prices") if x.get(k) is not None}, "receive": [{**r, "name": r["name"].strip()} for r in x.get("receive") or []], "code": str(x.get("code") or "").strip(), "bill": bool(x.get("bill")), "asks": {k: v for k, v in (x.get("asks") or {}).items() if v != "off"},
                         "questions": [{**q, "text": q["text"].strip(), **({"choices": [c.strip() for c in q["choices"] if c.strip()]} if q["kind"] == "choice" else {})} for q in x.get("questions") or []],
                         "agree": bool(x.get("agree")), "after": str(x.get("after") or "").strip(), "closed": str(x.get("closed") or "").strip()}

    # ---- running a link: its address stays
    def change(s, m, by, role, link_id, setup, about=None, amount=None, now=None):
        """{} or {refused: [[where, why]]}. The kind never changes; every change is in the history with who, when and what."""
        s._may(role, SET); link, t = s._mine(m, link_id), _now(now); x = dict(setup or {}); about = link["about"] if about is None else str(about).strip(); amount = link["total"] if amount is None else amount
        st = s.co.state(link_id, t)
        if st == "paid": return {"refused": [["link", "paid"]]}
        mine = [p for p in s.co.pays.values() if p["link"] == link_id and p["state"] in ("asked", "confirmed")]
        bad = N.setup_problems(link["kind"], x) + s._set_problems(m, x) + N.change_problems(link["kind"], link["total"], amount, bool(mine), len(mine), x.get("times"))
        if not about or len(about) > N.L["about"]: bad.insert(0, ["about", "missing" if not about else "long"])
        if amount is not None and not N._int(amount, 1, 10 ** 15): bad.append(["amount", "amount"])
        if x.get("agree") and not s.policies(m)["terms"]: bad.append(["agree", "no_terms"])
        if bad: return {"refused": bad}
        new = s._kept_setup(x); what = sorted([k for k in new if new[k] != link["setup"].get(k)] + [k for k in link["setup"] if k not in new] + [k for k, a, b in (("about", about, link["about"]), ("amount", amount, link["total"]), ("times", x.get("times"), link["times"])) if a != b] + (["days"] if x.get("days") else []))
        if link["kind"] == "collect" and amount != link["total"]: link["shares"] = C.equal_shares(amount, list(link["shares"]))
        link["setup"], link["about"], link["total"], link["times"] = new, about, amount, x.get("times")
        if x.get("days"): link["ends_at"] = t + C.link_days(x["days"]) * C.DAY
        if what: s._note(link, by, what, t)
        return {}

    def restart(s, m, by, role, link_id, days=None, now=None):
        """A stopped or ended link opens again under the same address, with new days."""
        s._may(role, SET); link, t = s._mine(m, link_id), _now(now)
        if not N.may_restart(s.co.state(link_id, t)): return {"refused": s.co.state(link_id, t)}
        link["stopped"], link["ends_at"] = False, t + C.link_days(days) * C.DAY; s._note(link, by, ["on"], t); return {}

    def _note(s, link, by, what, t):
        link["history"].append({"by": by, "at": t, "what": what}); s.co._signal(link["merchant"], "CheckoutLinkChanged", {"link": link["id"], "what": what}, t)

    def history(s, m, role, link_id): s._may(role, SEE); return [dict(h) for h in s._mine(m, link_id)["history"]]

    def copies(s, m, role, link_id):
        """Each named copy of the link with its payments: totals only, never who."""
        s._may(role, SEE); link = s._mine(m, link_id); out = {n: {"name": n, "paid": 0, "sum": 0} for n in [None, *link["copies"]]}
        for p in s.co.pays.values():
            if p["link"] == link_id and p["state"] == "confirmed": r = out[s.orders.get(p["id"], {}).get("copy")]; r["paid"] += 1; r["sum"] += p["amount"]
        return list(out.values())

    def _mine(s, m, link_id):
        link = s.co.links.get(link_id)
        if not link or link["merchant"] != m or "setup" not in link: raise ValueError("unknown link")
        return link

    def again(s, m, role, link_id, now=None, name=None):
        """The link's address to copy or show once more; with a name it is a copy of its own (a flyer, a post) that only the seller tells apart."""
        s._may(role, SEE); link = s._mine(m, link_id)
        if s.co.state(link_id, now) not in ("open", "part_paid"): return {"refused": s.co.state(link_id, now)}
        if name is not None:
            bad = N.copy_problem(name, link["copies"])
            if bad: return {"refused": bad}
            name = name.strip(); link["copies"].append(name)
        code = s.co._code("link", link_id); link["at"][lookup_digest(code)] = name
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
        if link["kind"] == "sale": out.update(goods=[{k: g[k] for k in ("ref", "name", "price", "least", "most")} for g in x["goods"]], first=N.first_picked(x["goods"]), receive=[{**r, "from": int(_now(now) // C.DAY) + r["first"], "to": int(_now(now) // C.DAY) + r["last"]} for r in x["receive"]], code=x["code"])
        if link["kind"] == "donation": out.update({k: x.get(k) for k in ("least", "most", "first")})
        if link["kind"] == "collect": out["mine"] = s._share(link)[1]
        return {**out, "asks": x["asks"], "questions": x["questions"], "agree": x["agree"], "ways": x.get("ways") or s._ways(m), "countries": s._countries(m) if x["asks"].get("address") else []}

    def _share(s, link):
        waiting = [p["member"] for p in s.co.pays.values() if p["link"] == link["id"] and p["state"] == "asked"]
        got = N.share_free(list(link["shares"]), [k for k, v in link["paid_by"].items() if v >= link["shares"][k]], waiting)
        return got, link["shares"].get(got)

    def in_currency(s, code, currency, picked=None, amount=None, receive=None, promo=None, now=None):
        """{amount, currency, by, until, source} for this order in the buyer's currency: the seller's own price first, else the dated rate held
        for a short time, else None (it is simply not shown)."""
        t, link = _now(now), s._found(code)
        if not link or currency == link["currency"]: return None
        x, m, kind = link["setup"], link["merchant"], link["kind"]; key = s._promo_key(m, promo) if promo else None; code_ = s.p.cart.promos.get(key) if key else None; how = next((r for r in x["receive"] if r["name"] == receive), None)
        if kind == "sale": sum_ = N.order_total(x["goods"], picked or {}, code_, how); amount = sum_["total"] if sum_ else None
        if not amount: return None
        by = N.hand_price(kind, x, currency, link["total"], link["paid"], amount, picked, code_, how); r = s.p.cart.rates.get((link["currency"], currency)); q = {"amount": by, "until": None} if by is not None else K.quote(amount, r, t)
        if not q: return None
        s.quotes[(link["id"], currency, amount)] = q
        return {"amount": q["amount"], "currency": currency, "by": "shop" if by is not None else "rate", "until": q["until"], "source": None if by is not None else r["source"]}

    def order(s, code, answers=None, picked=None, amount=None, seen=None, lang="en", now=None, receive=None, promo=None, way=None, currency=None):
        """The buyer goes on to pay. `seen`: the total the page showed; `receive`: the name of the way to receive it; `promo`: a code the buyer
        used (the link's own one too, unless they took it off). {payment, amount} or {refused: [[where, why]]}."""
        t, link = _now(now), s._found(code)
        if not link: return {"refused": [["link", "unknown"]]}
        x, m, a, kind = link["setup"], link["merchant"], dict(answers or {}), link["kind"]; st, rule, member, lines = s.co.state(link["id"], t), s.policies(m), None, []
        if st in ("paid", "full", "ended", "stopped"): return {"refused": [["link", st]]}
        if not regions.enabled(s.co._biz(m)["country"], "paylinks"): return {"refused": [["link", "coming_soon"]]}
        x = N.asked(x, receive); bad = N.answer_problems(x, a, bool(rule["terms"]), s._countries(m))
        if way is not None and way not in (x.get("ways") or s._ways(m)): bad.append(["way", "not_offered"])
        if x["agree"] and rule["terms"] and a.get("agreed") is True and a.get("version") != rule["version"]: bad.append(["agree", "changed"])
        if kind == "sale":
            how = next((r for r in x["receive"] if r["name"] == receive), None); key = s._promo_key(m, promo) if promo else None
            if x["receive"] and how is None: bad.append(["receive", "missing"])
            sum_ = N.order_total(x["goods"], picked or {}, s.p.cart.promos.get(key) if key else None, how)
            if key and sum_:
                used = s.p.cart.uses.get(key, {}); who = lookup_digest(m + "|" + a["email"].strip().lower()) if a.get("email") else None; wait = [p.get("code_by") for p in s.co.pays.values() if p["state"] == "asked" and p.get("code") == key]
                of = s.p.cart.promos.get(key); why = "who" if of and of.get("each_once") and who is None else K.code_problem(of, sum_["goods"], sum(used.values()) + len(wait), who is not None and (used.get(who, 0) > 0 or who in wait), t)
                if why: bad.append(["code", why])
            if sum_ and not sum_["total"]: bad.append(["goods", "nothing_to_pay"])
            if sum_ is None: bad.append(["goods", "number"])
            else: amount, lines = sum_["total"], sum_["lines"]
            if sum_ and seen is not None and seen != amount: bad.append(["goods", "changed"])
        elif kind == "donation":
            if not N._int(amount, 1, 10 ** 15): bad.append(["amount", "amount"])
            elif N.range_problem(amount, x.get("least"), x.get("most")): bad.append(["amount", N.range_problem(amount, x.get("least"), x.get("most"))])
        elif kind == "collect":
            member, amount = s._share(link)
            if member is None: return {"refused": [["link", "all_waiting"]]}
        if currency and currency != link["currency"]:
            was = s.quotes.get((link["id"], currency, amount)); q = s.in_currency(code, currency, picked, amount, receive, promo, t) if was and was["until"] is None else None      # the shop's own price is read again, a rate is held as shown
            if not was or (was["until"] is None and (not q or q["amount"] != was["amount"])) or (was["until"] is not None and not K.quote_open(was, t)): bad.append(["currency", "rate_ended"])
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
        if kind == "sale" and key: s.co.pays[pid].update(code=key, code_by=who)
        if currency and currency != link["currency"]: s.co.pays[pid]["charged"] = {"amount": was["amount"], "currency": currency}
        s._reminded(link, kept.get("email"))
        s.orders[pid] = {"copy": link["at"].get(lookup_digest(code)), "receive": receive if kind == "sale" and x["receive"] else None, "off": sum_["discount"] if kind == "sale" else 0, "link": link["id"], "lines": lines, "hold": hold, "told": ref, "mail": mail, "agreed": rule["version"] if x["agree"] and rule["terms"] else None, "at": t}
        return {"payment": pid, "amount": s.co.pays[pid]["amount"], **({"charged": s.co.pays[pid]["charged"]} if s.co.pays[pid].get("charged") else {})}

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
        if p["state"] != "confirmed": return
        root = s.co.pays[p["fix_of"]] if p.get("fix_of") else p
        if root.get("code"): u = s.p.cart.uses.setdefault(root["code"], {}); u[root.get("code_by")] = u.get(root.get("code_by"), 0) + 1
        s._books(s.co.links[o["link"]], p, o)

    def _books(s, link, p, o):
        """A payment by link reaches LynkAcc once: as a bill LynkInv makes, paid already, or as the sale itself; a donation as a donation."""
        m, amount = link["merchant"], p["amount"]
        if link["setup"]["bill"]:
            told = json.loads(s.p.vault.get(o["told"]) or "{}") if o["told"] else {}; name = " · ".join(v for v in (told.get("company") or told.get("name"), told.get("tax")) if v) or "-"
            try:
                v = s.p.invoicing.issue(m, name, [{"name": link["about"], "qty_milli": 1000, "unit_minor": amount}], included=True, due_days=0)
                s.p.invoicing.record_payment(m, v["id"], "mobile_money", v["total_minor"], provider_confirmed=True, payment_ref=p["id"]); o["bill"] = v["number"]; return
            except PermissionError as why: s.failed.append({"merchant": m, "payment": p["id"], "why": str(why)}); o["no_bill"] = True      # the seller sees it beside the payment; the money still reaches the books below
        if link["kind"] == "donation": lines = [["1010", amount, 0], ["4300", 0, amount]]
        else: tot = s.p.invoicing.totals(m, [{"qty_milli": 1000, "unit_minor": amount}], included=True); lines = [l for l in (["1010", amount, 0], ["4000", 0, tot["net_minor"]], ["2100", 0, tot["tax_minor"]]) if l[1] or l[2]]
        s.p.books._post_journal(m, "link_payment", lines, "lynkcheckout")

    # ---- a buyer who wants to be reminded, once
    def remind_me(s, code, email, lang="en", now=None):
        """Only at the buyer's own wish; the address is kept for this one message and goes with it, or when they pay."""
        link, t = s._found(code), _now(now)
        if not link or s.co.state(link["id"], t) not in ("open", "part_paid"): return {"refused": "ended"}
        if N.check_email(email)["state"] != "ok": return {"refused": "format"}
        k = lookup_digest(link["id"] + "|" + email.strip().lower())
        if k not in link["reminds"] and len(link["reminds"]) >= N.SETUP["remind"]["most_people"]: return {"refused": "many"}
        if k not in link["reminds"]: link["reminds"][k] = {"mail": s.p.vault.put(f"checkout|{link['merchant']}", "email", email.strip()), "at": t, "lang": lang, "told": False}
        return {"at": link["reminds"][k]["at"] + N.SETUP["remind"]["after_hours"] * C.HOUR}

    def _reminded(s, link, email):
        r = link["reminds"].pop(lookup_digest(link["id"] + "|" + email.strip().lower()), None) if email else None
        if r: s.p.vault.drop(r["mail"])

    # ---- the seller's list of payments
    def payments(s, m, role, link_id, now=None):
        s._may(role, SEE); link, t = s._mine(m, link_id), _now(now); out = []
        for p in sorted((p for p in s.co.pays.values() if p["link"] == link["id"]), key=lambda p: -p["asked_at"]):
            o = s.orders.get(p["id"], {}); names = {g["ref"]: g["name"] for g in link["setup"].get("goods", ())}
            out.append({"payment": p["id"], "amount": p["amount"], "currency": p["currency"], "state": p["state"], "at": p.get("answered_at", p["asked_at"]), "lines": [{"name": names[l["ref"]], "n": l["n"]} for l in o.get("lines", ())], "told": bool(o.get("told")), "terms": o.get("agreed"), "copy": o.get("copy"), "receive": o.get("receive"), "off": o.get("off", 0), "bill": o.get("bill"), "no_bill": bool(o.get("no_bill"))})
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
        for link in s.co.links.values():
            for k, r in list(link.get("reminds", {}).items()):
                live = s.co.state(link["id"], t) in ("open", "part_paid")
                if live and N.remind_due(r["at"], r["told"], t): r["told"] = True; s.co._signal(link["merchant"], "CheckoutReminderSent", {"link": link["id"], "kind": link["kind"], "channel": "email", "lang": r["lang"], "by_automation": "pay-link-reminder"}, t); continue      # the message engine takes the address now; it goes with the next round
                if r["told"] or not live: link["reminds"].pop(k); s.p.vault.drop(r["mail"])
        for pid, o in s.orders.items():
            st = s.co.pays[pid]["state"]; end = o["at"] + (N.SETUP["keep_days"] * C.DAY if st == "confirmed" else C.RULES["fix"]["hours"] * C.HOUR)
            if st != "asked" and t >= end:
                for k in ("told", "mail"):
                    if o[k]: s.p.vault.drop(o[k]); o[k] = None
