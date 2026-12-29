"""Licensed betting operators behind the betting counter (BETTING UPDATE, owner 2026-11-24, master blueprint section 86).

"betting" needs a licensed betting operator per country, signed through the Partner Hub, and stays "Coming to your country soon."
until it is signed there and the lawyer has confirmed the country's law (providers/registry.v1.json). The operator's system
takes the bet, sets the odds, decides every result and amount, locks payouts and answers referrals; LynkOmni only carries the
request and writes the operator's answer from the cloud. Rules every adapter keeps:
- a bet or a payout is a fact only when the operator confirms it; a repeated answer changes nothing;
- a customer's ID and the photos of a big win go only to the operator, never into an event or LynkOmni's storage;
- amounts are whole minor units of the shop's currency; odds are whole thousandths (core/betting.py).
"""
from core import betting as B


class BettingOperator:
    """A licensed betting operator. Every answer is its own; {"state": "unknown"} means it has not said clearly yet and is asked again
    with the same request number, never sent a second time."""
    def games(self, country): raise NotImplementedError
    def place(self, shop_ref, selections, stake, currency, method, request_id=None, bet_type="multiple", sizes=(), customer=None, slip=False): raise NotImplementedError
    def happened(self, request_id): raise NotImplementedError
    def check(self, ticket_code): raise NotImplementedError
    def lock_payout(self, ticket_code, shop_ref): raise NotImplementedError
    def refer(self, ticket_code, shop_ref, evidence_ref): raise NotImplementedError
    def cancel(self, ticket_code, shop_ref): raise NotImplementedError
    def early(self, ticket_code):
        """What the operator pays now for a ticket still in play, or None when it offers nothing. Only its own figure, for this moment."""
        raise NotImplementedError
    def take_early(self, ticket_code, shop_ref, amount): raise NotImplementedError
    def safer(self, customer, what, value=None):
        """The customer's own limit, break or self-exclusion, kept by the operator; None for `value` reads it."""
        raise NotImplementedError


class SandboxBettingOperator(BettingOperator):
    """SANDBOX: a labelled sample operator with sample games and tickets; no real bet is taken and no money moves. `plan` says what the
    next bets answer: "confirmed" (the default), a refusal reason, "unknown", or {"odds": [...]} for odds that moved."""
    def __init__(self):
        self.tickets, self.answers, self.plan, self.calls, self.people = {}, {}, [], 0, {}
        self._n = 0

    def games(self, country):
        return [{"game": f"sample-{i}", "sample": True, "odds": {"home": 1850 + 50 * i, "draw": 3200, "away": 2100 + 100 * i}} for i in range(1, 6)]

    def place(self, shop_ref, selections, stake, currency, method, request_id=None, bet_type="multiple", sizes=(), customer=None, slip=False):
        if request_id in self.answers and request_id is not None: return dict(self.answers[request_id])      # the same request number is one bet
        self.calls += 1
        if not B.stake_method_ok(method):
            return {"state": "failed", "reason": "method_not_allowed"}
        if not selections:
            return {"state": "failed", "reason": "no_selection"}
        who = self.people.get(customer) or {}
        said = "self_excluded" if who.get("excluded") or who.get("break_until") else "limit_exceeded" if who.get("left") is not None and stake > who["left"] else self.plan.pop(0) if self.plan else "confirmed"
        if isinstance(said, dict): return {"state": "failed", "reason": "odds_changed", "odds": list(said["odds"])}
        if said == "unknown": self.answers[request_id] = {"state": "unknown"}; self._late = getattr(self, "_late", {}); self._late[request_id] = (selections, stake, currency, bet_type, sizes); return {"state": "unknown"}
        a = self._take(selections, stake, currency, bet_type, sizes) if said == "confirmed" else {"state": "failed", "reason": said}
        if said == "confirmed" and who.get("left") is not None: who["left"] -= stake
        if request_id is not None: self.answers[request_id] = a
        return dict(a)

    def _take(self, selections, stake, currency, bet_type="multiple", sizes=()):
        self._n += 1
        code, odds = f"SAMPLE{self._n:08d}", [s["odds"] for s in selections]
        win = B.system_win(stake // B.lines("system", [1] * len(odds), sizes), odds, sizes) if bet_type == "system" else sum(B.possible_win(stake // len(odds), [o]) for o in odds) if bet_type == "single" and len(odds) > 1 else B.possible_win(stake, odds)
        self.tickets[code] = {"known": True, "result": "pending", "paid": False, "payable": 0, "possible_win": win, "stake": stake, "expires": 10 ** 6, "sample": True}
        return {"state": "confirmed", "ticket_code": code, "possible_win": win, "currency": currency, "sample": True}

    def happened(self, request_id): return dict(self.answers.get(request_id, {"state": "failed", "reason": "timeout"}))

    def answer_late(self, request_id, yes):
        """Sandbox only: the clear answer to a bet it answered "unknown"."""
        self.answers[request_id] = self._take(*self._late[request_id]) if yes else {"state": "failed", "reason": "timeout"}

    def settle(self, ticket_code, result, payable=None, expires=None):
        """Sandbox only: what the operator's system does when the games end."""
        t = self.tickets[ticket_code]
        t["result"] = result
        t["payable"] = payable if payable is not None else t["possible_win"] if result == "won" else t["stake"] if result == "void" else 0
        if expires is not None: t["expires"] = expires
        return t

    def check(self, ticket_code):
        return dict(self.tickets.get(ticket_code, {"known": False}))

    def lock_payout(self, ticket_code, shop_ref):
        t = self.tickets.get(ticket_code)
        if t and t["paid"]: return {"state": "failed", "reason": "already_paid"}
        if not t or t["result"] not in ("won", "void"):
            return {"state": "failed", "reason": "not_payable"}
        t["paid"] = True                                  # locked once: a second lock, a copy included, fails
        return {"state": "confirmed", "payable": t["payable"]}

    def refer(self, ticket_code, shop_ref, evidence_ref):
        if not evidence_ref:
            return {"state": "failed", "reason": "photos_missing"}               # the photos went to the operator, which gave this reference
        return {"state": "sent", "step": "referred"}

    def cancel(self, ticket_code, shop_ref):
        t = self.tickets.get(ticket_code)
        if not t or t["paid"] or t["result"] != "pending": return {"state": "failed", "reason": "not_open"}
        t.update(paid=True, result="cancelled"); return {"state": "confirmed", "refund": t["stake"]}

    def offer_early(self, ticket_code, amount):
        """Sandbox only: the operator's offer of the moment (None ends it)."""
        self.tickets[ticket_code]["early"] = amount

    def early(self, ticket_code):
        t = self.tickets.get(ticket_code); return t.get("early") if t and not t["paid"] and t["result"] == "pending" else None

    def take_early(self, ticket_code, shop_ref, amount):
        now = self.early(ticket_code)
        if now is None: return {"state": "failed", "reason": "not_payable"}
        if now != amount: return {"state": "failed", "reason": "changed", "amount": now}
        t = self.tickets[ticket_code]; t.update(paid=True, payable=amount); return {"state": "confirmed", "payable": amount}

    def safer(self, customer, what, value=None):
        p = self.people.setdefault(customer, {})
        if value is not None: p[{"limit": "left", "break": "break_until", "exclude": "excluded"}[what]] = value
        return dict(p)
