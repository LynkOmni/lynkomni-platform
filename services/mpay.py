"""LynkMPay in the cloud (blueprint 67.8, section 14; core/mpay.py, catalog/mpay.v1.json): one way to ask a licensed provider for money, for
every service that takes it. A payment is asked once, with one key; the next provider is asked only when the first surely never got it; and
only answer(), written by the cloud from the provider's own words, makes it paid, held or failed. LynkOmni holds no money. A signal carries
the payment's id and its state, never the customer, the way to pay or an amount."""
import uuid

from core import mpay as M
from core.mpay import DAY, HOUR
from services.rewards import _now

LEADS = ("owner", "manager")
OPEN = ("asked", "unknown")


class MPay:
    def __init__(s, platform):
        s.p = platform; s.providers, s.answers, s.pays, s.by_ref, s.backs, s.disputes, s.lists, s.limits, s.rules, s.told, s.watch = {}, {}, {}, {}, {}, {}, {}, {}, {}, set(), []

    def _id(s): return str(uuid.uuid4())
    def _lead(s, role):
        if role not in LEADS: raise PermissionError("only the owner or a manager")
    def _say(s, m, what, i, state, now): s.p.cloud.signal(m, "MoneyStepMoved", {"state": state, "what": what, "step_id": i}, now=now)
    def _move(s, p, state, now): p["state"] = state; s._say(p["m"], "payment", p["id"], state, now)

    # ---- the business's own providers and rules
    def connect(s, m, role, provider, ways, currencies, fee, **k):
        """A provider this business has signed with. k: least_amount, most_amount, hold_days, over_bp, can_raise, most_charges, dispute_fee."""
        s._lead(role); rows = s.providers.setdefault(m, []); rows[:] = [r for r in rows if r["id"] != provider] + [{"id": provider, "ways": tuple(ways), "currencies": tuple(currencies), "fee": dict(fee), "live": True, **k}]
    def _pv(s, m, i): return next((r for r in s.providers.get(m, []) if r["id"] == i), {})   # cash and a payment nobody took have none
    def fault(s, m, provider, until): s._pv(m, provider)["fault_until"] = until
    def set_limits(s, m, role, second_person_from=None, confirm_from=None): s._lead(role); s.limits[m] = {"second_person_from": second_person_from, "confirm_from": confirm_from}
    def set_country_rule(s, m, rule): s.rules[m] = rule                              # the country pack's own rule on extra charges, once confirmed

    # ---- a payment
    def look(s, m, amount, customer=None, device=None, country=None, home=None, way=None, now=None):
        t = _now(now); mine = [p for p in s.pays.values() if p["m"] == m]; own = [p for p in mine if customer is not None and p["customer"] == customer]
        x = {"amount": amount, "now": t, "country": country, "home": home, "failed": [p["last"] for p in mine if device is not None and p["device"] == device and p["state"] == "failed"], "ways": len({p["way"] for p in own if t - p["opened"] < HOUR} | ({way} if way else set())),
             "customer_paid": sum(1 for p in own if p["charged"]), "disputed": any(d["m"] == m and d["state"] in ("open", "answered", "lost") and s.pays[d["payment"]]["customer"] == customer for d in s.disputes.values() if customer is not None)}
        got = M.risk(x, [p["charged"] for p in mine if p["charged"]]); lim = s.limits.get(m, {}).get("confirm_from")
        if got["outcome"] == "passed" and lim is not None and amount >= lim: got = {**got, "outcome": "confirm"}
        return got

    def pay(s, m, ref, amount, currency, way, now=None, hold=False, customer=None, device=None, country=None, home=None):
        """Ask for a payment. The same reference is one payment: while it is open or paid, the first one comes back and nobody is asked again."""
        t = _now(now)
        if not M.whole(amount) or not amount: raise ValueError("amount")
        old = s.pays.get(s.by_ref.get((m, ref)))
        if old and old["state"] not in ("failed", "released"):
            if (old["amount"], old["currency"]) != (amount, currency): raise ValueError("other_amount")
            return old["id"]
        look = {"signals": [], "points": 0, "outcome": "passed"} if way == "cash" else s.look(m, amount, customer, device, country, home, way, t)
        i = s._id(); p = s.pays[i] = {"id": i, "m": m, "ref": ref, "amount": amount, "currency": currency, "way": way, "hold": hold, "customer": customer, "device": device, "opened": t, "last": t, "state": "asked", "provider": None, "line": [], "tried": [], "asked_again": 0, "reason": None, "outside_ref": None,
                                      "held": 0, "until": None, "charged": 0, "charges": 0, "given_back": 0, "waiting_back": 0, "disputed": 0, "look": look["outcome"], "signals": look["signals"], "cost": 0, "before": old["id"] if old else None}
        s.by_ref[(m, ref)] = i
        if way == "cash": p["charged"], p["charges"] = amount, 1; s._move(p, "confirmed", t); return i
        p["line"] = [x for x in M.route(s.providers.get(m, []), way, amount, currency, s.answers.get(m, []), t) if not hold or s._pv(m, x).get("hold_days")]
        if not p["line"]: p["reason"] = "no_provider"; s._move(p, "failed", t); return i
        s._ask(p, t); return i
    def _ask(s, p, t): p["provider"] = p["line"].pop(0); p["tried"].append(p["provider"]); p["sent"], p["asked_again"] = t, 0; s._move(p, "asked", t)
    def key(s, i): p = s.pays[i]; return f"{i}:{p['provider']}"                       # one key for one payment at one provider, however often it is sent

    def answer(s, i, what, now=None, provider=None, reason=None, outside_ref=None):
        """The provider's own words. A repeat changes nothing; a yes that comes after the payment was over is money owed back."""
        p, t = s.pays[i], _now(now); provider = provider or p["provider"]
        if what not in M.R["answers"]: raise ValueError(what)
        if p["state"] not in OPEN or provider != p["provider"]:
            if what == "confirmed" and outside_ref != p["outside_ref"] and not (p["state"] == "refund_due" and p["reason"] == outside_ref): return s._owed(p, provider, outside_ref, t)
            return p["state"]
        p["last"] = t; pv = s._pv(p["m"], provider)
        if what == "unknown": p["state"] != "unknown" and s._move(p, "unknown", t); return "unknown"
        if what == "not_reached":
            if p["line"] and p["state"] == "asked": s._ask(p, t); return "asked"
            p["reason"] = "network"; s._move(p, "failed", t); return "failed"
        s.answers.setdefault(p["m"], []).append((t, provider, p["way"], what == "confirmed"))
        if what == "failed": p["reason"] = reason or "unknown"; s._move(p, "failed", t); return "failed"
        now_ref = s.by_ref[(p["m"], p["ref"])]
        p["outside_ref"] = outside_ref; p["cost"] = M.fee(pv["fee"], p["amount"])
        if now_ref != i and s.pays[now_ref]["state"] in ("confirmed", "held"): return s._owed(p, provider, outside_ref, t)
        if p["hold"]: p["held"], p["until"], p["cost"] = p["amount"], t + pv["hold_days"] * DAY, 0; s._move(p, "held", t); return "held"
        p["charged"], p["charges"] = p["amount"], 1; s._move(p, "confirmed", t); return "confirmed"
    def _owed(s, p, provider, outside_ref, t):
        """Money the customer paid for nothing: it goes back by itself, in full, and never needs anyone's yes."""
        j = s._id(); s.backs[j] = {"id": j, "m": p["m"], "payment": p["id"], "amount": p["amount"], "currency": p["currency"], "reason": "paid_twice", "by": "cloud", "state": "asked", "outside": outside_ref, "late": True, "at": t, "provider": provider}
        if p["state"] in OPEN + ("failed",): p["reason"] = outside_ref; s._move(p, "refund_due", t)
        s._say(p["m"], "refund", j, "asked", t); return "refund_due"

    def to_ask_again(s, m, now=None):
        """Requests nobody knows about, whose provider is asked now what happened: the same key, never a new request."""
        t, out = _now(now), []
        for p in s.pays.values():
            if p["m"] == m and p["state"] == "unknown" and t >= M.ask_again_at(p["sent"], p["asked_again"]): p["asked_again"] += 1; out.append({"payment": p["id"], "provider": p["provider"], "key": s.key(p["id"])})
        return out

    # ---- hold now, charge later
    def raise_hold(s, i, to, now=None):
        """More is needed than was held: only where the provider can, and only the provider's yes changes it."""
        p = s.pays[i]; pv = s._pv(p["m"], p["provider"])
        if p["state"] != "held" or not pv.get("can_raise") or not M.whole(to) or to <= p["held"]: raise ValueError("raise")
        p["raise_to"] = to
    def raise_answer(s, i, ok): p = s.pays[i]; to = p.pop("raise_to", None); p["held"] = to if ok and to else p["held"]; return p["held"]
    def charge(s, i, amount, final=False, now=None):
        """Charge some or all of a hold. The last charge gives the rest back at once."""
        p, t = s.pays[i], _now(now); pv = s._pv(p["m"], p["provider"])
        if p["state"] != "held" or t >= p["until"]: raise ValueError("not_held")
        bad = M.charge_problem({"held": p["held"], "charged": p["charged"], "charges": p["charges"], "over_bp": pv.get("over_bp", 0), "most_charges": pv.get("most_charges", 1)}, amount)
        if bad: raise ValueError(bad)
        p["charged"] += amount; p["charges"] += 1; p["cost"] += M.fee(pv["fee"], amount)
        if final or p["charged"] >= p["held"] or p["charges"] >= pv.get("most_charges", 1): p["freed"] = max(0, p["held"] - p["charged"]); s._move(p, "confirmed", t)
        return p["charged"]
    def release(s, i, now=None):
        p = s.pays[i]
        if p["state"] != "held": raise ValueError("not_held")
        p["freed"] = p["held"] - p["charged"]; s._move(p, "confirmed" if p["charged"] else "released", _now(now)); return p["freed"]

    # ---- giving money back
    def give_back(s, i, amount, reason, by, role, now=None):
        p, t = s.pays[i], _now(now)
        if role not in LEADS + ("cashier",): raise PermissionError("not this role")
        if reason not in M.R["refunds"]["reasons"]: raise ValueError("reason")
        if p["state"] not in ("confirmed", "held") or not M.whole(amount) or not amount or amount > M.give_back_left(p): raise ValueError("above_left")
        lim = s.limits.get(p["m"], {}).get("second_person_from"); j = s._id(); wait = lim is not None and amount >= lim
        s.backs[j] = {"id": j, "m": p["m"], "payment": i, "amount": amount, "currency": p["currency"], "reason": reason, "by": by, "state": "waiting" if wait else "asked", "at": t, "provider": p["provider"], "late": False}
        p["waiting_back"] += amount; s._say(p["m"], "refund", j, s.backs[j]["state"], t)
        if p["way"] == "cash" and not wait: s.back_answer(j, True, now=t)             # cash is handed back at the till
        return j
    def _stepped(s, by, token, now):
        """Money that leaves is asked of the licensed partner only after the person proved again who they are (107.6; ways-in.v1.json step_up large_payment)."""
        if not s.p.account.ways.step_up_valid(token, "large_payment", now=now, person=by): raise PermissionError("step_up")
    def approve_back(s, j, by, role, now=None, stepup_token=None):
        b = s.backs[j]; s._lead(role)
        if b["state"] != "waiting": raise ValueError("not_waiting")
        if by == b["by"]: raise PermissionError("someone else approves")
        s._stepped(by, stepup_token, now); b["approved"], b["state"] = by, "asked"; s._say(b["m"], "refund", j, "asked", _now(now))
        if s.pays[b["payment"]]["way"] == "cash": s.back_answer(j, True, now=now)
    def back_answer(s, j, ok, now=None):
        b = s.backs[j]
        if b["state"] != "asked": return b["state"]
        p = s.pays[b["payment"]]; b["state"] = "confirmed" if ok else "failed"
        if not b["late"]: p["waiting_back"] -= b["amount"]; p["given_back"] += b["amount"] if ok else 0
        s._say(b["m"], "refund", j, b["state"], _now(now)); return b["state"]

    # ---- the disputes desk
    def dispute(s, i, outside_ref, amount, reason, due, now=None):
        """The provider says the customer disputes a payment. Until it is over that money is not given back a second time."""
        old = next((d for d in s.disputes.values() if d["outside"] == outside_ref), None)
        if old: return old["id"]
        p, t = s.pays[i], _now(now); amount = min(amount, p["charged"] - p["given_back"]); d = s._id(); fee = s._pv(p["m"], p["provider"]).get("dispute_fee", 0)
        waiting = [b for b in s.backs.values() if b["payment"] == i and b["state"] == "waiting"]
        for b in waiting: b["state"] = "failed"; p["waiting_back"] -= b["amount"]        # a refund still waiting for its second person stops here
        p["disputed"] += amount
        s.disputes[d] = {"id": d, "m": p["m"], "payment": i, "outside": outside_ref, "amount": amount, "currency": p["currency"], "reason": reason, "due": due, "fee": fee, "state": "open", "have": {}, "opened": t, "said": set()}
        s._say(p["m"], "dispute", d, "open", t); return d
    def evidence(s, d, piece, where):
        """One piece of proof: where it is in the records, never its content here."""
        if s.disputes[d]["state"] != "open": raise ValueError("over")
        s.disputes[d]["have"][piece] = where
    def desk(s, m, role, now=None):
        """The desk: what ends first is first; what is missing; whether giving in costs no more than the provider's own fee."""
        s._lead(role); t = _now(now)
        return [{"id": d["id"], "amount": d["amount"], "currency": d["currency"], "reason": d["reason"], "hours_left": max(0, int(d["due"] - t) // HOUR), "missing": M.evidence_missing(d["reason"], d["have"]), "give_in_costs_less": d["amount"] <= d["fee"]} for d in sorted(s.disputes.values(), key=lambda d: d["due"]) if d["m"] == m and d["state"] == "open"]
    def answer_dispute(s, d, by, role, why_missing=None, now=None):
        x, t = s.disputes[d], _now(now); s._lead(role)
        if x["state"] != "open" or t > x["due"]: raise ValueError("too_late" if x["state"] == "open" else "over")
        if M.evidence_missing(x["reason"], x["have"]) and not why_missing: raise ValueError("missing")
        x.update(state="answered", by=by, why_missing=why_missing); s._say(x["m"], "dispute", d, "answered", t)
    def give_in(s, d, by, role, now=None):
        s._lead(role); return s._end(d, "given_in", _now(now), ("open",))
    def dispute_answer(s, d, won, now=None): return s._end(d, "won" if won else "lost", _now(now), ("open", "answered"))
    def _end(s, d, state, t, frm):
        x = s.disputes[d]
        if x["state"] not in frm: return x["state"]
        p = s.pays[x["payment"]]; p["disputed"] -= x["amount"]; p["given_back"] += 0 if state == "won" else x["amount"]; x["state"] = state; s._say(x["m"], "dispute", d, state, t); return state

    # ---- the provider's list and its payout
    def day_check(s, m, provider, lines, start, end):
        """Every payment the provider confirmed in these hours against its own list. Nothing is corrected by itself."""
        ours = [{"ref": p["outside_ref"], "amount": p["charged"], "currency": p["currency"]} for p in s.pays.values() if p["m"] == m and p["provider"] == provider and p["charged"] and start <= p["last"] < end]
        return M.compare(ours, lines)
    def payout_check(s, m, paid, lines): want = M.payout_expected(lines); return {"expected": want, "paid": paid, "difference": paid - want}

    # ---- paying many people at once
    def prepare_list(s, m, by, lines, currency):
        bad = M.list_problems(lines, currency); i = s._id()
        s.lists[i] = {"id": i, "m": m, "by": by, "currency": currency, "problems": bad, "state": "draft", "lines": [{"n": n, "to": x.get("to"), "amount": x.get("amount"), "state": "ready", "turn": 0} for n, x in enumerate(lines, 1)]}; return i
    def approve_list(s, i, by, role, now=None, stepup_token=None):
        x = s.lists[i]; s._lead(role)
        if x["problems"] or x["state"] != "draft": raise ValueError("problems" if x["problems"] else "sent")
        if by == x["by"]: raise PermissionError("someone else approves")
        s._stepped(by, stepup_token, now); x["state"], x["approved"] = "sent", by; s._say(x["m"], "list", i, "sent", _now(now)); return s._send(x)
    def _send(s, x):
        out = []
        for l in x["lines"]:
            if l["state"] == "ready": l["state"] = "asked"; out.append({"line": l["n"], "to": l["to"], "amount": l["amount"], "key": f"{x['id']}:{l['n']}:{l['turn']}"})
        return out
    def line_answer(s, i, n, ok):
        l = s.lists[i]["lines"][n - 1]
        if l["state"] == "asked": l["state"] = "confirmed" if ok else "failed"
        return l["state"]
    def send_failed_again(s, i, role):
        x = s.lists[i]; s._lead(role)
        for l in x["lines"]:
            if l["state"] == "failed": l["state"] = "ready"; l["turn"] += 1
        return s._send(x)
    def list_sums(s, i): return {k: sum(l["amount"] for l in s.lists[i]["lines"] if l["state"] == k) for k in M.R["states"]["line"]}

    # ---- the round, and the figures
    def tick(s, m, now=None):
        """What the owner is told, once each, and holds whose time is over: the money goes back to the customer by itself."""
        t, out = _now(now), []
        def once(kind, i, **k):
            if (kind, i) not in s.told: s.told.add((kind, i)); out.append({"what": kind, "id": i, **k})
        for p in s.pays.values():
            if p["m"] != m: continue
            if p["state"] == "unknown" and t - p["sent"] >= M.R["unknown"]["tell_after_hours"] * HOUR: once("nobody_knows", p["id"])
            if p["state"] == "held" and t >= p["until"]: s.release(p["id"], now=t); once("hold_over", p["id"], freed=p["freed"])
            elif p["state"] == "held" and p["until"] - t <= M.R["holds"]["warn_hours"] * HOUR: once("hold_ends_soon", p["id"], until=p["until"])
        for d in sorted(s.disputes.values(), key=lambda d: d["due"]):
            if d["m"] == m and d["state"] == "open":
                for n in M.R["disputes"]["warn_days"]:
                    if t <= d["due"] and d["due"] - t <= n * DAY and n not in d["said"]: d["said"] |= {k for k in M.R["disputes"]["warn_days"] if k >= n}; out.append({"what": "dispute_ends_soon", "id": d["id"], "due": d["due"]}); break
        return out
    def figures(s, m, role):
        """Per currency: charged, given back, in dispute, only held, what it cost and what is left. A hold is never counted as earned."""
        s._lead(role); out = {}
        for p in s.pays.values():
            if p["m"] != m: continue
            f = out.setdefault(p["currency"], {"charged": 0, "given_back": 0, "disputed": 0, "held": 0, "cost": 0, "left": 0, "unknown": 0})
            f["charged"] += p["charged"]; f["given_back"] += p["given_back"]; f["disputed"] += p["disputed"]; f["cost"] += p["cost"]; f["held"] += p["held"] - p["charged"] if p["state"] == "held" else 0; f["unknown"] += p["amount"] if p["state"] == "unknown" else 0
            f["left"] = f["charged"] - f["given_back"] - f["disputed"] - f["cost"]
        return out
    def extra(s, m, way, amount, provider): return M.extra_charge(amount, M.fee(s._pv(m, provider)["fee"], amount), s.rules.get(m), way)
