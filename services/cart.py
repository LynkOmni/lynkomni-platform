"""LynkCart's basket in the cloud (section 7), on the rules of core/cart.py and the links of services/checkout.py.

- The buyer's page shows one summary that adds up exactly; every change is worked out here again, never taken from the page.
- An order may be paid with gift cards or store credit and another way. The cards are held while the provider decides and are used only
  once it has confirmed the rest; when it fails they are free again. A card that covers everything needs no provider.
- A saved way is a reference the licensed provider keeps; LynkOmni keeps that reference, the way and its last four digits, only on the
  buyer's yes. Paying with it asks for the step-up card where the rule says so (identity/ways_in.py step_up).
- A price in the buyer's currency comes from a dated rate a source gave; the page's quote is refused once its time is over.
- A subscription runs under the buyer's own instruction held by the provider: told before each payment, never above what was agreed,
  stopped in one tap.
- A seller's own domain counts once its own record is found; the pay step always stays on LynkOmni's address.
- Figures are counts for each day, way and country, never who; a visit is known only by today's digest."""
import secrets
import time

from contract.tools.validate_contract import uuid7
from core import cart as K, checkout as C, regions
from core.reservations import Reservations
from core.secrethash import lookup_digest


def _now(n): return time.time() if n is None else n


class Cart:
    def __init__(s, platform, signed=None):
        s.p, s.co = platform, platform.checkout
        s.signed = signed or (lambda m, country: s._country_ways(country))      # the ways the seller's signed provider offers; the sandbox offers all of the country's
        s.promos, s.uses = {}, {}      # (merchant, code digest) -> rule; the same -> {buyer: times}
        s.saved, s.plans, s.rates, s.sold = {}, {}, {}, {}
        s.counts, s.today, s.tests, s.tries = {}, {}, {}, {}
        s.holds, s.on_hand, s._at = {}, {}, None      # stock held while the provider decides; (merchant, ref) -> what is there
        s.co.on_answer.append(s._answered)

    def _country_ways(s, country):
        pack = regions.country(country) or {}
        return list(dict.fromkeys(w for k in ("card_networks", "wallets", "providers") for w in pack.get(k) or ()))

    def _has(s, m, feature): return bool(s.p.billing.entitlement(m, "lynkcheckout").get(feature))

    # ---- the seller's side
    def _emit(s, m, type_, payload, now=None): return s.p.cloud.signal(m, type_, payload, now=now)

    def make(s, m, by, lines, included=False, delivery=0, offers=(), ref=None, ways=None, days=None, now=None):
        """A basket link. lines and offers: [{ref, price, qty, tax_bp}]; offers are shown beside the order and never ticked. `ways`: the
        ways to receive it, {id: fee}, the buyer's choice (else `delivery` is the one fee)."""
        if ways is not None and (not ways or any(C.whole(f, 0) != f for f in ways.values())): raise ValueError("each way to receive has its fee")
        rows = [{"ref": str(l["ref"]), "price": l["price"], "qty": l["qty"], "tax_bp": l.get("tax_bp", 0)} for l in lines]
        delivery = min(ways.values()) if ways else delivery; total = K.summary(rows, included, None, delivery)["total"]
        got = s.co.make(m, "basket", by, items=[{"ref": r["ref"], "price": r["price"], "qty": r["qty"]} for r in rows], ref=ref, days=days, side="external", now=now)
        link = s.co.links[got["link"]]; link["total"] = C.whole(total)
        link["cart"] = {"lines": rows, "included": bool(included), "delivery": delivery, "offers": {str(o["ref"]): {"ref": str(o["ref"]), "price": o["price"], "qty": o["qty"], "tax_bp": o.get("tax_bp", 0)} for o in offers}, "code": None, "stored": [], "buyer": None, "tip": 0, "ways": dict(ways) if ways else None, "way": min(ways, key=ways.get) if ways else None}
        return got

    def set_code(s, m, text, now=None, **rule):
        """A discount code: {off_bp} or {off}, with least, ends_at, most_uses and each_once. The seller sees their own codes; a buyer's typing is compared by its digest."""
        t = K.code_text(text)
        if not t: raise ValueError("a code has 4 to 24 plain letters and digits")
        if (rule.get("off_bp") is None) == (rule.get("off") is None): raise ValueError("a code takes off a share or an amount")
        if rule.get("off_bp") is not None and not 0 < C.whole(rule["off_bp"]) <= 10000 or rule.get("off") is not None and not C.whole(rule["off"]): raise ValueError("a code takes something off")
        key = (m, lookup_digest(m + "|" + t))
        if key in s.promos: raise ValueError("you already have this code")
        s.promos[key] = {"text": t, **{k: rule.get(k) for k in ("off_bp", "off", "least", "ends_at", "most_uses", "each_once")}}

    def codes(s, m): return [{**r, "uses": sum(s.uses.get(k, {}).values())} for k, r in s.promos.items() if k[0] == m]

    def end_code(s, m, text, now=None):
        """No new order can use it; orders that did keep it."""
        s.promos[(m, lookup_digest(m + "|" + (K.code_text(text) or "")))]["ends_at"] = _now(now)

    # ---- the buyer's page
    def _cart(s, code, now):
        found = s.co.by_code.get(lookup_digest(code)); link = s.co.links.get(found[1]) if found and found[0] == "link" else None
        if not link or "cart" not in link: raise ValueError("unknown basket")
        if s.co.state(link["id"], now) != "open": raise ValueError(s.co.state(link["id"], now))
        if any(p["link"] == link["id"] and p["state"] == "asked" for p in s.co.pays.values()): raise ValueError("already_waiting")
        return link, link["cart"]

    def _work(s, link, now):
        """Everything worked out again: the summary, what the cards pay and what another way pays."""
        c = link["cart"]; promo = s.promos.get(c["code"]) if c["code"] else None
        if promo and s._why(link, c["code"], c["buyer"], now): c["code"], promo = None, None      # it stopped fitting: taken off, never silently kept
        m = K.summary(c["lines"], c["included"], promo, c["delivery"], c["tip"]); link["total"] = m["total"]
        held = [{"id": v, "held": s.p.office_money.balance(link["merchant"], v) - s._waiting(v)} for v in c["stored"]]
        return m, K.split(m["total"], held)

    def _why(s, link, key, buyer, now):
        """Why this code cannot be used on this basket now, or None. A payment still waiting for the provider counts as a use."""
        c = link["cart"]; used = s.uses.get(key, {}); asked = [p["buyer"] for p in s.co.pays.values() if p["state"] == "asked" and p.get("code") == key]
        return K.code_problem(s.promos.get(key), K.summary(c["lines"], c["included"])["goods"], sum(used.values()) + len(asked), buyer is not None and (used.get(buyer, 0) > 0 or buyer in asked), now)

    def _waiting(s, voucher):
        """What is held on a card by payments the provider has not answered yet: a card is never used twice at once."""
        return sum(part["amount"] for p in s.co.pays.values() if p["state"] == "asked" for part in p.get("stored", ()) if part["id"] == voucher)

    def view(s, code, now=None):
        t = _now(now); link, c = s._cart(code, t); m, sp = s._work(link, t)
        return {**m, "currency": link["currency"], "parts": sp["parts"], "rest": sp["rest"], "code_on": bool(c["code"]), "ways": c["ways"], "way": c["way"], "offers": [c["offers"][r] for r in K.offers(list(c["offers"]), [l["ref"] for l in c["lines"]], "basket")]}

    def add_offer(s, code, ref, on=True, now=None):
        """The buyer adds an item offered beside the order, or takes it off again; nothing else can be added here."""
        t = _now(now); link, c = s._cart(code, t); o = c["offers"].get(ref)
        if not o: raise ValueError("this item is not offered here")
        c["lines"] = [l for l in c["lines"] if l["ref"] != ref] + ([o] if on else [])
        if not c["lines"]: raise ValueError("a basket needs an item")
        return s.view(code, t)

    def receive(s, code, way, now=None):
        """The buyer's choice of how to receive it; the fee follows."""
        t = _now(now); link, c = s._cart(code, t)
        if not c["ways"] or way not in c["ways"]: raise ValueError("this way is not offered here")
        c["way"], c["delivery"] = way, c["ways"][way]; return s.view(code, t)

    def tip(s, code, amount, now=None):
        """The buyer's own tip, or 0 to take it off."""
        t = _now(now); link, c = s._cart(code, t); c["tip"] = C.whole(amount, 0); return s.view(code, t)

    def set_stock(s, m, ref, on_hand_milli):
        """What is on hand of one item; an item without it is never held (a service, or goods not counted)."""
        s.on_hand[(m, ref)] = C.whole(on_hand_milli, 0)

    def _hold(s, link, pid_lines, t):
        """Holds every counted item for this order, or none: returns the item that is short, or None."""
        m, got, s._at = link["merchant"], [], t
        for n, l in enumerate(pid_lines):
            if (m, l["ref"]) not in s.on_hand: continue
            rid = f"{uuid7()}:{n}"; r = s._holds(m).reserve(rid, l["ref"], l["qty"], link["id"], s.on_hand[(m, l["ref"])], t)
            if not r["ok"]:
                for x in got: s._holds(m).on_payment(x, "failed", t)
                return l["ref"]
            got.append(rid)
        link["holds"] = got; return None

    def _settle(s, link, paid, t):
        """The provider's answer for what was held: sold, or free again. A late yes is still served; what is then missing is flagged for the owner."""
        m, s._at = link["merchant"], t; H = s._holds(m)
        for rid in link.pop("holds", ()):
            h = H.holds[rid]; H.on_payment(rid, "confirmed" if paid else "failed", t)
            if not paid: continue
            k = (m, h["product"]); s.on_hand[k] -= h["qty_milli"]
            if s.on_hand[k] < 0: s._emit(m, "StockConflictFlagged", {"product_id": h["product"], "short_milli": -s.on_hand[k], "reason": "late_payment"}, t)

    def _holds(s, m):
        if m not in s.holds: s.holds[m] = Reservations(lambda type_, payload: s._emit(m, type_, payload, s._at))
        return s.holds[m]

    def use_code(s, code, text, buyer=None, now=None):
        """The summary with the code, or {refused}. Ten wrong tries on one basket end the trying."""
        t = _now(now); link, c = s._cart(code, t)
        if not text: c["code"] = None; return s.view(code, t)
        if s.tries.get(link["id"], 0) >= K.CART["codes"]["wrong_tries"]: return {"refused": "too_many_tries"}
        c["buyer"] = buyer or c["buyer"]; key = (link["merchant"], lookup_digest(link["merchant"] + "|" + (K.code_text(text) or "")))
        why = s._why(link, key, c["buyer"], t)
        if why: s.tries[link["id"]] = s.tries.get(link["id"], 0) + (why == "unknown"); return {"refused": why}
        c["code"] = key; return s.view(code, t)

    def use_cards(s, code, vouchers, now=None):
        """Gift cards and store credit, in the buyer's order."""
        t = _now(now); link, c = s._cart(code, t); K.split(0, [{"id": v, "held": 0} for v in vouchers])
        if any(s.p.office_money.balance(link["merchant"], v) <= 0 for v in vouchers): raise ValueError("nothing is left on this card")
        c["stored"] = list(vouchers); return s.view(code, t)

    def add_card(s, code, typed, now=None):
        """Adds the card whose printed code was typed. {refused} when it is not known, holds nothing, or after ten wrong tries."""
        t = _now(now); link, c = s._cart(code, t); m = link["merchant"]
        if s.tries.get(link["id"], 0) >= K.CART["codes"]["wrong_tries"]: return {"refused": "too_many_tries"}
        want = "".join(x for x in str(typed or "").upper() if x.isalnum())
        hit = [x["id"] for x in s.p.office_money.stored_value(m)["cards"] if len(want) == K.CART["stored"]["code_length"] and secrets.compare_digest(K.card_code(x["id"]).replace("-", "").encode(), want.encode()) and x["held"] - s._waiting(x["id"]) > 0]
        if len(hit) != 1 or hit[0] in c["stored"]: s.tries[link["id"]] = s.tries.get(link["id"], 0) + 1; return {"refused": "unknown"}
        return s.use_cards(code, c["stored"] + hit, t)

    # ---- ways to pay
    def ways(s, code, buyer=None, now=None):
        t = _now(now); link, _ = s._cart(code, t); country = s.co._biz(link["merchant"])["country"]
        used = [p["way"] for p in s.co.pays.values() if buyer and p.get("buyer") == buyer and p["state"] == "confirmed" and p.get("way")]
        return {"ways": K.ways(s._country_ways(country), s.signed(link["merchant"], country), used), "saved": [{"id": i, "way": x["way"], "last4": x["last4"], "use": K.saved_use(x, max(1, s._work(link, t)[1]["rest"]), t)} for i, x in s.saved.items() if x["buyer"] == buyer] if buyer else []}

    def keep_way(s, buyer, way, provider_ref, last4, yes, now=None):
        """Keeps the provider's own reference for this way, only on the buyer's yes; never a card number."""
        if not yes: return None
        if not buyer or not (last4 is None or (str(last4).isdigit() and len(str(last4)) == 4)) or sum(c.isdigit() for c in str(provider_ref)) >= 12 and str(provider_ref).isdigit(): raise ValueError("only the provider's own reference and four last digits")
        if sum(1 for x in s.saved.values() if x["buyer"] == buyer) >= K.CART["saved"]["most"]: raise ValueError("full")
        i = uuid7(); s.saved[i] = {"buyer": buyer, "way": way, "ref": provider_ref, "last4": last4, "most_paid": 0, "last_used": _now(now)}; return i

    def forget_way(s, buyer, i):
        if s.saved.get(i, {}).get("buyer") != buyer: raise ValueError("unknown way")
        del s.saved[i]

    # ---- the buyer's own currency
    def set_rate(s, src, dst, num, den, source, at):
        """A dated rate from a named source: num/den of dst's minor units for each of src's."""
        if not str(source).strip(): raise ValueError("a rate names its source")
        s.rates[(src, dst)] = {"num": C.whole(num), "den": C.whole(den), "source": source, "at": at}

    def in_currency(s, code, currency, now=None):
        """{amount, until, currency, source} for what is left to pay, or None: without a known rate it is simply not shown."""
        t = _now(now); link, _ = s._cart(code, t); rest = s._work(link, t)[1]["rest"]; r = s.rates.get((link["currency"], currency)); q = K.quote(rest, r, t) if rest else None
        if q: link["cart"]["quote"] = {**q, "currency": currency, "of": rest}
        return {**q, "currency": currency, "source": r["source"]} if q else None

    # ---- paying
    def pay(s, code, seen_total, way=None, buyer=None, saved=None, stepup_token=None, quoted=None, lang="en", now=None):
        """Pays what the buyer saw. {paid} when cards cover it all, {payment} when the provider is asked, or {refused}: price_changed,
        step_up, rate_ended, way."""
        t = _now(now); link, c = s._cart(code, t); c["buyer"] = buyer or c["buyer"]; m, sp = s._work(link, t)
        if m["total"] != seen_total: return {"refused": "price_changed", "total": m["total"]}
        if not sp["rest"]:
            short = s._hold(link, c["lines"], t)
            if short: return {"refused": "not_enough_stock", "ref": short}
            s._step(link, "asked", "stored_value", t); s._use(link, sp["parts"], c["buyer"], t); s._step(link, "paid", "stored_value", t); return {"paid": True}
        if saved:
            x = s.saved.get(saved)
            if not x or x["buyer"] != buyer: raise ValueError("unknown way")
            way = x["way"]
            if K.saved_use(x, sp["rest"], t) == "step_up" and not s.p.account.ways.step_up_valid(stepup_token, "large_payment", now=t, person=buyer): return {"refused": "step_up"}
        if way not in s.ways(code, buyer, t)["ways"]: return {"refused": "way"}
        q = c.get("quote") if quoted else None
        if quoted and not (q and q["currency"] == quoted and q["of"] == sp["rest"] and K.quote_open(q, t)): return {"refused": "rate_ended"}
        short = s._hold(link, c["lines"], t)
        if short: return {"refused": "not_enough_stock", "ref": short}
        link["held"] = sum(p["amount"] for p in sp["parts"])
        try: pid = s.co._ask(link, sp["rest"], None, None, None, lang, False, False, t)
        except Exception: link["held"] = 0; s._settle(link, False, t); raise
        s.co.pays[pid].update(way=way, buyer=buyer or c["buyer"], stored=sp["parts"], saved=saved, code=c["code"], charged={"amount": q["amount"], "currency": q["currency"]} if q else None)
        s._step(link, "asked", way, t); return {"payment": pid, "rest": sp["rest"], **({"charged": s.co.pays[pid]["charged"]} if q else {})}

    def _use(s, link, parts, buyer, t):
        """The cards are used now, each once; a code counts as used by this buyer; what was held is sold."""
        s._settle(link, True, t)
        for x in parts:
            s.p.c.store.append(link["merchant"], "server", "VoucherRedeemed", {"redemption_id": uuid7(), "voucher_id": x["id"], "amount": x["amount"], "currency": link["currency"], "side": "external"})
            link["paid"] += x["amount"]
        k = link["cart"]["code"]
        if k: s.uses.setdefault(k, {}); s.uses[k][buyer] = s.uses[k].get(buyer, 0) + 1
        s._emit(link["merchant"], "CartPaid", {"link": link["id"], "total": link["total"], "currency": link["currency"], "by_cards": sum(x["amount"] for x in parts)}, t)

    def _answered(s, p, t):
        link = s.co.links[p["link"]]
        if "cart" not in link or "way" not in p: return
        link["held"] = 0
        if p["state"] != "confirmed": s._settle(link, False, t); return
        s._use(link, p["stored"], p["buyer"], t); s._step(link, "paid", p["way"], t); x = s.saved.get(p["saved"]) if p.get("saved") else None
        if x: x["most_paid"], x["last_used"] = max(x["most_paid"], p["amount"]), t

    # ---- subscriptions
    def make_plan(s, m, by, what, amount, every, trial_days, most, now=None, other=None, no_way=False, once=()):
        """What a seller offers: a page any buyer opens with its link. `what` is the seller's own words. `other`: the same subscription in another
        rhythm {every, amount, most}; `no_way`: the free days start without a way to pay; `once`: items paid once, on the first day."""
        why = K.plan_ok(every, trial_days, amount, most) or (K.plan_other(every, amount, other) if other else None) or ("trial" if no_way and not trial_days else None)
        once = [{"ref": str(x["ref"]), "name": str(x["name"]).strip()[:120], "price": C.whole(x["price"]), "qty": C.whole(x.get("qty", 1000)), "tax_bp": C.whole(x.get("tax_bp", 0), 0)} for x in once]
        if len(once) > K.CART["plan"]["once_most"] or any(not x["price"] or not x["qty"] for x in once): why = why or "once"
        if why: return {"refused": why}
        if not s._has(m, "recurring"): return {"refused": "plan"}
        code = secrets.token_urlsafe(24); s.sold[lookup_digest(code)] = {"id": uuid7(), "merchant": m, "by": by, "what": str(what).strip()[:120], "amount": amount, "every": every, "trial": trial_days, "most": most, "currency": s.co._biz(m)["currency"], "open": True, "other": {k: other[k] for k in ("every", "amount", "most")} if other else None, "no_way": bool(no_way), "once": once}
        return {"code": code, "url": f"https://pay.lynkomni.com{C.RULES['link']['path']}#{code}"}

    def _have(s, x, buyer): return next((i for i, p in s.plans.items() if p["buyer"] == buyer and p["ref"] == x["id"] and p["state"] != "stopped"), None)
    def _free(s, x, buyer): return 0 if any(p["buyer"] == buyer and p["ref"] == x["id"] and p["trial"] for p in s.plans.values()) else x["trial"]

    def plan_page(s, code, buyer=None):
        """What the page shows; to a buyer who is known also the subscription they have, and no free days a second time."""
        x = s.sold.get(lookup_digest(code)); have = s._have(x, buyer) if x and buyer else None
        if not x or not (x["open"] or have): return None
        return {**{k: x[k] for k in ("what", "amount", "every", "most", "currency", "other", "no_way", "once")}, "trial": s._free(x, buyer) if buyer else x["trial"], "have": have, "today": K.summary(x["once"], True)["total"] if x["once"] else 0, "compare": K.plan_compare(x["every"], x["amount"], x["other"]) if x["other"] else None}


    def join_plan(s, code, buyer, agreed, now=None, channel="email", lang="en", every=None, trial=None):
        """The buyer's yes to the payments, up to the highest price shown. Without it nothing starts, except free days that need no way to pay.
        `every`: the rhythm they chose where two are offered; `trial`: the free days the page showed."""
        x = s.sold.get(lookup_digest(code))
        if not x or not x["open"]: return {"refused": "ended"}
        free, have = s._free(x, buyer), s._have(x, buyer); quiet = x["no_way"] and free > 0 and agreed is not True
        if have: return {"refused": "already_on", "plan": have}
        if agreed is not True and not quiet: return {"refused": "not_agreed"}
        if x["other"] and every not in (x["every"], x["other"]["every"]): return {"refused": "choose"}
        if (x["trial"] if trial is None else trial) != free: return {"refused": "free_used"}
        how = x["other"] if x["other"] and every == x["other"]["every"] else x; r = s.start_plan(x["merchant"], buyer, how["amount"], how["every"], free, how["most"], x["id"], now, channel, lang, quiet)
        if x["once"] and "plan" in r:
            first = s.make(x["merchant"], x["by"], x["once"], included=True, now=now)
            s.plans[r["plan"]]["today"] = first["link"]; r["today"] = first["code"]
        return r

    def sold_plans(s, m, now=None):
        """The seller's subscriptions: how many are on, the next payment's day and how many payments are held. Never who."""
        today, out = int(_now(now) // K.DAY), []
        for x in s.sold.values():
            if x["merchant"] != m: continue
            on = [p for p in s.plans.values() if p["ref"] == x["id"] and p["state"] == "on"]
            out.append({**{k: x[k] for k in ("id", "what", "amount", "every", "trial", "most", "currency", "open", "other", "no_way", "once")}, "buyers": len(on), "free": sum(p["ref"] == x["id"] and p["state"] == "free" for p in s.plans.values()), "next": min([d for d in (K.plan_day(p["start"], p["trial"], p["every"], p["n"]) for p in on) if d >= today], default=None), "over": sum(p["amount"] > p["most"] for p in on)})
        return out

    def price_plan(s, m, i, amount, every=None):
        """A new price for everyone on it: told before the next payment, and never taken from a buyer above what they agreed to."""
        x = next((x for x in s.sold.values() if x["id"] == i and x["merchant"] == m), None)
        if not x: raise ValueError("unknown subscription")
        every = every or x["every"]; how = x if every == x["every"] else x["other"]
        if not how or how["every"] != every: raise ValueError("unknown rhythm")
        how["amount"] = C.whole(amount); how["most"] = max(how["most"], how["amount"])
        for k, p in s.plans.items():
            if p["ref"] == i and p["every"] == every: s.set_plan_price(m, k, amount)

    def close_plan(s, m, i):
        """No new buyer can join; the ones on it stay until they stop."""
        x = next((x for x in s.sold.values() if x["id"] == i and x["merchant"] == m), None)
        if not x: raise ValueError("unknown subscription")
        x["open"] = False

    def start_plan(s, m, buyer, amount, every, trial_days, most, ref, now=None, channel="email", lang="en", free=False):
        """A subscription waits until the provider holds the buyer's own instruction; `amount` is the price today, `most` the highest they agree to.
        When the first payment comes within the days of notice, the page where they said yes told them its day and amount."""
        t = _now(now); why = K.plan_ok(every, trial_days, amount, most); biz = s.co._biz(m)
        if why: return {"refused": why}
        if not s._has(m, "recurring"): return {"refused": "plan"}
        if not regions.enabled(biz["country"], "paylinks"): return {"refused": "coming_soon"}
        i = uuid7(); s.plans[i] = {"merchant": m, "buyer": buyer, "amount": amount, "currency": biz["currency"], "every": every, "trial": trial_days, "most": most, "ref": ref, "start": int(t // K.DAY), "n": 0, "told": amount if trial_days <= K.CART["plan"]["tell_days"] else None, "state": "free" if free else "waiting", "free": free, "paid": [], "channel": channel, "lang": lang}
        if free: s.plans[i]["told"] = None
        s._emit(m, "CartPlanMoved", {"plan": i, "state": s.plans[i]["state"]}, t); return {"plan": i, "first": K.plan_day(int(t // K.DAY), trial_days, every, 0)}

    def _plan_to(s, i, state, t):
        x = s.plans[i]
        if state not in K.CART["plan"]["states"][x["state"]]: raise ValueError("not_now")
        x["state"] = state; s._emit(x["merchant"], "CartPlanMoved", {"plan": i, "state": state}, t)

    def instruction_answer(s, i, held, now=None):
        """The provider's answer, once: it holds the buyer's instruction, or not."""
        x, t = s.plans[i], _now(now)
        if x["state"] != "waiting": return
        if held and x.get("today") and s.co.state(x["today"], t) != "paid": raise ValueError("today_first")      # the items of the first day are paid first
        s._plan_to(i, "on" if held else "free" if x["free"] and int(t // K.DAY) < x["start"] + x["trial"] else "stopped", t)

    def go_on(s, buyer, i, agreed, now=None):
        """The buyer's yes during free days that began without a way to pay: from here it is a subscription like any other."""
        x, t = s.plans.get(i, {}), _now(now)
        if x.get("buyer") != buyer: raise ValueError("unknown subscription")
        if agreed is not True: return {"refused": "not_agreed"}
        if x["state"] != "free": return {"refused": "ended" if x["state"] == "stopped" else "already_on"}
        first = K.plan_day(x["start"], x["trial"], x["every"], 0); x["told"] = x["amount"] if first - int(t // K.DAY) <= K.CART["plan"]["tell_days"] else None
        s._plan_to(i, "waiting", t); return {"plan": i, "first": first}

    def set_plan_price(s, m, i, amount):
        x = s.plans.get(i)
        if not x or x["merchant"] != m: raise ValueError("unknown subscription")
        x["amount"] = C.whole(amount)

    def agree_more(s, buyer, i, most):
        """The buyer's own yes to a higher limit, held by the provider with their instruction."""
        if s.plans.get(i, {}).get("buyer") != buyer: raise ValueError("unknown subscription")
        s.plans[i]["most"] = C.whole(most)

    def stop_plan(s, buyer, i, now=None):
        if s.plans.get(i, {}).get("buyer") != buyer: raise ValueError("unknown subscription")
        s._plan_to(i, "stopped", _now(now))

    def plans_day(s, m, now=None):
        """The day's work for one seller: who is told, what is asked of the provider and what is held. A day missed is never paid later."""
        t = _now(now); today, out = int(t // K.DAY), []
        for i, x in s.plans.items():
            if x["merchant"] != m: continue
            if x["state"] == "free":
                end = x["start"] + x["trial"]; due = K.free_due(end, today, x.get("said"))
                if due == "tell": x["said"] = True; out.append({"what": "tell", "plan": i, "day": end, "amount": x["amount"], "why": "free_ends"})
                if due == "end": s._plan_to(i, "stopped", t)
            if x["state"] != "on": continue
            day = K.plan_day(x["start"], x["trial"], x["every"], x["n"])
            while K.plan_due(day, today, None, 1, 1) == "missed": x["n"], x["told"] = x["n"] + 1, None; day = K.plan_day(x["start"], x["trial"], x["every"], x["n"])
            what = K.plan_due(day, today, x["told"], x["amount"], x["most"])
            if what == "tell": x["told"] = min(x["amount"], x["most"]) if x["amount"] <= x["most"] else 0; out.append({"what": "tell", "plan": i, "day": day, "amount": x["amount"], "why": None if x["amount"] <= x["most"] else "over_most"})
            elif what in ("pay", "hold"):
                if what == "pay": x["paid"].append({"day": day, "amount": x["amount"], "state": "asked"})
                out.append({"what": what, "plan": i, "day": day, "amount": x["amount"], "why": None if what == "pay" else "over_most" if x["amount"] > x["most"] else "not_told"}); x["n"], x["told"] = x["n"] + 1, None
        return out

    def plan_answer(s, i, day, confirmed):
        for p in s.plans[i]["paid"]:
            if p["day"] == day and p["state"] == "asked": p["state"] = "confirmed" if confirmed else "failed"

    # ---- the seller's own domain (the pay step stays on LynkOmni's address)
    def ask_domain(s, m, text): return s.p.domains.ask(m, "pay", text)
    def check_domain(s, m, records): return s.p.domains.check(m, "pay", records)

    def address(s, m, code):
        return f"https://{s.p.domains.host(m, 'pay') or 'pay.lynkomni.com'}{C.RULES['link']['path']}#{code}"

    # ---- figures and the fair test
    def _once(s, day, *what):
        d = lookup_digest("|".join(map(str, (day, *what))))
        if (day, d) in s.today: return None
        for k in [k for k in s.today if k[0] < day]: del s.today[k]
        s.today[(day, d)] = True; return d

    def _step(s, link, step, way, t):
        k = (link["merchant"], int(t // K.DAY), way or "", s.co._biz(link["merchant"])["country"]); r = s.counts.setdefault(k, dict.fromkeys(K.CART["figures"]["steps"], 0)); r[step] += 1
        if link.get("layout") and step == "paid": s.tests[link["merchant"]][link["layout"]]["paid"] += 1

    def opened(s, code, visit, now=None):
        """The page was opened: counted once a day for each visit. When a test runs, says which layout this visit sees."""
        t = _now(now); link, _ = s._cart(code, t); day = int(t // K.DAY); d = s._once(day, "open", link["id"], visit)
        if d: s._step(link, "opened", None, t)
        if link["merchant"] not in s.tests: return "a"
        if not link.get("layout"): link["layout"] = K.layout(lookup_digest(f"{link['id']}|{visit}")); s.tests[link["merchant"]][link["layout"]]["n"] += 1
        return link["layout"]

    def went_on(s, code, visit, now=None):
        t = _now(now); link, _ = s._cart(code, t)
        if s._once(int(t // K.DAY), "on", link["id"], visit): s._step(link, "went_on", None, t)

    def start_test(s, m): s.tests[m] = {k: {"n": 0, "paid": 0} for k in K.CART["layout_test"]["layouts"]}

    def test_result(s, m): return {**{k: dict(v) for k, v in s.tests[m].items()}, "result": K.compare(s.tests[m]["a"], s.tests[m]["b"])}

    def figures(s, m, now=None):
        """The last days: the whole page from opened to paid, and by way to pay how many of those asked were paid. Small groups are hidden."""
        day, steps = int(_now(now) // K.DAY), K.CART["figures"]["steps"]; rows = [(k, v) for k, v in s.counts.items() if k[0] == m and day - K.CART["figures"]["days"] < k[1] <= day]
        whole = {x: sum(v[x] for _, v in rows) for x in steps}; by = {}
        for (_, _, way, _), v in rows:
            if way: r = by.setdefault(way, {"asked": 0, "paid": 0}); r["asked"] += v["asked"]; r["paid"] += v["paid"]
        return {"page": K.funnel([{"key": "all", **whole}]), "ways": K.funnel([{"key": w, "opened": r["asked"], "went_on": r["asked"], "asked": r["asked"], "paid": r["paid"]} for w, r in sorted(by.items())])}
