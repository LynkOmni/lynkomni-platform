"""LynkBet in the cloud (BETTING UPDATE, master blueprint section 86; build table 86.12, sections 7 and 9; platform.betting).

LynkOmni is only the shop's tool. The licensed operator's system takes every bet, sets the odds, decides each result and amount and
locks every payout; this service carries the request, writes the operator's answer and keeps the shop's own cash, shifts, approvals,
history and settlements. It runs only on core/betting.py and catalog/betting.v1.json, with operators behind services/betting_partners.py.

Kept here: the same request is one bet; an answer that is not clear is asked about again, never sent twice; a queued slip is never a
ticket and is refunded in full when refused; cash leaves the drawer only after the operator's lock, so a ticket is paid once; big
payouts and cancelling need someone other than the person serving; a payout, a referral and a cancellation never start offline; flags
say Please check. No event carries a customer's name, contact, ID number or photo, and a customer's own limits stay with the operator."""
import datetime, hashlib, secrets, time
from contract.tools.validate_contract import uuid7
from core import betting as B, checks as CK

DAY = 86400
MANAGERS = ("owner", "manager")
ASK_AGAIN = (10, 30, 60, 300, 1800)              # seconds after an unclear answer; after the last a person at the operator is asked


def _now(n): return time.time() if n is None else n
def _date(t): return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).date().isoformat()
def _digest(x): return hashlib.sha256(x.encode()).hexdigest()


class Betting:
    def __init__(s, platform, ready=None):
        s.p, s.ready = platform, ready or s._signed
        s.operators, s.shops, s.tills, s.bets, s.keys, s.tickets = {}, {}, {}, {}, {}, {}
        s.moves, s.referrals, s.disputes, s.statements, s.flags_said, s.scans = {}, {}, {}, [], set(), {}
        s.codes, s.kept, s.wants, s.heads, s.inspectors = {}, {}, set(), {}, {}
        s.kiosks = {}

    @staticmethod
    def _signed(country):
        import providers
        return any(providers.item_status(i, country) in providers.OK_STATUS for i in providers.items() if i["id"] == "betting_operators")

    # ---- operators and shops
    def add_operator(s, oid, name, licence, adapter, countries, terms):
        """`terms`: min_stake, max_stake, max_win, slips {on, lead_min, slip_cap, shop_cap}, cancel {on, minutes}, report_at (or None)."""
        s.operators[oid] = {"id": oid, "name": name, "licence": licence, "adapter": adapter, "countries": tuple(countries), "terms": terms}

    def open_shop(s, m, country, age=None, owner_amount=None):
        s.shops[m] = {"country": country, "age": B.adult_age(age), "owner_amount": owner_amount, "operators": {}}; s.moves.setdefault(m, [])

    def shop_status(s, m, oid, status, shop_max=0, now=None):
        """Cloud only: the operator approved, paused or ended this shop. A paused shop still checks and pays its tickets; it takes no new bets."""
        shop, o = s.shops[m], s.operators[oid]
        if status not in ("approved", "paused", "ended"): raise ValueError("status")
        most = s.p.billing.entitlement(m, "lynkbet").get("operators", 1); on = [x for x, v in shop["operators"].items() if v["status"] != "ended" and x != oid]
        if status == "approved":
            if shop["country"] not in o["countries"] or not s.ready(shop["country"]): raise ValueError("coming_soon")
            if most is not None and len(on) >= most: raise PermissionError("plan")
        have = shop["operators"].setdefault(oid, {"shop_max": shop_max}); have["status"] = status
        if shop_max: have["shop_max"] = shop_max
        s.p.cloud.event(m, "BetShopStatusChanged", {"operator_id": oid, "status": status}, now=now)

    def _at(s, m, oid, new_bet=False):
        have = s.shops[m]["operators"].get(oid)
        if not have or have["status"] == "ended" or new_bet and have["status"] != "approved": raise ValueError("operator_off")
        return s.operators[oid], have

    # ---- the drawer
    def open_till(s, m, counter, staff, opening, now=None):
        most = s.p.billing.entitlement(m, "lynkbet").get("counters", 1); open_ = [k for k, t in s.tills.items() if k[0] == m and t["open"]]
        if (m, counter) in open_: raise ValueError("open")
        if most is not None and len(open_) >= most: raise PermissionError("plan")
        s.tills[(m, counter)] = {"open": True, "staff": staff, "opening": opening, "cash": opening, "at": _now(now), "paid": [], "moves": []}

    def _till(s, m, counter):
        t = s.tills.get((m, counter))
        if not t or not t["open"]: raise ValueError("no_shift")
        return t

    def _cash(s, m, counter, amount, why, ref, t, staff=None):
        till = s._till(m, counter); till["cash"] += amount; till["moves"].append((why, amount))
        s.moves[m].append({"at": int(t), "counter": counter, "why": why, "amount": amount, "ref": ref, "staff": staff})

    def bring_cash(s, m, counter, staff, amount, second, now=None):
        """Cash brought to the drawer or taken to the safe; taking out needs another person, never the one serving alone."""
        if amount < 0 and (not second or second[0] == staff or second[1] not in MANAGERS): raise PermissionError("someone else approves")
        if s._till(m, counter)["cash"] + amount < 0: raise ValueError("short_of_cash")
        s._cash(m, counter, amount, "cash_in" if amount > 0 else "cash_out", None, _now(now), staff)

    def close_till(s, m, counter, counted, by, now=None):
        """The count at the end of a shift. A difference is a fact for the owner, never a block."""
        t = s._till(m, counter); t.update(open=False, counted=counted, by=by, closed=_now(now)); return {"expected": t["cash"], "counted": counted, "difference": counted - t["cash"]}

    # ---- taking a bet
    def bet(s, m, counter, staff, oid, kind, bet_type, picks, unit, method, key, age_ok, sizes=(), each_way=False, customer=None, now=None):
        """`picks`: [{"game", "pick", "odds", "started"}]; `unit`: the amount for one line. The full stake is worked out and must be what the
        customer was told. Returns {"bet", "state", "ticket" | "reason" | "odds"} or {"refused"}."""
        if (m, key) in s.keys: return s._said(s.keys[(m, key)])
        t = _now(now); no = s._may(m, counter, oid, kind, picks, method, age_ok, customer)
        if no: return {"refused": no}
        stake = unit * B.lines(bet_type, [1] * len(picks), sizes, each_way); o = s.operators[oid]
        no = B.stake_check(stake, o["terms"]["min_stake"], o["terms"]["max_stake"], (o["adapter"].safer(customer, "limit") or {}).get("left") if customer else None)
        if no != "ok": return {"refused": no}
        i = s._keep(m, counter, staff, oid, kind, bet_type, picks, sizes, each_way, stake, method, key, customer, False, t)
        if method == "cash": s._cash(m, counter, stake, "stake", i, t, staff)
        s._ask(i, t); return s._said(i)

    def _may(s, m, counter, oid, kind, picks, method, age_ok, customer):
        o, _ = s._at(m, oid, True); s._till(m, counter)
        if kind not in B.REG["kinds"] or not picks: raise ValueError("kind")
        if not B.stake_method_ok(method): return "method"
        who = (o["adapter"].safer(customer, "break") or {}) if customer else {}
        no = B.may_start(True, s.ready(s.shops[m]["country"]), age_ok, bool(who.get("excluded") or who.get("break_until")))
        if no != "ok": return no
        return "game_started" if kind != "live" and any(p.get("started") for p in picks) else None

    def _keep(s, m, counter, staff, oid, kind, bet_type, picks, sizes, each_way, stake, method, key, customer, slip, t):
        cur = s.p.c.profile(m)["currency"]; i = uuid7(); s.keys[(m, key)] = i
        s.bets[i] = {"id": i, "m": m, "counter": counter, "staff": staff, "operator": oid, "kind": kind, "type": bet_type, "picks": [dict(p) for p in picks], "sizes": tuple(sizes), "each_way": each_way, "stake": stake, "currency": cur, "method": method,
                     "customer": customer, "slip": slip, "at": int(t), "asked_at": int(t), "asked": 0, "state": "sent", "ticket": None, "possible_win": None, "reason": None, "odds": None, "paid": None, "refund_due": False}
        s.p.cloud.fact(m, "BetRequested", {"request_id": i, "operator_id": oid, "kind": kind, "selections": len(picks), "stake": stake, "currency": cur, "method": method, "queued_offline": slip}, now=t); return i

    def _ask(s, i, t):
        b = s.bets[i]; a = s.operators[b["operator"]]["adapter"].place(b["m"], b["picks"], b["stake"], b["currency"], b["method"], i, b["type"], b["sizes"], b["customer"], b["slip"]); s._answer(i, a, t)

    def _answer(s, i, a, t):
        b = s.bets[i]
        if b["state"] != "sent" or a["state"] == "unknown": return
        if a["state"] == "confirmed":
            b.update(state="confirmed", ticket=a["ticket_code"], possible_win=a["possible_win"]); s.tickets[a["ticket_code"]] = i
            s.p.cloud.event(b["m"], "BetConfirmed", {"request_id": i, "ticket_ref": b["ticket"], "possible_win": b["possible_win"], "currency": b["currency"]}, now=t); s._watch(b["m"], b["counter"], b["operator"], t); return
        known = ("partner_declined", "odds_changed", "game_started", "limit_exceeded", "self_excluded", "age", "timeout", "provider_error")
        b.update(state="failed", reason=a.get("reason") if a.get("reason") in known else "other", odds=a.get("odds"), refund_due=True)
        s.p.cloud.event(b["m"], "BetFailed", {"request_id": i, "reason": b["reason"], "refund_due": True}, now=t)
        if not b["slip"] and b["method"] == "cash": s.give_back(b["m"], i, b["counter"], b["staff"], t)      # the customer is still at the counter: the drawer is right again at once

    def _said(s, i):
        b = s.bets[i]; return {"bet": i, "state": b["state"], "stake": b["stake"], **({"ticket": b["ticket"], "possible_win": b["possible_win"]} if b["ticket"] else {}), **({"reason": b["reason"], "odds": b["odds"]} if b["reason"] else {})}

    def give_back(s, m, i, counter, staff, now=None):
        """The whole stake of a refused bet handed back, once."""
        b = s.bets[i]
        if b["m"] != m or not b["refund_due"]: raise ValueError("nothing_due")
        b["refund_due"] = False
        if b["method"] == "cash": s._cash(m, counter, -b["stake"], "stake_back", i, _now(now), staff)

    def tick(s, now=None):
        """Bets with no clear answer yet are asked about again with the same number; nothing is sent twice."""
        t = _now(now)
        for i, b in list(s.bets.items()):
            while b["state"] == "sent" and b["asked"] < len(ASK_AGAIN) and t >= b["asked_at"] + ASK_AGAIN[b["asked"]]: b["asked"] += 1; s._answer(i, s.operators[b["operator"]]["adapter"].happened(i), t)

    # ---- queued slips, taken without internet
    def slip(s, m, counter, staff, oid, kind, bet_type, picks, unit, method, key, age_ok, made_at, sizes=(), now=None):
        """A slip the counter took offline and sends now. It is only ever a request: accepted prints the ticket, refused returns the stake.
        `starts_in`: minutes to the first game when it was taken."""
        if (m, key) in s.keys: return s._said(s.keys[(m, key)])
        o, _ = s._at(m, oid, True); r, stake = o["terms"]["slips"], unit * B.lines(bet_type, [1] * len(picks), sizes)
        waiting = sum(b["stake"] for b in s.bets.values() if b["m"] == m and b["slip"] and b["state"] == "sent")
        no = "age" if not age_ok else "method" if method != "cash" else B.offline_slip(r["on"], kind, min(p["starts_in"] for p in picks), r["lead_min"], stake, r["slip_cap"], waiting, r["shop_cap"]); t = _now(now)
        i = s._keep(m, counter, staff, oid, kind, bet_type, picks, sizes, False, stake, method, key, None, True, made_at); s._cash(m, counter, stake, "stake", i, made_at, staff)
        if no != "ok": s._answer(i, {"state": "failed", "reason": "limit_exceeded" if no.endswith("cap") else "age" if no == "age" else "partner_declined"}, t)      # the cash was taken, so it is owed back in full
        elif any(p["starts_in"] * 60 <= t - made_at for p in picks): s._answer(i, {"state": "failed", "reason": "game_started"}, t)
        else: s._ask(i, t)
        return s._said(i)

    # ---- checking and paying a ticket
    def check(s, m, counter, code, now=None, copy=False):
        """What the counter says. Any operator this shop serves may know the ticket; a copy is never paid."""
        t = _now(now); till, best = s._till(m, counter), {"answer": "not_valid"}
        for oid, have in s.shops[m]["operators"].items():
            if have["status"] == "ended": continue
            tk = s.operators[oid]["adapter"].check(code)
            if tk.get("known"): best = {"operator": oid, "answer": B.check_answer(tk, int(t // DAY), have["shop_max"], till["cash"]), "payable": tk.get("payable", 0)}; break
        if copy and best["answer"] in ("pay", "refer", "short_of_cash"): best["answer"] = "not_valid"
        s.p.cloud.fact(m, "BetTicketChecked", {"ticket_ref": code if len(code) >= 3 else "unknown", "answer": best["answer"]}, now=t)
        n = s.scans[(m, code)] = s.scans.get((m, code), 0) + 1
        if n >= B.FLAGS["repeat_scans"]: s._flag(m, "repeat_scans", n, f"{code}:{_date(t)}", t)
        return {**best, "check": CK.result("ticket.bet", "scanned_again" if n >= B.FLAGS["repeat_scans"] and best["answer"] == "pay" else best["answer"])}

    def please_check(s, m):
        """Tickets of this shop that were scanned again and again: a person looks, and it is never an accusation."""
        return [{"ticket": ref.rsplit(":", 1)[0], "sign": f, "check": CK.result("ticket.bet", "scanned_again")} for x, f, ref in sorted(s.flags_said) if x == m and f == "repeat_scans"]

    def pay(s, m, counter, staff, code, second=None, now=None):
        """Lock with the operator first, then cash. `second`: (person, role), someone other than the person serving, from the owner's amount up."""
        t = _now(now); c = s.check(m, counter, code, t)
        if c["answer"] != "pay": return {"refused": c["answer"]}
        if B.two_person_needed(c["payable"], s.shops[m]["owner_amount"]) and (not second or second[0] == staff or second[1] not in MANAGERS): return {"refused": "second_person"}
        return s._pay_locked(m, counter, staff, code, c["operator"], lambda op: op.lock_payout(code, m), second, t)

    def _pay_locked(s, m, counter, staff, code, oid, lock, second, t):
        s.p.cloud.fact(m, "BetPayoutLockAsked", {"ticket_ref": code, "operator_id": oid}, now=t); a = lock(s.operators[oid]["adapter"]); cur = s.p.c.profile(m)["currency"]
        if not B.may_hand_over_cash(a["state"]):
            why = a.get("reason") if a.get("reason") in ("already_paid", "not_payable", "timeout") else "other"; s.p.cloud.event(m, "BetPayoutLockFailed", {"ticket_ref": code, "reason": why}, now=t)
            return {"refused": a.get("reason", why), **({"amount": a["amount"]} if "amount" in a else {})}
        s.p.cloud.event(m, "BetPayoutLocked", {"ticket_ref": code, "payable": a["payable"], "currency": cur}, now=t)
        s._cash(m, counter, -a["payable"], "payout", code, t, staff); s.p.cloud.fact(m, "BetPaidOut", {"ticket_ref": code, "paid": a["payable"], "currency": cur, "from": "shop_cash"}, now=t)
        s.moves[m][-1]["operator"] = oid; s._till(m, counter)["paid"].append(a["payable"]); s._watch(m, counter, oid, t); b = s.bets.get(s.tickets.get(code))
        if b: b["paid"] = a["payable"]
        return {"paid": a["payable"], "second": second[0] if second else None}

    def early(s, m, code):
        """The operator's offer to pay a ticket still in play, shown only when the customer asks; never suggested, never on a screen by itself."""
        for oid, have in s.shops[m]["operators"].items():
            n = None if have["status"] == "ended" else s.operators[oid]["adapter"].early(code)
            if n is not None: return {"operator": oid, "amount": n}
        return None

    def pay_early(s, m, counter, staff, code, amount, second=None, now=None):
        """The customer said yes to exactly this amount. If the operator's offer moved meanwhile, the new one is shown and nothing is paid."""
        t = _now(now); o = s.early(m, code); till = s._till(m, counter)
        if not o: return {"refused": "not_payable"}
        if amount > s.shops[m]["operators"][o["operator"]]["shop_max"]: return {"refused": "refer"}
        if amount > till["cash"]: return {"refused": "short_of_cash"}
        if B.two_person_needed(amount, s.shops[m]["owner_amount"]) and (not second or second[0] == staff or second[1] not in MANAGERS): return {"refused": "second_person"}
        return s._pay_locked(m, counter, staff, code, o["operator"], lambda op: op.take_early(code, m, amount), second, t)

    def refer(s, m, counter, staff, code, way, evidence_ref, now=None):
        """A win above the shop's limit, or above its cash: the operator's head office checks and pays. The photos went to the operator alone."""
        t = _now(now); c = s.check(m, counter, code, t)
        if c["answer"] not in ("refer", "short_of_cash"): return {"refused": c["answer"]}
        if way not in B.REG["payout_ways"]: raise ValueError("way")
        a = s.operators[c["operator"]]["adapter"].refer(code, m, evidence_ref)
        if a["state"] != "sent": return {"refused": a["reason"]}
        i = uuid7(); s.referrals[i] = {"id": i, "m": m, "ticket": code, "operator": c["operator"], "way": way, "step": "referred", "staff": staff, "payable": c["payable"]}
        s.p.cloud.fact(m, "BetReferred", {"referral_id": i, "ticket_ref": code, "operator_id": c["operator"], "way": way, "evidence_ref": evidence_ref}, now=t); return {"referral": i}

    def referral_answer(s, i, step, now=None):
        """Cloud only: the operator's head office moved it one step, or refused it. A repeat changes nothing and a step is never skipped."""
        r = s.referrals[i]
        if r["step"] in ("paid", "refused") or step == r["step"]: return r["step"]
        if step != "refused" and B.refer_next(r["step"]) != step: raise ValueError("step")
        r["step"] = step; s.p.cloud.event(r["m"], "BetReferralAnswered", {"referral_id": i, "step": step}, now=now); return step

    def cancel(s, m, counter, staff, code, manager, now=None):
        """Within the operator's minutes, before any game started, with a manager who is not serving; the stake goes back whole."""
        t = _now(now); b = s.bets.get(s.tickets.get(code))
        if not b or b["m"] != m: return {"refused": "not_valid"}
        r = s.operators[b["operator"]]["terms"]["cancel"]; ok = bool(manager) and manager[1] in MANAGERS and manager[0] != staff
        no = B.cancel_check(True, r["on"], any(p.get("started") for p in b["picks"]) or b["state"] != "confirmed" or b["paid"] is not None, ok, int(t - b["at"]) // 60, r["minutes"])
        if no != "ok": return {"refused": no}
        s.p.cloud.fact(m, "BetCancelAsked", {"ticket_ref": code, "manager_approved": True}, now=t); a = s.operators[b["operator"]]["adapter"].cancel(code, m)
        if a["state"] != "confirmed": return {"refused": "partner_declined"}
        b["state"] = "cancelled"; s.p.cloud.event(m, "BetCancelled", {"ticket_ref": code, "refund": a["refund"], "currency": b["currency"]}, now=t)
        if b["method"] == "cash": s._cash(m, counter, -a["refund"], "cancelled", b["id"], t, staff)
        n = sum(1 for x in s.bets.values() if x["m"] == m and x["state"] == "cancelled" and _date(x["at"]) == _date(t))
        if n >= B.FLAGS["repeat_scans"]: s._flag(m, "cash_churn", n, _date(t), t)
        return {"refund": a["refund"]}

    # ---- please check
    def _flag(s, m, flag, n, ref, t):
        if (m, flag, ref) in s.flags_said: return
        s.flags_said.add((m, flag, ref)); s.p.cloud.event(m, "BetFlagRaised", {"flag": flag, "count": n}, now=t)

    def _watch(s, m, counter, oid, t):
        till, o, day = s._till(m, counter), s.operators[oid], _date(t)
        if "many_big_payouts" in B.flags({}, till["paid"], s.shops[m]["operators"][oid]["shop_max"]): s._flag(m, "many_big_payouts", len(till["paid"]), f"{counter}:{int(till['at'])}", t)
        at = o["terms"].get("report_at")
        if at:
            near = [-v["amount"] if v["amount"] < 0 else v["amount"] for v in s.moves[m] if v["why"] == "stake" and _date(v["at"]) == day]
            if B.splitting(near, at): s._flag(m, "stake_splitting", len(near), day, t)

    # ---- disputes, statements and the books
    def dispute(s, m, code, now=None):
        i = uuid7(); s.disputes[i] = {"id": i, "m": m, "ticket": code, "outcome": None}; s.p.cloud.fact(m, "BetDisputeOpened", {"dispute_id": i, "ticket_ref": code}, now=now); return i

    def dispute_answer(s, i, outcome, now=None):
        d = s.disputes[i]
        if d["outcome"]: return d["outcome"]
        if outcome not in ("upheld", "refused"): raise ValueError("outcome")
        d["outcome"] = outcome; s.p.cloud.event(d["m"], "BetDisputeAnswered", {"dispute_id": i, "outcome": outcome}, now=now); return outcome

    def own_figures(s, m, oid, since, until):
        """What the shop itself recorded with one operator: stakes taken, less those given back, and payouts from its drawer."""
        mine = {i for i, b in s.bets.items() if b["operator"] == oid}; rows = [v for v in s.moves[m] if since <= v["at"] < until]
        return {"stakes": sum(v["amount"] for v in rows if v["why"] in ("stake", "stake_back", "cancelled") and v["ref"] in mine), "payouts": -sum(v["amount"] for v in rows if v["why"] == "payout" and v.get("operator") == oid)}

    def statement(s, m, oid, since, until, stakes, payouts, commission, ref, now=None):
        """Cloud only: the operator's statement for a period, once. The shop's own records are compared; every difference is said, none is hidden."""
        have = next((x for x in s.statements if x["ref"] == (oid, m, ref)), None)
        if have: return have
        t = _now(now); own, i, net = s.own_figures(m, oid, since, until), uuid7(), B.settlement(stakes, payouts, commission); cur = s.p.c.profile(m)["currency"]
        x = {"id": i, "ref": (oid, m, ref), "m": m, "operator": oid, "stakes": stakes, "payouts": payouts, "commission": commission, "net": net, "differences": {k: v - own[k] for k, v in (("stakes", stakes), ("payouts", payouts)) if v != own[k]}, "end": _date(until - 1)}
        s.statements.append(x); s.p.cloud.event(m, "BetSettlementRecorded", {"statement_id": i, "operator_id": oid, "period_end": x["end"], "stakes": stakes, "payouts": payouts, "commission": commission, "net": net, "currency": cur}, now=t); return x

    def to_books(s, m, sid):
        """The settlement in LynkAcc, once: the cash the shop holds for the operator, its commission earned, and what is owed either way."""
        x = next(x for x in s.statements if x["id"] == sid and x["m"] == m)
        if x.get("journal"): return x["journal"]
        side = lambda a, n: (a, n, 0) if n > 0 else (a, 0, -n); lines = [l for l in (side("1000", x["stakes"] - x["payouts"]), side("4100", -x["commission"]), side("2000", -x["net"])) if l[1] or l[2]]
        if lines: x["journal"] = s.p.books._post_journal(m, "betting", lines, "lynkbet") or sid
        return x.get("journal")

    # ---- the owner, head office, the regulator and an inspector
    def report(s, m, since, until, now=None):
        """The shop's own figures for a period, as far back as its plan keeps them (nothing is deleted before the law's own time)."""
        months = s.p.billing.entitlement(m, "lynkbet").get("history_months", 1); since = max(since, _now(now) - months * 31 * DAY); rows = [b for b in s.bets.values() if b["m"] == m and since <= b["at"] < until]; good = [b for b in rows if b["state"] == "confirmed"]
        paid = -sum(v["amount"] for v in s.moves[m] if v["why"] == "payout" and since <= v["at"] < until); st = sum(b["stake"] for b in good)
        return {"bets": len(good), "stakes": st, "payouts": paid, "kept_for_operators": st - paid, "refused": sum(b["state"] == "failed" for b in rows), "cancelled": sum(b["state"] == "cancelled" for b in rows), "waiting": sum(b["state"] == "sent" for b in rows)}

    def set_head(s, head, shops):
        if not s.p.billing.entitlement(head, "lynkbet").get("head_office"): raise PermissionError("plan")
        s.heads[head] = tuple(shops)

    def moved_in(s, head):
        """The shops a network brought from its old system. Each still opens by itself, and only its operator approves it."""
        from services.improvements import Table
        return (Table(s.p.c.store.db, "movein_betting_shops").get(head) or {"items": []})["items"]

    def head_office(s, head, since, until, now=None):
        """A network's shops side by side: figures only, never a customer or a ticket."""
        return {m: s.report(m, since, until, now) for m in s.heads[head]}

    def export(s, m, since, until):
        """The rows a regulator asks for: every bet with its time, kind, stake, state and payout, and never who placed it."""
        if not s.p.billing.entitlement(m, "lynkbet").get("regulator_exports"): raise PermissionError("plan")
        return [{"time": b["at"], "operator_licence": s.operators[b["operator"]]["licence"], "ticket": b["ticket"], "kind": b["kind"], "type": b["type"], "stake": b["stake"], "currency": b["currency"], "state": b["state"], "paid": b["paid"], "offline": b["slip"]} for b in s.bets.values() if b["m"] == m and since <= b["at"] < until]

    def let_inspector_in(s, m, by_role, hours, now=None):
        """A read-only view for an inspector, for at most a day; every look is written down."""
        if by_role not in MANAGERS or not 1 <= hours <= 24: raise PermissionError("owner or manager, at most a day")
        if not s.p.billing.entitlement(m, "lynkbet").get("inspector_view"): raise PermissionError("plan")
        code = secrets.token_urlsafe(18); s.inspectors[_digest(code)] = {"m": m, "until": _now(now) + hours * 3600, "looks": 0}; return code

    def inspect(s, code, since, until, now=None):
        x = s.inspectors.get(_digest(code))
        if not x or _now(now) >= x["until"]: raise PermissionError("ended")
        x["looks"] += 1; m = x["m"]; return {"licences": [s.operators[o]["licence"] for o, v in s.shops[m]["operators"].items() if v["status"] != "ended"], "age": s.shops[m]["age"], "figures": s.report(m, since, until, now)}

    # ---- the customer's side (section 7): their own tickets, never a bet
    def booking_code(s, picks, now=None):
        """Picks prepared at home. No account and no stake: it is only a list, and the odds of the moment apply at the counter."""
        if not 1 <= len(picks) <= 40: raise ValueError("picks")
        t = _now(now); code = "".join(secrets.choice("23456789ABCDEFGHJKMNPQRSTVWXYZ") for _ in range(8)); s.codes[_digest(code)] = {"picks": [{"game": p["game"], "pick": p["pick"]} for p in picks], "until": t + B.REG["booking_code"]["days"] * DAY}; return code

    def kiosk_ask(s, m, now=None):
        """A person starts at the shop's own betting kiosk: a number for ten minutes, never used by two people at once. Nothing about them is kept."""
        t = _now(now); s.shops[m]; k = s.kiosks.setdefault(m, {})
        for n in [n for n, x in k.items() if t >= x["until"]]: del k[n]
        if len(k) >= 500: raise ValueError("busy")
        while True:
            n = str(100 + secrets.randbelow(900))
            if n not in k: break
        k[n] = {"until": t + 600, "open": False}; return n

    def kiosk_open(s, m, number, staff, role, now=None):
        """Staff checked the person's age at the counter. Only then the kiosk shows games; it asks again after the register's minutes."""
        t = _now(now); x = s.kiosks.get(m, {}).get(str(number))
        if role not in (*MANAGERS, "cashier"): raise PermissionError("role")
        if not x or t >= x["until"]: raise ValueError("not_found")
        x["open"], x["until"] = True, t + B.REG["kiosk_reminder_minutes"] * 60; return x["until"]

    def kiosk_is_open(s, m, number, now=None):
        x = s.kiosks.get(m, {}).get(str(number)); return bool(x and x["open"] and _now(now) < x["until"])

    def shop_page(s, m):
        """The shop's public page: only once an operator approved the shop where betting is allowed; who it serves, never a game, an odd or an offer."""
        shop = s.shops[m]
        if not s.ready(shop["country"]): return None
        on = [s.operators[o] for o, v in shop["operators"].items() if v["status"] in ("approved", "paused")]
        return {"operators": [{"name": o["name"], "licence": o["licence"]} for o in on]} if on else None

    def open_code(s, code, now=None):
        x = s.codes.get(_digest("".join(ch for ch in str(code).upper() if ch.isalnum())))
        return list(x["picks"]) if x and _now(now) < x["until"] else None

    def keep_ticket(s, person, code, want_result=False):
        """An e-ticket in the person's own account, for an adult account only; the printed ticket and the operator stay the authority."""
        if s.tickets.get(code) is None: raise ValueError("not_valid")
        s.kept.setdefault(person, []); s.kept[person] = [c for c in s.kept[person] if c != code] + [code]; (s.wants.add if want_result else s.wants.discard)((person, code))

    def mine(s, person):
        out = []
        for code in reversed(s.kept.get(person, [])):
            b = s.bets[s.tickets[code]]; tk = s.operators[b["operator"]]["adapter"].check(code)
            out.append({"ticket": code, "operator": s.operators[b["operator"]]["name"], "at": b["at"], "stake": b["stake"], "currency": b["currency"], "possible_win": b["possible_win"], "result": "paid" if tk.get("paid") else tk.get("result"), "payable": tk.get("payable", 0), "expires": tk.get("expires")})
        return out

    def forget_ticket(s, person, code): s.kept[person] = [c for c in s.kept.get(person, []) if c != code]; s.wants.discard((person, code))

    def results(s, now=None):
        """Once a ticket is decided, the people who asked are told once: only the result, never an offer, odds or another game."""
        out = []
        for person, code in sorted(s.wants):
            b = s.bets[s.tickets[code]]; r = s.operators[b["operator"]]["adapter"].check(code).get("result")
            if r in ("won", "lost", "void"): out.append({"person": person, "ticket": code, "bet": b["id"], "result": r}); s.wants.discard((person, code))
        return out

    def safer(s, oid, customer, what, value):
        """A limit, a break of 1, 7 or 30 days, or self-exclusion, passed to the operator at once; LynkOmni keeps none of it. Never undone here."""
        if what not in ("limit", "break", "exclude") or what == "break" and value not in B.REG["safer_betting"]["time_out_days"]: raise ValueError("safer")
        s.operators[oid]["adapter"].safer(customer, what, value); return True
