"""Pay a provider in the cloud (PAY A PROVIDER UPDATE, blueprint 85; build table 85.6; LynkEssential, section 9), on the rules of
core/essential.py and the providers behind services/essential_partners.py.

- A price is the cloud's own quote, kept here under its number: the device only says which quote it agrees to. When the provider's offer
  changed since, the person is asked again.
- A purchase is paid only on the payment partner's answer (`payment_answer`, the cloud's alone) and delivered only on the provider's. A
  repeated answer changes nothing.
- A provider is asked to deliver once. When its answer is not clear it is asked what happened; after a day a person at LynkOmni looks.
- Paid and not delivered is owed back in full by itself, and returned only on the payment partner's answer.
- A number, meter or account is kept only for the person who saved it; events, histories shown to others and logs carry its digest.
- LynkOmni never holds the money, sets a price or makes up a fee: the commission is the provider's, paid by its partner."""
import hashlib
import time

from contract.tools.validate_contract import uuid7
from core import checks as CK, essential as E, regions

ENDED = ("delivered", "payment_failed", "refunded", "stopped")


def _now(n): return time.time() if n is None else n
def _digest(service, detail): return hashlib.sha256(f"lynkessential|{service}|{detail}".encode()).hexdigest()[:32] if detail else ""


NAMELESS = ("none", "device", "passengers", "plate", "phone")          # details for which a provider never holds a name


class Essential:
    def __init__(s, platform, ready=None):
        s.p = platform; s.ready = ready or s._signed
        s.providers, s.said, s.answers = {}, {}, {}          # provider id -> {name, services, countries, adapter, currency}; id -> "down"; id -> its last answers
        s.quotes = {}                                         # quote id -> what the person was shown, kept until it ends
        s.of, s.pruned = {}, 0                               # person -> their purchase ids, so a busy day never reads everybody's
        s.buys, s.keys, s.pays = {}, {}, {}                  # purchase id -> purchase; (person, key) -> id; payment id -> {purchase, kind, state}
        s.saved, s.regular, s.homes, s.bulks, s.reports = {}, {}, {}, {}, {}
        s.watches, s.shares = {}, {}                          # watch id -> balance to look at and its instruction; purchase -> each person's share
        from services.essential_links import EssentialLinks
        s.links = EssentialLinks(s)                           # links to somebody else: a request to pay, a voucher as a present
        from services.essential_keep import EssentialKeep
        s.keep = EssentialKeep(s)                             # looking back, reminders, bills together
        s.staff = []                                          # purchases a person at LynkOmni looks at

    @staticmethod
    def _signed(slot, country):
        import providers
        return any(providers.item_status(i, country) in providers.OK_STATUS for i in providers.items() if i["id"] == slot)

    # ---- country, provider, offers
    def add(s, pid, name, services, countries, adapter, currency):
        """A provider joined through the Partner Hub. Its name is its own and never translated."""
        s.providers[pid] = {"id": pid, "name": name, "services": tuple(services), "countries": tuple(countries), "adapter": adapter, "currency": currency}

    def services(s, country):
        """Every service, in the register's order, and whether it is open in this country yet."""
        return [{"id": x["id"], "group": x["group"], "open": bool(s.find(x["id"], country))} for x in E.RULES["services"]]

    def find(s, service, country, now=None):
        """The signed providers of a service in a country, by name, with how each is doing now."""
        if not s.ready(E.SERVICES[service]["slot"], country): return []
        return sorted(({"id": p["id"], "name": p["name"], "health": s.health(p["id"], now)} for p in s.providers.values() if service in p["services"] and country in p["countries"]), key=lambda p: (p["name"].casefold(), p["id"]))

    def health(s, pid, now=None):
        """From its last answers, and only fresh ones: a provider that failed an hour ago is asked again."""
        t = _now(now); return E.health([a for at, a in s.answers.get(pid, []) if t - at < E.RULES["health"]["fresh_s"]], s.said.get(pid))
    def offers(s, pid, service, country): return s.providers[pid]["adapter"].offers(service, country)

    def compare(s, service, country, size=None, days=None, now=None):
        """The best value across every provider of the country: the same order whoever pays LynkOmni a commission, because it is not looked at."""
        rows = [{**o, "provider": p["id"], "id": f'{p["id"]}/{o["id"]}'} for p in s.find(service, country, now) if p["health"] != "down" for o in s.offers(p["id"], service, country)]
        return E.best_value(rows, size, days)

    # ---- the details and the price
    def check(s, pid, service, detail):
        """The provider's own answer about a number, a meter or an account. Asked before anything is paid. "check" is what LynkCheck's engine says of it."""
        p = s.providers[pid]; kind = E.SERVICES[service]["detail"]; why = E.detail_problem(kind, detail, p["adapter"].rule(service))
        c = {"ok": False, "why": why} if why else p["adapter"].check(service, detail) if kind != "none" else {"ok": True, "holder": None}
        native = "badly_written" if why else "not_known" if not c["ok"] else "name_known" if c.get("holder") else "known" if kind in NAMELESS else "no_name"
        return {**c, "check": CK.result("provider.detail", native)}

    def quote(s, person, pid, service, country, detail="", offer=None, amount=None, mine=None, now=None):
        """Everything the person sees before paying: the price, the holder's name, what to look at twice."""
        t = _now(now); p = s.providers[pid]; kind = E.SERVICES[service]["amount"] if not E.SERVICES[service].get("partner_decides") else "partner"
        if kind == "partner": return {"refused": "partner_decides"}
        if not any(x["id"] == pid for x in s.find(service, country)): return {"refused": "coming_soon"}
        if s.health(pid, t) == "down": return {"refused": "provider_down"}
        c = s.check(pid, service, detail)
        if not c["ok"]: return {"refused": c.get("why", "not_known")}
        o = next((x for x in s.offers(pid, service, country) if x["id"] == offer), None)
        if offer is not None and o is None: return {"refused": "offer_gone"}
        if o: amount = o["amount"]
        elif kind == "due": amount = c.get("due")
        elif kind == "offer": return {"refused": "offer"}
        if amount is None and "due" in c: amount = c["due"]
        r = p["adapter"].rule(service)
        if not E.whole(amount) or amount <= 0 or (r.get("least") and amount < r["least"]) or (r.get("most") and amount > r["most"]): return {"refused": "amount"}
        cur = p["currency"]; pr = E.price(amount, cur, mine or cur, s._rate(cur, mine or cur, t), r.get("fee", 0), int(t))
        past = [{"service": b["service"], "detail": b["digest"], "total": b["total"], "currency": b["currency"], "at": b["at"], "state": b["state"]} for b in s._own(person)]
        found = E.signs({"service": service, "detail": _digest(service, detail), "total": pr["total"], "currency": pr["currency"], "name_known": None if E.SERVICES[service]["detail"] in NAMELESS else bool(c.get("holder")), "moved": c.get("moved", False)}, past, int(t))
        i = uuid7()
        if t - s.pruned >= 60 or t < s.pruned: s.pruned = t; s.quotes = {k: v for k, v in s.quotes.items() if t - v["made"] < E.RULES["quote_keep_s"]}
        s.quotes[i] = {"id": i, "person": person, "made": int(t), "detail": detail, "mine": mine, "provider": pid, "service": service, "country": country, "offer": offer, "days": (o or {}).get("days"), "amount": amount, "amount_currency": cur, **pr, "holder": c.get("holder"), "signs": found, "must_confirm": E.must_confirm(found), "step_up": bool(E.SERVICES[service].get("step_up"))}
        return dict(s.quotes[i])

    def _rate(s, a, b, t):
        """A live rate from the licensed exchange partner, as a fraction with its source; None where there is none."""
        f = getattr(s, "rate", None); return f(a, b, int(t)) if f and a != b else None

    # ---- buying
    def buy(s, person, quote_id, key, confirmed=(), taken_by=None, stepped_up=False, for_whom=None, merchant=None, lang="en", now=None):
        """The person said yes to a quote. The same key is the same purchase. `taken_by`: (business, staff member) who took cash in person.
        Returns {"purchase", "payment"} or {"refused" | "changed"}."""
        t = _now(now)
        if (person, key) in s.keys: b = s.buys[s.keys[(person, key)]]; return {"purchase": b["id"], "payment": b["payment"]}
        q = s.quotes.get(quote_id)
        if not q or q["person"] != person or t - q["made"] >= E.RULES["quote_keep_s"]: return {"refused": "ask_again"}
        detail = q["detail"]
        if not E.held({"until": q["until"]}, t): return {"refused": "rate_ended"}
        new = s.quote(person, q["provider"], q["service"], q["country"], detail, q["offer"], q["amount"], q["mine"], t)
        if "refused" in new: return new
        if q["until"] is None and (new["total"], new["currency"]) != (q["total"], q["currency"]): return {"changed": new}
        if new["amount"] != q["amount"]: return {"changed": new}
        miss = [x for x in new["must_confirm"] if x not in confirmed]
        if miss: return {"refused": "confirm", "signs": miss}
        if new["step_up"] and not stepped_up: return {"refused": "step_up"}
        home = s.homes.get(s._home_of(person)); ask = None
        if home and person != home["payer"]:
            left = E.budget(s._month(home, person, t), home["members"][person], q["total"])
            if left["over"]: ask = home["payer"]
        i = uuid7(); s.keys[(person, key)] = i; s.of.setdefault(person, []).append(i)
        s.buys[i] = {"id": i, "person": person, "merchant": merchant, "service": q["service"], "provider": q["provider"], "country": q["country"], "offer": q["offer"], "days": q.get("days"), "detail": detail, "digest": _digest(q["service"], detail), "for": for_whom,
                     "amount": q["amount"], "amount_currency": q["amount_currency"], "pay": q["pay"], "fee": q["fee"], "total": q["total"], "currency": q["currency"], "cash": bool(taken_by), "taken_by": taken_by, "at": int(t), "paid_at": None, "delivered_at": None, "asked": 0,
                     "state": "approval" if ask else "waiting_payment", "result": None, "commission": 0, "payment": None, "lang": lang, "asks": ask, "why": None}
        if not ask: s._ask_payment(i, t)
        s._tell(i, t); return {"purchase": i, "payment": s.buys[i]["payment"], **({"asks": ask} if ask else {})}

    def _ask_payment(s, i, t):
        b = s.buys[i]; pid = uuid7(); s.pays[pid] = {"purchase": i, "kind": "pay", "state": "asked"}; b["payment"] = pid
        if b["cash"]: s.payment_answer(pid, True, now=t)      # taken in person at an agent point or a shop, by the one who serves; it is owed to the partner

    def _to(s, i, state, t):
        b = s.buys[i]
        if not E.may_move(b["state"], state): raise ValueError(f'{b["state"]} to {state}')
        b["state"] = state; s._tell(i, t)

    def _tell(s, i, t):
        """What was delivered stays delivered: money given back later is its own news, never a second ending."""
        b = s.buys[i]; back = b["delivered_at"] and b["state"] != "delivered"; body = {"state": "given_back" if back else b["state"], "purchase_id": i, "service": b["service"]}
        s.p.cloud.signal(b["merchant"], "ProviderPurchaseMoved", body, now=t) if b["merchant"] else s.p.account.emit(b["person"], "ProviderPurchaseMoved", body, now=t)

    def payment_answer(s, payment_id, confirmed, now=None):
        """The payment partner answered a payment or a refund. A repeated answer changes nothing."""
        p = s.pays.get(payment_id)
        if p is None: raise ValueError("unknown payment")
        if p["state"] != "asked": return p["state"]
        t = _now(now); p["state"] = "confirmed" if confirmed else "failed"; i = p["purchase"]; b = s.buys[i]
        if p["kind"] == "refund":
            s._to(i, "refunded" if confirmed else "refund_due", t)
            if confirmed and b["delivered_at"]: s._books(b, back=True)
            b["back_again"] = int(t) + E.RULES["asking"]["refund_again_s"]; return p["state"]
        if not confirmed: s._to(i, "payment_failed", t); return p["state"]
        if b["state"] == "stopped": b["state"] = "paid"; s._owe(i, "stopped", t); return p["state"]      # it was stopped while the money was on its way: all of it goes back
        b["paid_at"] = int(t); s._to(i, "paid", t)
        a = s.providers[b["provider"]]["adapter"]; o = b["offer"]
        s._answer(i, a.buy(i, b["service"], o, b["detail"], b["amount"], b["amount_currency"]), t); return p["state"]

    def _answer(s, i, a, t):
        b = s.buys[i]
        if b["state"] not in ("paid", "asking"): return
        if a["state"] == "unknown":
            if b["state"] == "paid": s._to(i, "asking", t)
            return
        s.answers.setdefault(b["provider"], []).append((t, a["state"])); del s.answers[b["provider"]][:-E.RULES["health"]["last"]]
        if a["state"] == "delivered":
            b["result"], b["commission"], b["delivered_at"] = a.get("result"), a.get("commission", 0), int(t); s._to(i, "delivered", t); s._books(b); s._receipt(b, t)
        else: s._owe(i, a.get("why", "provider"), t)

    def _receipt(s, b, t):
        """A business's purchase files its receipt in LynkFiles by itself, once; the code is never in it, only on the purchase. A shop that
        took the cash gives its member points on what the shop earned, never on the customer's bill."""
        if b["merchant"]:
            s.p.files.store(b["merchant"], b["person"], "other", b["id"], "receipt", ("\n".join([s.providers[b["provider"]]["name"], b["service"], f"{b['total']} {b['currency']} (whole minor units; fee {b['fee']})", time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime(t)), b["id"]]) + "\n").encode())
        if b["taken_by"] and b["commission"]:
            try: s.p.rewards.sale(b["taken_by"][0], b["id"], b["person"], b["commission"], served_by=b["taken_by"][1], now=t)
            except KeyError: pass                                                                      # no programme here, or not a member

    def habits(s, person, now=None):
        """What LynkAssist may suggest buying regularly (essential_regular_suggest); the person sets it up themselves, with their own limit."""
        own = [b for b in s._own(person) if b["state"] == "delivered"]; last = {(b["service"], b["digest"]): b for b in own}
        found = E.habit([{"service": b["service"], "detail": b["digest"], "day": int(b["delivered_at"] // E.DAY)} for b in own], [(r["q"]["service"], _digest(r["q"]["service"], r["detail"])) for r in s.regular.values() if r["person"] == person and r["on"]])
        return [{"purchase": last[(x["service"], x["detail"])]["id"], "service": x["service"], "every": x["every"], "label": "suggestion"} for x in found]

    def _owe(s, i, why, t):
        """Owed back in full, and asked for by itself."""
        b = s.buys[i]; b["why"] = why; s._to(i, "refund_due", t); s._ask_back(i, t)

    def _ask_back(s, i, t):
        b = s.buys[i]; pid = uuid7(); s.pays[pid] = {"purchase": i, "kind": "refund", "state": "asked"}; b["payment"] = pid; s._to(i, "refund_asked", t)

    def _books(s, b, back=False):
        """A business's own purchase goes to its books once: what it cost, the partner's fee, and the money on its way. Cash taken for a
        customer's purchase is in the till and owed to the partner, never the shop's own income. What is given back is taken out again."""
        post = lambda m, lines: s.p.books._post_journal(m, "essential", [(a, c, d) if back else (a, d, c) for a, c, d in lines], "lynkessential")
        if b["taken_by"]:
            m = b["taken_by"][0]
            if b["currency"] == s.p.c.profile(m)["currency"]: post(m, [("1000", 0, b["total"]), ("2000", b["total"], 0)])
            return
        if b["merchant"] and b["currency"] == s.p.c.profile(b["merchant"])["currency"]:
            post(b["merchant"], [("6000", 0, b["pay"]), *([("6100", 0, b["fee"])] if b["fee"] else []), ("1010", b["total"], 0)])

    def stop(s, person, i, now=None):
        """Before it is paid the person may stop it. Once paid, only the provider's answer ends it."""
        b = s._mine(person, i)
        if b["state"] not in ("approval", "waiting_payment"): raise ValueError("too_late")
        s._to(i, "stopped", _now(now))

    def tick(s, now=None):
        """Every minute: what the provider did not answer is asked again, and after a day a person at LynkOmni looks."""
        t = _now(now)
        for i, b in list(s.buys.items()):
            if b["state"] == "refund_due" and t >= b["back_again"]: s._ask_back(i, t)      # the money has not gone back yet: asked for again until it has
            if b["state"] != "asking": continue
            at = E.ask_again_at(b["paid_at"], b["asked"])
            if at is not None and t >= at: b["asked"] += 1; s._answer(i, s.providers[b["provider"]]["adapter"].happened(i), t)
            if b["state"] == "asking" and t >= b["paid_at"] + E.RULES["asking"]["person_after_s"] and i not in s.staff: s.staff.append(i)

    def staff_settle(s, i, delivered, by, note, now=None):
        """A person at LynkOmni heard from the provider. They say what happened and how they know; never without a note."""
        if i not in s.staff: raise ValueError("not_waiting")
        if not str(note).strip(): raise ValueError("note")
        s.staff.remove(i); s.buys[i]["settled_by"] = by; s._answer(i, {"state": "delivered", "result": {"kind": "receipt", "text": note}} if delivered else {"state": "failed", "why": "staff"}, _now(now))

    # ---- what the person sees and keeps
    def _own(s, person): return [s.buys[i] for i in s.of.get(person, [])]

    def _mine(s, person, i):
        b = s.buys.get(i)
        if not b or b["person"] != person: raise ValueError("unknown purchase")
        return b

    def mine(s, person):
        return [{k: b[k] for k in ("id", "service", "provider", "total", "currency", "at", "state", "result", "for")} | {"shown": E.SHOWN[b["state"]], "detail": s._short(b["detail"])} for b in sorted(s.buys.values(), key=lambda b: (-b["at"], b["id"])) if b["person"] == person]

    @staticmethod
    def _short(d): return "" if not d else "•••• " + d[-4:] if len(d) > 4 else d

    def save(s, person, name, service, provider, country, detail, remind=False):
        """A favourite: its own name and its number, to repeat in one tap. Only its person sees it."""
        rows = s.saved.setdefault(person, [])
        if not str(name).strip(): raise ValueError("name")
        old = next((x for x in rows if (x["service"], x["detail"]) == (service, detail)), None)
        if old: old.update(name=name.strip()[:40], provider=provider, country=country, remind=bool(remind)); return old["id"]
        if len(rows) >= E.RULES["saved"]["most"]: raise ValueError("full")
        rows.append({"id": uuid7(), "name": name.strip()[:40], "service": service, "provider": provider, "country": country, "detail": detail, "remind": bool(remind)}); return rows[-1]["id"]

    def add_saved(s, person, name, service, provider, country, detail, remind=False, now=None):
        """A bill, meter or number is added before anything is paid; the provider is asked first."""
        if not any(x["id"] == provider for x in s.find(service, country, now)): return {"refused": "coming_soon"}
        c = s.check(provider, service, detail)
        if not c["ok"]: return {"refused": c.get("why", "not_known")}
        return {"saved": s.save(person, name, service, provider, country, detail, remind), "holder": c.get("holder")}

    def rename(s, person, fid, name):
        if not str(name).strip(): raise ValueError("name")
        next(x for x in s.saved.get(person, []) if x["id"] == fid)["name"] = name.strip()[:40]

    def network(s, service, country, detail, now=None):
        """Whose number this is, only from the providers' own answers, never from its first digits. Empty when nobody says."""
        out = []
        for p in s.find(service, country, now):
            a = s.providers[p["id"]]["adapter"]; f = getattr(a, "owns", None)
            if f and not E.detail_problem(E.SERVICES[service]["detail"], detail, a.rule(service)) and f(service, detail) is True: out.append(p["id"])
        return out

    def forget(s, person, fid): s.saved[person] = [x for x in s.saved.get(person, []) if x["id"] != fid]

    def report(s, person, i, reason, now=None):
        """Something is wrong with what arrived: LynkOmni asks the provider, and the person hears within the promised time."""
        b = s._mine(person, i); t = _now(now)
        if not E.may_report(b["state"], reason, b["delivered_at"], t): raise ValueError("not_now")
        if i in s.reports: return s.reports[i]
        s.reports[i] = {"purchase": i, "reason": reason, "at": int(t), "answer_by": int(t) + E.RULES["problems"]["answer_s"], "answer": None}; return s.reports[i]

    def report_answer(s, i, give_back, by, now=None):
        """The provider agreed, or not. Money returned is the whole of it."""
        r = s.reports[i]
        if r["answer"]: return r["answer"]
        r["answer"], r["by"] = "given_back" if give_back else "stands", by
        if give_back: s._owe(i, r["reason"], _now(now))
        return r["answer"]

    def bills_due(s, person, now=None):
        """The bills the person asked to be reminded of that are due soon and not paid, from the provider's own answer."""
        today, out = int(_now(now) // E.DAY), []
        for x in s.saved.get(person, []):
            if not x["remind"] or not s.ready(E.SERVICES[x["service"]]["slot"], x["country"]): continue
            c = s.check(x["provider"], x["service"], x["detail"])
            if c["ok"] and c.get("due") and c.get("due_day") is not None and (x["id"], c["due_day"]) not in s.keep.elsewhere.get(person, ()) and 0 <= c["due_day"] - today <= E.RULES["regular"]["tell_before_days"]: out.append({"saved": x["id"], "day": c["due_day"], "total": c["due"], "currency": s.providers[x["provider"]]["currency"]})
        return out

    def split(s, person, i, others, now=None):
        """Asks each person for their share of a purchase: equal whole amounts, and what does not divide stays with the one who paid."""
        b = s._mine(person, i); others = sorted(set(others) - {person})
        if b["state"] != "delivered" or not others or i in s.shares: raise ValueError("not_now")
        part = b["total"] // (len(others) + 1)
        if not part: raise ValueError("too_small")
        s.shares[i] = {person: b["total"] - part * len(others), **{o: part for o in others}}; s.p.flow.user_action(person, "split", {"purchase_id": i}, _now(now)); return dict(s.shares[i])

    # ---- a balance that runs low
    def watch(s, person, fid, line, offer=None, amount=None, month_most=None):
        """The supplier says what is left (where it shares it). Under `line` the person is told; with an offer or an amount and their own
        monthly limit it is bought by itself under their instruction, which the licensed partner holds."""
        x = next(x for x in s.saved.get(person, []) if x["id"] == fid); buys = offer is not None or amount is not None
        if not E.whole(line) or line <= 0 or buys and (not E.whole(month_most) or month_most <= 0): raise ValueError("terms")
        if buys: s._plan(person, "scheduled_payments")
        i = uuid7(); s.watches[i] = {"id": i, "person": person, "at": dict(x), "line": line, "offer": offer, "amount": amount, "most": month_most, "buys": buys, "on": True, "low": False}; return i

    def balance(s, wid, left, now=None):
        """The supplier's own news. One crossing is told or topped up once; it counts again only after the balance was above the line."""
        w = s.watches[wid]; low = left < w["line"]; crossed = low and not w["low"]; w["low"] = low; t = _now(now)
        if not crossed or not w["on"]: return
        if w["buys"]: s.p.account.emit(w["person"], "BalanceLow", {"watch_id": wid, "service": w["at"]["service"]}, now=t)
        else: s.p.flow.metric("usage_low", w["person"], {"watch_id": wid, "service": w["at"]["service"]}, f"{wid}:{int(t)}", t)

    def top_up(s, person, wid, now=None):
        """Run by the automation. {"what": "bought" | "ask", ...}; never above the person's own limit for the month."""
        w, t = s.watches.get(wid), _now(now)
        if not w or w["person"] != person or not w["on"] or not w["buys"]: return None
        a = w["at"]; q = s.quote(person, a["provider"], a["service"], a["country"], a["detail"], w["offer"], w["amount"], now=t)
        if "refused" in q: return {"what": "ask", "why": q["refused"]}
        month = time.gmtime(t)[:2]; spent = sum(b["total"] for b in s.buys.values() if b.get("watch") == wid and b["state"] not in ("payment_failed", "stopped", "refunded") and time.gmtime(b["at"])[:2] == month)
        if spent + q["total"] > w["most"]: return {"what": "ask", "why": "limit", "total": q["total"], "currency": q["currency"]}
        r = s.buy(person, q["id"], f"watch:{wid}:{int(t)}", confirmed=q["must_confirm"], stepped_up=True, now=t)
        if "purchase" not in r: return {"what": "ask", "why": r.get("refused", "changed")}
        s.buys[r["purchase"]]["watch"] = wid; return {"what": "bought", "total": q["total"], "currency": q["currency"]}

    def _plan(s, account, feature):
        if not s.p.billing.entitlement(account, "lynkessential").get(feature): raise PermissionError("plan")

    # ---- regular purchases
    def start_regular(s, person, quote_id, every, first_day, most, now=None):
        """The person's own standing request: what, how often and the most it may ever cost. The licensed partner holds the instruction."""
        q = s.quotes[quote_id]
        if q["person"] != person: raise ValueError("unknown quote")
        s._plan(person, "scheduled_payments")
        if every not in E.RULES["regular"]["every"] or not E.whole(most) or most < q["total"]: raise ValueError("terms")
        i = uuid7(); s.regular[i] = {"id": i, "person": person, "q": {k: q[k] for k in ("provider", "service", "country", "offer", "amount", "mine")}, "detail": q["detail"], "every": every, "first": first_day, "n": 0, "most": most, "told": None, "on": True}; return i

    def stop_regular(s, person, i):
        if s.regular[i]["person"] != person: raise ValueError("unknown")
        s.regular[i]["on"] = False

    def regular_tick(s, now=None):
        """Once a day: tells the person three days before, with the full amount; buys on the day only when it is not more than was told and
        never more than their own limit; otherwise asks. A day missed while LynkOmni was away is told, never bought twice."""
        t = _now(now); today = int(t // E.DAY); out = []
        for i, r in s.regular.items():
            if not r["on"]: continue
            due = E.next_day(r["first"], r["every"], r["n"]); q = r["q"]
            if today < due - E.RULES["regular"]["tell_before_days"]: continue
            new = s.quote(r["person"], q["provider"], q["service"], q["country"], r["detail"], q["offer"], q["amount"], q["mine"], t)
            if "refused" in new:
                if r["told"] == "cannot" and today < due: continue
                r["told"], say, total = "cannot", "cannot", None
            elif today < due:
                if E.whole(r["told"]): continue
                r["told"] = new["total"]; say, total = "tell", new["total"]
            elif today > due: say, total = "missed", new["total"]
            else: say, total = E.regular_due(new["total"], r["told"] if E.whole(r["told"]) else None, r["most"]), new["total"]
            if today >= due:
                if say == "go": s.buy(r["person"], new["id"], f"regular:{i}:{r['n']}", confirmed=new["must_confirm"], stepped_up=True, now=t)
                r["n"] += 1; r["told"] = None
            out.append({"regular": i, "person": r["person"], "what": say, "total": total, "currency": new.get("currency"), "day": due})
        return out

    # ---- a household
    def set_home(s, payer, members, now=None):
        """The one who pays gives each member a month's amount: {person: amount}. Over it the payer is asked; nothing is ever cut off."""
        if payer in members or any(not E.whole(v) or v < 0 for v in members.values()): raise ValueError("members")
        most = s.p.billing.entitlement(payer, "lynkessential").get("household_members", 1)
        if len(members) + 1 > most: raise PermissionError("plan")
        s.homes[payer] = {"payer": payer, "members": dict(members)}

    def _home_of(s, person): return next((h for h, x in s.homes.items() if person == h or person in x["members"]), None)
    def _month(s, home, person, t):
        m = time.gmtime(t)[:2]; return sum(b["total"] for b in s._own(person) if b["state"] not in ("payment_failed", "stopped", "refunded", "approval") and time.gmtime(b["at"])[:2] == m)

    def home_answer(s, payer, i, yes, now=None):
        b = s.buys[i]
        if b["asks"] != payer: raise PermissionError("only the one who pays answers")
        if b["state"] != "approval": return b["state"]
        s._to(i, "waiting_payment" if yes else "stopped", _now(now))
        if yes: s._ask_payment(i, _now(now))
        return b["state"]

    # ---- many at once
    def bulk(s, m, by, role, pid, service, country, rows, now=None):
        """A business's list of numbers and amounts. Every row is checked first; nothing is paid before someone else approves."""
        if role not in E.RULES["bulk"]["may_prepare"]: raise PermissionError("role")
        s._plan(m, "bulk_topups")
        t = _now(now); looked = [dict(r, why=None if (c := s.check(pid, service, r.get("detail") or ""))["ok"] else c.get("why", "not_known")) if r.get("detail") else dict(r) for r in rows]; rep = E.bulk_check(looked)
        i = uuid7(); s.bulks[i] = {"id": i, "merchant": m, "by": by, "provider": pid, "service": service, "country": country, "rows": [dict(r) for r in rows], "report": rep, "state": "ready" if rep["ok"] else "to_fix", "purchases": []}
        return {"bulk": i, **rep}

    def bulk_approve(s, i, by, role, now=None):
        """Approved by an owner or a manager who did not prepare it. Every row is its own purchase, so one that fails returns only its own money."""
        x = s.bulks[i]
        if role not in E.RULES["bulk"]["may_approve"] or by == x["by"]: raise PermissionError("someone else approves")
        if x["state"] != "ready": raise ValueError(x["state"])
        x["state"] = "sent"; t = _now(now)
        for n, r in enumerate(x["rows"]):
            q = s.quote(x["merchant"], x["provider"], x["service"], x["country"], r["detail"], r.get("offer"), r["amount"], now=t)
            got = q if "refused" in q else s.buy(x["merchant"], q["id"], f"bulk:{i}:{n}", confirmed=q["must_confirm"], stepped_up=True, merchant=x["merchant"], now=t); x["purchases"].append(got.get("purchase"))
        return x["purchases"]
