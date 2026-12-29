"""LynkRecover in the cloud (blueprint 67.9, section 14; core/recovery.py, catalog/recovery.v1.json): a payment that did not go through is
followed until it is paid, given up or stopped. Any service that takes money hands its failed payment over with failed(); LynkRecover asks
again only through ways the customer agreed to, inside their cap, one request at a time, and only the provider's answer (answer(), written by
the cloud alone) pays or fails. It holds no money, and no signal carries a name, a contact, a way to pay or an amount."""
import uuid

from core import recovery as V
from core.recovery import DAY, HOUR
from services.rewards import _now

LEADS = ("owner", "manager")


class Recovery:
    def __init__(s, platform):
        s.p = platform; s.policies, s.zone, s.ways, s.asked, s.cases, s.by_ref, s.requests, s.hist, s.lack, s.tries, s.held, s.queue, s.on_won, s.faults = {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, [], []

    def _lead(s, role):
        if role not in LEADS: raise PermissionError("only the owner or a manager")
    def _move(s, c, state, now): c["state"] = state; s.p.cloud.signal(c["m"], "RecoveryMoved", {"case_id": c["id"], "state": state}, now=now)
    def _off(s, m): return s.zone.get(m, 0)

    # ---- the business's own policy and the customer's own ways
    def set_policy(s, m, role, policies, offset=0):
        s._lead(role); bad = next(filter(None, map(V.policy_problem, policies)), None)
        if bad or len(policies) > V.R["limits"]["most_policies"]: raise ValueError(bad or "most")
        s.policies[m] = [dict(p) for p in policies]; s.zone[m] = offset

    def agree(s, m, customer, way, provider, kind="card", cap=None, ends=None):
        """The customer's own standing instruction for one way to pay, held by the licensed provider: here only its reference, cap and end."""
        rows = s.ways.setdefault((m, customer), []); row = {"id": way, "provider": provider, "kind": kind, "cap": cap, "ends": ends, "agreed": True, "closed": False}
        rows[:] = [r for r in rows if r["id"] != way] + [row]; return row

    def take_back(s, m, customer, way, now=None):
        """The customer ends an instruction. Nothing is asked through it again, from this moment."""
        for r in s.ways.get((m, customer), []):
            if r["id"] == way: r["agreed"] = False
        for c in s._open(m, customer): s._plan(c, _now(now))

    def way_updated(s, m, customer, way, ends=None, now=None):
        """The provider says a saved card was renewed: the same way works again, and what waited for it is tried at once."""
        t = _now(now)
        for r in s.ways.get((m, customer), []):
            if r["id"] == way: r["ends"], r["closed"] = ends, False
        for c in s._open(m, customer):
            if c["way"] == way and c["reason"] in ("expired", "way_closed"): c["next_at"] = t; c["fresh"] = True; s._move(c, "trying", t)

    # ---- a payment that did not go through
    def _open(s, m, customer=None): return [c for c in s.cases.values() if c["m"] == m and c["state"] in ("trying", "waiting_customer", "held") and customer in (None, c["customer"])]

    def failed(s, m, customer, ref, amount, currency, reason, way=None, provider=None, kind="renewal", now=None, lang="en", last_ok=None):
        """Hand a failed payment over. The same payment opens one case only, however often it is reported."""
        t = _now(now)
        if (m, ref) in s.by_ref: return s.by_ref[(m, ref)]
        if not V.whole(amount) or not amount: raise ValueError("amount")
        i = str(uuid.uuid4()); p = V.policy_for(s.policies.get(m, []), amount, kind)
        c = s.cases[i] = {"id": i, "m": m, "customer": customer, "ref": ref, "amount": amount, "currency": currency, "kind": kind, "reason": reason, "first_reason": reason, "way": way, "opened": t, "last": t, "tries": {} if way is None else {way: 1}, "first_way": way, "network": {}, "policy": p, "state": "trying", "next_at": None, "asked": None, "lang": lang, "last_ok": last_ok, "told": set(), "last_told": None, "won_by": None, "won_way": None, "days": 0, "fresh": False, "plan": None, "pause": 0, "paused_until": None, "log": []}
        s.by_ref[(m, ref)] = i; s._heard(c, way, provider, reason, t); s._plan(c, t); s._move(c, c["state"], t); return i

    def _heard(s, c, way, provider, reason, t):
        if way is not None: s.asked.setdefault((c["m"], c["customer"], way), []).append(t)
        s.hist.setdefault(c["m"], []).append((t, reason is None))
        if provider: s.tries.setdefault(provider, []).append((t, reason))

    def _provider(s, c): return next((r["provider"] for r in s.ways.get((c["m"], c["customer"]), []) if r["id"] == c["way"]), None)

    def _plan(s, c, t):
        """What happens next: the same way later, another agreed way now, the customer, or nothing."""
        does, m = V.does(c["reason"]), c["m"]; rows = s.ways.get((m, c["customer"]), []); mine = next((r for r in rows if r["id"] == c["way"]), None)
        if does == "stop": c["next_at"] = None; s._move(c, "stopped", t); return
        ok = lambda r: V.way_open(r, c["amount"], t, s.asked.get((m, c["customer"], r["id"]), []))
        if does == "wait" and mine is not None and ok(mine):
            hour = V.best_hour(s.hist.get(m, []), s._off(m), c["last_ok"]); days = V.best_days(s.lack.get(m, []), s._off(m))
            c["next_at"] = V.next_try(c["reason"], c["tries"].get(c["way"], 1), c["last"], c["opened"], c["policy"]["window_days"] + c["pause"], hour, days, s._off(m), c["network"].get(c["way"], 0))
            if c["next_at"] is not None: c["state"] = "trying"; return
        other = next((r for r in rows if r["id"] != c["way"] and r["id"] not in c["tries"] and ok(r)), None)
        if other is not None and does != "ask": c["way"], c["next_at"], c["state"] = other["id"], t, "trying"; c["network"][other["id"]] = 0; return
        c["next_at"], c["state"] = None, "waiting_customer"

    # ---- asking the provider, one request at a time
    def due(s, m, now=None):
        t, out = _now(now), []
        for c in s._open(m):
            pv = s._provider(c)
            if c["state"] == "held" and t >= c["next_at"]: c["state"] = "trying"
            if c["state"] != "trying" or c["asked"] or c["next_at"] is None or c["next_at"] > t: continue
            row = next((r for r in s.ways.get((m, c["customer"]), []) if r["id"] == c["way"]), None)
            if row is None or not V.way_open(row, c["amount"], t, s.asked.get((m, c["customer"], c["way"]), [])): s._plan(c, t); continue
            if pv and V.outage(s.tries.get(pv, []), t): c["next_at"] = t + V.R["outage"]["hold_minutes"] * 60; s._move(c, "held", t); s._fault(m, pv, t); continue
            i = str(uuid.uuid4()); c["asked"] = i; s.requests[i] = {"id": i, "case": c["id"], "way": c["way"], "provider": pv, "amount": c["amount"], "currency": c["currency"], "state": "asked", "at": t}; out.append(dict(s.requests[i]))
        return out

    def _fault(s, m, provider, t):
        if t - s.held.get((m, provider), -DAY) < DAY: return
        s.held[(m, provider)] = t; s.faults.append({"m": m, "provider": provider, "at": t, "said": False})

    def answer(s, request, ok, reason=None, now=None):
        """The provider's answer, written by the cloud alone; the same answer once more changes nothing. Paid twice is money owed back."""
        r, t = s.requests[request], _now(now); c = s.cases[r["case"]]
        if r["state"] != "asked": return r["state"]
        r["state"] = "confirmed" if ok else "failed"; c["asked"] = None; c["last"] = t; s._heard(c, r["way"], r["provider"], None if ok else reason or "unknown", t); c["log"].append((t, r["way"], "ok" if ok else reason or "unknown"))
        if c["reason"] == "insufficient_funds": s.lack.setdefault(c["m"], []).append((t, bool(ok)))
        if ok and c["state"] in ("won", "lost", "stopped"): r["state"] = "refund_due"; return "refund_due"
        if ok: s._won(c, "new_way" if c["fresh"] else "other_way" if r["way"] != c["first_way"] else "try_again", t); return "confirmed"
        if c["state"] in ("won", "lost", "stopped"): return "failed"
        fault = reason == "network"; c["reason"] = reason or "unknown"; c["fresh"] = False; c["tries"][r["way"]] = c["tries"].get(r["way"], 0) + (0 if fault else 1); c["network"][r["way"]] = c["network"].get(r["way"], 0) + 1 if fault else 0; before = c["state"]; s._plan(c, t)
        if c["state"] != before and c["state"] != "stopped": s._move(c, c["state"], t)
        return "failed"

    def _won(s, c, by, t):
        c["won_by"], c["won_way"], c["days"], c["next_at"] = by, c["way"], int((t - c["opened"]) // DAY), None; s._move(c, "won", t)
        for fn in s.on_won: fn(c["m"], c["ref"], c["amount"], c["currency"], t)

    def paid_elsewhere(s, m, ref, now=None):
        """The customer paid by the Fix my payment link, in cash or another way: every further try stops at once."""
        c = s.cases.get(s.by_ref.get((m, ref)))
        if c and c["state"] not in ("won", "stopped"): s._won(c, "customer", _now(now)); return True
        return False

    # ---- what the customer may choose instead
    def choose(s, case, customer, what, now=None, **k):
        """Only the customer themself: a new way, parts, another day, a pause of a renewal, or no more tries. Choosing never costs anything."""
        c, t = s.cases[case], _now(now)
        if c["customer"] != customer: raise PermissionError("own payments only")
        if c["state"] not in ("trying", "waiting_customer", "held"): raise ValueError("over")
        if what == "new_way": c["way"], c["next_at"], c["fresh"] = k["way"], t, True; c["tries"].setdefault(k["way"], 0); s._move(c, "trying", t)
        elif what == "parts": c["plan"] = V.parts(c["amount"], k["n"], V.day_of(t, s._off(c["m"])), k["gap_days"]); c["next_at"] = None; s._move(c, "waiting_customer", t)
        elif what == "day":
            d = V.move_day(V.day_of(t, s._off(c["m"])), k["day"]); at = int(V.datetime.fromisoformat(f"{d}T{V.best_hour([], 0, c['last_ok']):02d}:00:00+00:00").timestamp()) - s._off(c["m"]) * 60
            if at > c["opened"] + (c["policy"]["window_days"] + c["pause"]) * DAY: raise ValueError("too_late")
            c["next_at"] = max(at, t); s._move(c, "trying", t)
        elif what == "pause":   # the service rests and nothing is asked; once for one payment, and the days to pay are added back
            if c["kind"] != "renewal" or c["pause"]: raise ValueError("pause")
            if k["days"] not in V.R["choices"]["pause_days"]: raise ValueError("pause")
            c["pause"] = k["days"]; c["paused_until"] = c["next_at"] = t + k["days"] * DAY; s._move(c, "trying" if c["way"] is not None and V.does(c["reason"]) == "wait" else "waiting_customer", t)
            if c["state"] == "waiting_customer": c["next_at"] = None
        elif what == "stop": c["next_at"] = None; s._move(c, "stopped", t)
        else: raise ValueError(what)
        return dict(c, told=None)

    # ---- the daily round: messages, the end of the window, and what the staff see
    def tick(s, m, now=None):
        """Which messages are due and which windows close. One message for one day of the policy, never two within two days, none once it is over."""
        t, out = _now(now), []; gap = V.R["limits"]["message_gap_hours"] * HOUR
        for c in s._open(m):
            if t > c["opened"] + (c["policy"]["window_days"] + c["pause"]) * DAY and not c["asked"]: c["end"] = c["policy"]["at_end"]; s._move(c, "lost", t); out.append({"case": c["id"], "message": "payment_ended", "what": c["end"]}); continue
            if c["paused_until"] and t < c["paused_until"]: continue   # a pause the customer chose is quiet
            days = [d for d in c["policy"]["messages_on_days"] if t >= c["opened"] + (d + c["pause"]) * DAY and d not in c["told"]]
            if not days or c["asked"] or (c["last_told"] is not None and t - c["last_told"] < gap): continue
            c["told"] |= set(days); c["last_told"] = t; out.append({"case": c["id"], "message": "payment_not_through", "needs_you": c["state"] == "waiting_customer", "next_at": c["next_at"], "ends_at": c["opened"] + (c["policy"]["window_days"] + c["pause"]) * DAY, "then": c["policy"]["at_end"]})
        return out

    def service_on(s, case, now=None):
        """Whether the service goes on meanwhile: through the days of grace, and after a win."""
        c, t = s.cases[case], _now(now); return c["state"] == "won" or (c["state"] == "lost" and c["policy"]["at_end"] == "keep_and_owe") or (c["state"] not in ("lost", "stopped") and not (c["paused_until"] and t < c["paused_until"]) and t <= c["opened"] + (c["policy"]["grace_days"] + c["pause"]) * DAY)

    def ends_soon(s, m, now=None):
        """Before it can fail: saved ways that end within thirty days, once each."""
        t, out = _now(now), []
        for (mm, customer), rows in s.ways.items():
            for r in rows:
                if mm == m and r["agreed"] and not r["closed"] and r["ends"] and t < r["ends"] <= t + V.R["before"]["way_ends_days"] * DAY and r.get("said") != r["ends"]: r["said"] = r["ends"]; out.append({"customer": customer, "way": r["id"], "ends": r["ends"]})
        return out

    def call_list(s, m, role):
        """For staff: payments that machines did not bring back, the largest first."""
        if role not in (*LEADS, "support", "accountant"): raise PermissionError("role")
        rows = [c for c in s._open(m) if c["state"] == "waiting_customer" or sum(c["tries"].values()) >= V.R["people"]["list_from"]]
        return [{"case": c["id"], "customer": c["customer"], "amount": c["amount"], "currency": c["currency"], "reason": c["reason"], "tries": sum(c["tries"].values())} for c in sorted(rows, key=lambda c: (c["currency"], -c["amount"], c["opened"]))]

    def figures(s, m, role):
        if role not in (*LEADS, "accountant"): raise PermissionError("role")
        return V.figures([c for c in s.cases.values() if c["m"] == m])

    # ---- payments queued offline
    def queued(s, m, payment, now=None): s.queue.setdefault(m, {}).setdefault(payment, {"at": _now(now), "state": "queued", "told": None})
    def queue_answer(s, m, payment, ok, now=None):
        q = s.queue[m][payment]
        if q["state"] == "queued": q["state"] = "confirmed" if ok else "failed"
        return q["state"]
    def left_waiting(s, m, now=None):
        """Queued offline payments without an answer for a day: the owner is told once a day."""
        t, out = _now(now), []
        for k, q in s.queue.get(m, {}).items():
            if q["state"] == "queued" and t - q["at"] >= V.R["offline_follow"]["tell_after_hours"] * HOUR and (q["told"] is None or t - q["told"] >= DAY): q["told"] = t; out.append(k)
        return out
