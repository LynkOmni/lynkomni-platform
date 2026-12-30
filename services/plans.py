"""An entity's LynkOmni plans in the cloud (SAVER 10.1 to 10.6): what it holds, what a change would really cost, and the change
itself, on core/plan_clock.py. Everything is rebuilt from the event log, so the order of the events decides, also when two people
change plans in the same second.

A change is first a price (quote), then a yes by the owner or the billing manager, then the payment partner's own confirmation, written
by the cloud alone. The price seen is the price paid: when the sum has moved in between, the lower one counts and staff are told."""
from datetime import date
from core import saver
from core.books import rate_bp
from core.money import to_minor
from core.plan_clock import PlanClock
from core.regions import country
from core.secrethash import lookup_digest
import secrets
from services import billing as B

ACTS = ("buy", "change", "drop", "keep", "give_back", "swap", "pause", "wake")
PAID = ("buy", "change", "swap", "wake")                                                      # these wait for the payment partner


class PlanDesk:
    def __init__(s, c, billing, role):
        """role(account, person): the person's base role; "billing_manager" comes from name_manager below."""
        s.c, s.billing, s.role, s.quotes, s.n = c, billing, role, {}, 0

    # ---- prices in the entity's own currency
    def _local(s, account, usd, index=True):
        pr = s.c.profile(account)
        k = country(pr["country"]).get("price_index", 1.0) if index else 1
        return s.c.fx.convert(to_minor(usd * k, B.PRICE_CURRENCY), B.PRICE_CURRENCY, s.billing.bill_currency(account))

    def prices(s, account):
        """Every plan with a fixed price, from billing only. A plan by agreement is not here."""
        out = {f: {t: s._local(account, usd, v[4] != "developer") for t, usd in zip(v[2], v[3]) if usd and t != "enterprise"}
               for f, v in B.FAMILIES.items()}
        out["storefront"] = {t: s._local(account, usd) for t, usd in zip(B.STOREFRONT_TIERS, B.STOREFRONT_PRICES) if usd}
        out[B.BOOKING_BUSINESS] = {t: s._local(account, usd) for t, usd in zip(B.BOOKING_BUSINESS_TIERS, B.BOOKING_BUSINESS_PRICES) if usd}
        return out

    def _taxed(s, account, amount):
        return saver.with_tax(amount, rate_bp(country(s.c.profile(account)["country"])["tax_rate"]))

    # ---- the clock, rebuilt from the log
    def _new(s, account):
        return PlanClock(s.prices(account), B.PLAN_DEALS, deals=s._sector(account), includes=B.INCLUDES)

    def _line(s, account):
        """Every company that ever counted its plans with this one, and all their changes in the order they were written."""
        seen, todo = {account}, [account]
        while todo:
            for e in s.c.store.of(todo.pop(), "plan.group"):
                for a in (e["payload"]["with"], *e["payload"].get("others", ())):
                    if a not in seen:
                        seen.add(a)
                        todo.append(a)
        return sorted((e for a in seen for e in s.c.store.of(a, "plan.changed", "plan.run", "plan.group")), key=lambda e: e["seq"])

    def _clocks(s, account):
        """{company: its clock}; companies counted together share one, in which each plan is named company|plan."""
        ks, sets = {}, {}
        for e in s._line(account):
            x, a = e["payload"], e["merchant"]
            at = date.fromisoformat(x["day"])
            if x["act"] == "told":                                             # the other company's own pointer to the same change
                continue
            if a not in ks:
                ks[a] = PlanClock(x["prices"], B.PLAN_DEALS, deals=x["deals"], includes=B.INCLUDES)
            k, n = ks[a], s._name(sets, a)
            if x["act"] == "join":
                b = x["with"]
                for c in (a, b):
                    if c not in sets:
                        sets[c], ks[c] = {c}, ks[c].named(c)
                ks[a].join(at, ks[b])
                k = ks[a]
                both = sets[a] | sets[b]
                for c in both:
                    ks[c], sets[c] = k, both
            elif x["act"] == "leave":
                out = k.leave(at, a)
                left = sets.pop(a) - {a}
                ks[a] = out
                for c in left:
                    sets[c] = left
                if len(left) == 1:                                            # one company alone is no group any more
                    c = next(iter(left))
                    ks[c] = k.leave(at, c, last=True)
                    sets.pop(c)
            elif x["act"] == "run":
                k.run(at, fails=tuple(n(p) if "|" not in p else p for p in x["fails"]))
            elif x["act"] == "pay_late":
                k.pay_late(at, n(x["plan"]))
            else:
                k.run(at)
                s._do(k, at, x["act"], n(x["plan"]), x.get("tier"), x.get("every"), x.get("to") and n(x["to"]), x.get("until"))
        return ks, sets

    @staticmethod
    def _name(sets, account):
        return (lambda p: f"{account}|{p}") if account in sets else (lambda p: p)

    def at(s, account, day=None):
        """The clock this company is on, how it names this company's plans, and the companies counted together (this one alone: just it)."""
        ks, sets = s._clocks(account)
        k = ks.get(account) or s._new(account)
        if day:
            k.run(day)
        return k, s._name(sets, account), sorted(sets.get(account, {account}))

    def clock(s, account, day=None):
        """Prices are the ones of the day the first plan was bought until a new price list is announced; they travel in the log."""
        return s.at(account, day)[0]

    @staticmethod
    def _do(k, day, act, plan, tier=None, every="month", to=None, until=None):
        """One act on the clock. swap: `to` is the plan it becomes; pause: `until` is the day it comes back (None: when the owner wakes it)."""
        more = {"buy": (tier, every), "change": (tier,), "swap": (to, tier), "pause": (date.fromisoformat(until) if until else None,)}.get(act, ())
        return getattr(k, act)(day, plan, *more)

    def _sector(s, account):
        """30% off LynkCCTV and LynkGate for a proven school, hospital, charity or rescue service."""
        proven = any(e["payload"].get("proven") for e in s.c.store.of(account, "plan.sector"))
        return {f: B.SECURITY_DISCOUNTS_BPS["sector"] for f in B.SECTOR_FAMILIES} if proven else {}

    # ---- who may do what
    def name_manager(s, account, owner, person, on=True):
        if s.role(account, owner) != "owner":
            raise PermissionError("only the owner names a billing manager")
        s.c.store.append(account, "server", "plan.manager", {"person": person, "on": bool(on), "by": owner})

    def may(s, account, person):
        on = {}
        for e in s.c.store.of(account, "plan.manager"):
            on[e["payload"]["person"]] = e["payload"]["on"]
        return s.role(account, person) == "owner" or on.get(person, False)

    def set_second_over(s, account, owner, amount):
        """Two yeses: above this amount (None: never) a change needs a second person. Only the owner sets it."""
        if s.role(account, owner) != "owner":
            raise PermissionError("only the owner sets this")
        if amount is not None and (not isinstance(amount, int) or amount < 0):
            raise ValueError("an amount is whole minor units")
        s.c.store.append(account, "server", "plan.second_over", {"over_minor": amount, "by": owner})

    def second_over(s, account):
        return next((e["payload"]["over_minor"] for e in reversed(s.c.store.of(account, "plan.second_over"))), None)

    def _owner(s, account, person):
        if s.role(account, person) != "owner":
            raise PermissionError("only the owner joins or parts companies")

    def _check(s, account, person):
        if not s.may(account, person):
            raise PermissionError("the owner or the billing manager decides about plans")

    # ---- a change: the price, the yes, the payment
    def quote(s, account, act, plan, tier=None, every="month", day=None, to=None, until=None):
        """What a change costs now, with tax, and the new month's price of the whole set. Nothing changes."""
        if act not in ACTS:
            raise ValueError("no such change")
        k, n, _ = s.at(account, day)
        before = k.look(day)
        until = until.isoformat() if isinstance(until, date) else until
        r = s._do(k, day, act, n(plan), tier, every, to and n(to), until)
        r = r if isinstance(r, dict) else {"amount": 0, "from": r}
        after = k.look(day)
        s.n += 1
        q = {"id": f"q{s.n}", "account": account, "act": act, "plan": plan, "tier": tier, "every": every, "to": to, "until": until, "day": day, "from": r.get("from"),
             "now": s._taxed(account, r["amount"]) if r["amount"] >= 0 else {"net": r["amount"], "tax": -s._taxed(account, -r["amount"])["tax"], "total": -s._taxed(account, -r["amount"])["total"]},
             "month_before": before["price"], "month_after": after["price"], "month_more": after["price"] - before["price"],
             "saved": after["saved"], "percent": after["percent"], "count": after["count"], "currency": s.billing.bill_currency(account)}
        s.quotes[q["id"]] = q
        return q

    def accept(s, account, person, quote_id):
        """The yes. A change that costs money now waits for the payment partner; any other is done at once."""
        s._check(account, person)
        q = s.quotes.get(quote_id)
        if q is None or q["account"] != account:
            raise ValueError("no such price")
        over = s.second_over(account)
        if over is not None and max(q["now"]["total"], q["month_more"]) > over and q.get("first") in (None, person):
            q["first"] = person                                               # above the business's own limit a second person says yes too
            return {"state": "second_yes", "over": over, "currency": q["currency"]}
        if q["act"] in PAID and q["now"]["total"] > 0:
            q["by"] = person
            return {"state": "sent", "pay": q["now"]["total"], "currency": q["currency"]}
        return s._write(q, person, q["now"]["total"])

    def provider_answer(s, account, quote_id, paid, day):
        """Written by the cloud alone, from the payment partner's own answer. A repeated answer changes nothing."""
        q = s.quotes.pop(quote_id, None)
        if q is None or "by" not in q:
            return {"state": "nothing_waiting"}
        if not paid:
            return {"state": "failed"}
        now = s.quote(account, q["act"], q["plan"], q["tier"], q["every"], day, q["to"], q["until"])
        s.quotes.pop(now["id"])
        take = min(now["now"]["total"], q["now"]["total"])
        return s._write({**q, "day": day}, q["by"], take, moved=now["now"]["total"] != q["now"]["total"])

    def _write(s, q, person, charged, moved=False):
        account, first = q["account"], not s.c.store.of(q["account"], "plan.changed")
        x = {"act": q["act"], "plan": q["plan"], "tier": q["tier"], "every": q["every"], **{k: q[k] for k in ("to", "until") if q.get(k)}, "day": q["day"].isoformat(), "by": person, "charged_minor": charged, "currency": q["currency"]}
        if first:
            x.update(prices=s.prices(account), deals=s._sector(account))
        s.c.store.append(account, "server", "plan.changed", x)
        s._follow(account, q["day"])
        if moved:
            s.c.store.append(account, "server", "plan.price_moved", {"plan": q["plan"], "shown_minor": q["now"]["total"], "taken_minor": charged})
        return {"state": "confirmed", "charged": charged, "moved": moved}

    # ---- a change planned for a day (SAVER 7b, 39): the yes is given today for up to the price shown; until that day it can be taken back
    def plan_for(s, account, person, on, today, act, plan, tier=None, every="month", to=None, until=None):
        s._check(account, person)
        if act not in ACTS or on <= today:
            raise ValueError("choose a day after today")
        k, n, _ = s.at(account, today)
        for x in s.planned(account):                                          # the changes already planned before that day come first
            if date.fromisoformat(x["on"]) <= on:
                s._do(k, date.fromisoformat(x["on"]), x["act"], n(x["plan"]), x["tier"], x["every"], x["to"] and n(x["to"]), x["until"])
        r = s._do(k, on, act, n(plan), tier, every, to and n(to), until.isoformat() if isinstance(until, date) else until)
        amount = max(0, r["amount"]) if isinstance(r, dict) else 0
        s.n += 1
        x = {"id": f"p{len(s.c.store.of(account, 'plan.planned')) + 1}", "on": on.isoformat(), "act": act, "plan": plan, "tier": tier, "every": every, "to": to,
             "until": until.isoformat() if isinstance(until, date) else until, "most_minor": s._taxed(account, amount)["total"], "by": person, "state": "waiting"}
        s.c.store.append(account, "server", "plan.planned", x)
        return x

    def planned(s, account):
        last = {}
        for e in s.c.store.of(account, "plan.planned"):
            last[e["payload"]["id"]] = {**last.get(e["payload"]["id"], {}), **e["payload"]}
        return sorted((x for x in last.values() if x["state"] == "waiting"), key=lambda x: (x["on"], int(x["id"][1:])))

    def want(s, account, person, plan, tier):
        """Somebody of the team asks the owner for a plan. Nothing is bought; one open question for each plan."""
        if not s.role(account, person):
            raise PermissionError("only people of this business ask")
        if not s.prices(account).get(plan, {}).get(tier):
            raise ValueError("no such plan")
        if not any(x["plan"] == plan for x in s.wants(account)):
            s.c.store.append(account, "server", "plan.wanted", {"plan": plan, "tier": tier, "by": person, "open": True})

    def wants(s, account):
        last = {}
        for e in s.c.store.of(account, "plan.wanted"):
            last[e["payload"]["plan"]] = {**last.get(e["payload"]["plan"], {}), **e["payload"]}
        return [x for x in last.values() if x["open"]]

    def want_done(s, account, person, plan):
        """The owner answered, by buying the plan or with Not now."""
        s._check(account, person)
        if any(x["plan"] == plan for x in s.wants(account)):
            s.c.store.append(account, "server", "plan.wanted", {"plan": plan, "open": False})

    def unplan(s, account, person, id_):
        s._check(account, person)
        if not any(x["id"] == id_ for x in s.planned(account)):
            return False
        s.c.store.append(account, "server", "plan.planned", {"id": id_, "state": "taken_back", "by": person})
        return True

    def planned_day(s, account, day):
        """The planned changes of the day. One that costs no more than was agreed goes to the payment partner; one that would cost more, or no
        longer fits, waits for a new yes. A change without a payment is done at once."""
        out = []
        for x in s.planned(account):
            if date.fromisoformat(x["on"]) > day:
                break
            try:
                q = s.quote(account, x["act"], x["plan"], x["tier"], x["every"], day, x["to"], x["until"])
            except ValueError:
                q = None
            ok = q is not None and q["now"]["total"] <= x["most_minor"] and s.may(account, x["by"])
            s.c.store.append(account, "server", "plan.planned", {"id": x["id"], "state": "started" if ok else "ask_again"})
            out.append({"id": x["id"], "quote": q["id"] if q else None, **(s.accept(account, x["by"], q["id"]) if ok else {"state": "ask_again"})})
        return out

    # ---- every day, by the cloud
    def run(s, account, day, fails=()):
        """Renewals of the day. `fails`: plans whose payment the partner refused. Only a day on which something happens is written.
        Companies counted together renew in one go, whichever is asked first; each payment is its own company's."""
        k, n, us = s.at(account)
        fails = [p if "|" in p else n(p) for p in fails]
        before = len(k.bills)
        out = k.run(day, fails=tuple(fails))
        if out or len(k.bills) != before:
            s.c.store.append(account, "server", "plan.run", {"act": "run", "day": day.isoformat(), "fails": sorted(fails)})
        for a in us:
            s._follow(a, day)
        own = lambda x: (x["plan"].split("|") if "|" in x["plan"] else (account, x["plan"]))
        return [{**x, "plan": own(x)[1], **({"company": own(x)[0]} if len(us) > 1 else {}), **s._taxed(own(x)[0], max(0, x["amount"]))} for x in out]

    def paid_late(s, account, plan, day):
        k, n, _ = s.at(account, day)
        bill = {**k.pay_late(day, n(plan)), "plan": plan}
        s.c.store.append(account, "server", "plan.run", {"act": "pay_late", "plan": plan, "day": day.isoformat()})
        s._follow(account, day)
        return {**bill, **s._taxed(account, bill["amount"])}

    def _follow(s, account, day):
        """The services open at the tiers held today, and close when a plan ends."""
        k, n, _ = s.at(account, day)
        held = {p.split("|")[-1]: t for p, (t, _) in k.days.get(day, {}).items() if n(p.split("|")[-1]) == p}
        now, front = s.billing._held(account), s.billing.storefront_tier(account)
        for p in set(x for e in s.c.store.of(account, "plan.changed") for x in (e["payload"]["plan"], e["payload"].get("to")) if x):
            tier = held.get(p, "free")
            if p == "storefront":
                if front != tier:
                    s.billing.set_storefront_plan(account, tier)
            elif p in B.FAMILIES and now.get(p, "free") != tier:
                s.billing.set_plan(account, p, tier)

    # ---- companies of one proven owner (SAVER 7, 13; 10.10)
    def owner_answer(s, account, check, owner):
        """Written by the cloud alone, from LynkCheck's own answer about who owns the company. Only a one-way code of the owner is kept. A company
        that turns out to have another owner stops counting with the others the same day."""
        code = lookup_digest(f"owner:{owner}") if owner else None
        s.c.store.append(account, "server", "plan.owner", {"check": check, "owner": code})

    def owner_of(s, account):
        return next((e["payload"]["owner"] for e in reversed(s.c.store.of(account, "plan.owner"))), None)

    def _can_join(s, account, other):
        one = s.owner_of(account)
        if account == other or other in s.at(account)[2]:
            return "already_together"
        if one is None or s.owner_of(other) is None:
            return "owner_not_proven"
        if one != s.owner_of(other):
            return "other_owner"
        if s.billing.bill_currency(account) != s.billing.bill_currency(other):
            return "other_currency"                                           # never converted by a guess: each keeps its own discount
        return None

    def see_join(s, account, person, other, day):
        """What counting together would give, before the yes: each side alone now, and all of them together."""
        s._owner(account, person)
        s._owner(other, person)
        no = s._can_join(account, other)
        if no:
            return {"state": "no", "why": no}
        (a, na, ua), (b, nb, ub) = s.at(account, day), s.at(other, day)
        now = a.look(day)["price"] + b.look(day)["price"]
        a = a if len(ua) > 1 else a.named(account)
        b = b if len(ub) > 1 else b.named(other)
        back = [{"company": x["plan"].split("|")[0], **s._taxed(x["plan"].split("|")[0], -x["amount"])} for x in a.join(day, b)]
        after = a.look(day)
        return {"state": "seen", "companies": sorted(ua + ub), "month_now": now, "month_after": after["price"], "month_less": now - after["price"], "saved": after["saved"],
                "percent": after["percent"], "count": after["count"], "back_now": back, "currency": s.billing.bill_currency(account)}

    def join(s, account, person, other, day):
        """The yes. Nothing is charged today; for days both sides already paid the difference comes back, and each next payment is worked out for
        all of them together."""
        seen = s.see_join(account, person, other, day)
        if seen["state"] == "no":
            return seen
        for a, b in ((account, other), (other, account)):                     # a company with no plan yet still needs its own first line
            if not s.c.store.of(a, "plan.changed", "plan.group"):
                s.c.store.append(a, "server", "plan.run", {"act": "run", "day": day.isoformat(), "fails": [], "prices": s.prices(a), "deals": s._sector(a)})
        us = s.at(account)[2], s.at(other)[2]
        s.c.store.append(account, "server", "plan.group", {"act": "join", "with": other, "others": sorted({*us[0], *us[1]} - {account, other}), "day": day.isoformat(), "by": person})
        s._tell(account, [other], day)
        return {**seen, "state": "together"}

    def _tell(s, account, others, day):
        for a in others:
            s.c.store.append(a, "server", "plan.group", {"act": "told", "with": account, "day": day.isoformat()})

    def see_leave(s, account, person, day):
        """What each side would pay a month once this company counts by itself: shown before a yes, a sale or a transfer."""
        s._owner(account, person)
        k, _, us = s.at(account, day)
        if len(us) < 2:
            return {"state": "no", "why": "not_together"}
        now, out = k.look(day)["price"], None
        out = k.leave(day, account)
        mine, rest = out.look(day), k.look(day)
        return {"state": "seen", "month_now": now, "company": mine["price"], "others": rest["price"], "month_more": mine["price"] + rest["price"] - now,
                "company_count": mine["count"], "others_count": rest["count"], "currency": s.billing.bill_currency(account)}

    def leave(s, account, person, day):
        seen = s.see_leave(account, person, day)
        if seen["state"] == "no":
            return seen
        return {**seen, **s._part(account, day, person)}

    def _part(s, account, day, by):
        us = s.at(account, day)[2]
        rest = [a for a in us if a != account]
        s.c.store.append(account, "server", "plan.group", {"act": "leave", "with": rest[0], "others": rest[1:], "day": day.isoformat(), "by": by})
        s._tell(account, rest, day)
        return {"state": "apart", "others": rest}

    def owners_day(s, account, day):
        """Every day, by the cloud: a company sold to another owner, or no longer proven, counts by itself from today."""
        us, one = s.at(account)[2], s.owner_of(account)
        if len(us) < 2:
            return None
        same = [a for a in us if a != account and s.owner_of(a) == one]
        return s._part(account, day, "server") if one is None or len(same) * 2 < len(us) - 1 or not same else None

    # ---- what people see
    def look(s, account, person, day):
        s._check(account, person)
        return {**s.clock(account, day).look(day), "currency": s.billing.bill_currency(account)}

    def why(s, account, person, day):
        """"Why this price?": every plan with its own price, its part of the saving, and the whole sum, one step after the other."""
        if s.role(account, person) != "accountant":                           # an accountant reads bills and savings, and changes nothing
            s._check(account, person)
        return s._why(account, day)

    def _why(s, account, day):
        k = s.clock(account, day)
        held = dict(sorted(k.days.get(day, {}).items()))
        r = k.price(held, 12)
        name = lambda p: {"company": p.split("|")[0], "plan": p.split("|")[1]} if "|" in p else {"plan": p}
        lines = [{**name(p), "tier": t, "every": e, "normal": (n + 6) // 12, "pay": a // 12} for (p, (t, e)), n, a in zip(held.items(), r["prices"], r["lines"])]
        tax = s._taxed(account, r["pay"] // 12)
        return {"count": r["count"], "step_bps": saver.step_of(k.steps, r["count"]), "least_bps": k.least, "lines": lines, "normal": (r["normal"] + 6) // 12, "pay": r["pay"] // 12, "tax": tax["tax"], "total": tax["total"]}

    def branches(s, account, person, day, shares):
        """The month's bill split by branch, department or project, the saving and the tax included; every plan's parts and the whole add up to
        the cent. shares: {plan: {branch: whole share}}; "*" is for plans not named. LynkAcc takes the lines as they are."""
        if s.role(account, person) != "accountant":
            s._check(account, person)
        bill = s._why(account, day)
        lines = [x for x in bill["lines"] if x.get("company", account) == account]
        out, net = {}, sum(x["pay"] for x in lines)
        rest = bill["pay"] - sum(x["pay"] for x in bill["lines"]) if len(lines) == len(bill["lines"]) else 0
        for i, x in enumerate(lines):
            w = shares.get(x["plan"], shares.get("*"))
            if not w:
                raise ValueError(f"no branch for {x['plan']}")
            names = sorted(w)
            for part, amount in (("normal", x["normal"]), ("pay", x["pay"] + (rest if i == 0 else 0))):
                for b, v in zip(names, saver.split(amount, [w[b] for b in names])):
                    out.setdefault(b, {"normal": 0, "pay": 0})[part] += v
        net += rest
        tax, names = s._taxed(account, net)["tax"], sorted(out)
        taxes = saver.split(tax, [out[b]["pay"] for b in names]) if net else [0] * len(names)
        return {"lines": [{"branch": b, **out[b], "saved": out[b]["normal"] - out[b]["pay"], "tax": t, "total": out[b]["pay"] + t} for b, t in zip(names, taxes)],
                "pay": net, "tax": tax, "total": net + tax, "currency": s.billing.bill_currency(account)}

    # ---- check my bill (SAVER 7b, 47) and the accountant's clients (51)
    def check_code(s, account, person, day, days=30):
        """A code with which an accountant works this bill out again without signing in to the business. It opens the sum and nothing else, and
        ends by itself; only a one-way code of it is kept."""
        from datetime import timedelta
        s._check(account, person)
        code = secrets.token_urlsafe(18)
        s.c.store.append(account, "server", "plan.check_code", {"code": lookup_digest(code), "day": day.isoformat(), "until": (day + timedelta(days=min(days, 90))).isoformat(), "by": person})
        return code

    def bill_check(s, code, day):
        """The bill worked out again from the log, with every step, for whoever holds the code."""
        want = lookup_digest(code or "")
        for e in s.c.store.all_of("plan.check_code"):
            x = e["payload"]
            if secrets.compare_digest(x["code"], want) and day.isoformat() <= x["until"]:
                s.c.store.append(e["merchant"], "server", "plan.checked", {"day": day.isoformat()})
                return {"state": "ok", "day": x["day"], **s._why(e["merchant"], date.fromisoformat(x["day"])), "currency": s.billing.bill_currency(e["merchant"])}
        return {"state": "no"}

    def clients(s, person, accounts, day):
        """An accountant's own clients on one screen: each client's set, price and next date. Each client counts alone, never with another."""
        out = []
        for a in accounts:
            if s.role(a, person) != "accountant":
                continue
            k, n, us = s.at(a, day)
            look = k.look(day)
            ends = sorted(p["end"] for f, p in k.plans.items() if n(f.split("|")[-1]) == f)
            out.append({"client": a, "count": look["count"], "price": look["price"], "saved": look["saved"], "percent": look["percent"], "state": look["state"], "next_day": ends[0] if ends else None,
                        "together": len(us) > 1, "currency": s.billing.bill_currency(a)})
        return sorted(out, key=lambda x: (x["next_day"] is None, x["next_day"] or day, x["client"]))

    def of_steps(s, day, least=5):
        """For LynkOmni staff: how many customers are on each number of plans, what they pay a month and what the step gives away, in US cents.
        Companies counted together are one customer; a step with fewer than five customers shows no figures, and an amount whose dollar rate is
        not known is told apart, never guessed."""
        done, rows = set(), {}
        for a in dict.fromkeys(e["merchant"] for e in s.c.store.all_of("plan.changed")):
            if a in done:
                continue
            k, _, us = s.at(a, day)
            done.update(us)
            look = k.look(day)
            if not look["count"]:
                continue
            x = rows.setdefault(min(look["count"], k.steps[-1][0]), {"customers": 0, "pay": 0, "saved": 0, "apart": 0})
            x["customers"] += 1
            cur = s.billing.bill_currency(a)
            usd = [s.c.fx.try_convert(look[w], cur, B.PRICE_CURRENCY) for w in ("price", "saved")]
            if None in usd:
                x["apart"] += 1
            else:
                x["pay"] += usd[0]
                x["saved"] += usd[1]
        return [{"plans": n, **(x if x["customers"] >= least else {"customers": None, "pay": None, "saved": None, "apart": None})} for n, x in sorted(rows.items())]

    def short(s, account, person, day):
        """The basic phone's one page (SAVER 10.6): the number, the real saving and the next payment. Figures only; the page has the words."""
        import copy
        from datetime import timedelta
        s._check(account, person)
        k = copy.deepcopy(s.clock(account, day))
        look, n = k.look(day), len(k.bills)
        ends = [p["end"] for p in k.plans.values() if p["on"]]
        bills = k.run(min(ends)) if ends else []
        bills = [b for b in k.bills[n:] if b["amount"]] or bills
        first = bills[0]["day"] if bills else None
        amount = sum(b["amount"] for b in bills if b["day"] == first)
        return {"count": look["count"], "saved": look["saved"], "percent": look["percent"], "next_day": first,
                "next_amount": s._taxed(account, amount)["total"] if bills else 0, "currency": s.billing.bill_currency(account)}
