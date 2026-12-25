"""The providers behind Pay a provider (PAY A PROVIDER UPDATE, blueprint 85; build section 9): one interface for every service of
catalog/essential.v1.json, with a sandbox. Real ones come through the Partner Hub on the ready-made connectors of
providers/connectors.v1.json; until one is signed for a country the service says "Coming to your country soon.".

Rules every adapter keeps: LynkOmni's own purchase number goes with every request, so the same purchase is never delivered twice; an
answer that is not clear is "unknown", never a guess; a holder's name comes back already shortened by the provider and is only shown."""


class EssentialProvider:
    def offers(self, service, country):
        """The provider's real offers: [{"id", "amount", "currency", "name", "size"?, "days"?}]; [] where the person types the amount."""
        raise NotImplementedError

    def rule(self, service):
        """What a right detail looks like here: {"lengths", "digits", "check", "least", "most"}; amounts in the provider's currency."""
        raise NotImplementedError

    def check(self, service, detail):
        """{"ok", "holder"?, "due"?, "due_day"?, "why"?}: the provider's own answer about this number, meter or account."""
        raise NotImplementedError

    def buy(self, purchase_id, service, offer, detail, amount, currency):
        """{"state": "delivered" | "failed" | "unknown", "result"?, "commission"?, "why"?}."""
        raise NotImplementedError

    def happened(self, purchase_id):
        """The same answer for a purchase asked for before; "failed" when the provider never received it."""
        raise NotImplementedError


class SandboxEssential(EssentialProvider):
    """SANDBOX: invented offers and answers. `plan` says what the next purchases do: "delivered" (the default), "failed" or "unknown"."""
    def __init__(self, offers=None, rules=None, holders=None, due=None, currency="USD", commission_bps=0):
        self._offers, self._rules, self._holders, self._due = offers or {}, rules or {}, holders or {}, due or {}
        self.currency, self.commission_bps, self.plan, self.asked, self.calls = currency, commission_bps, [], {}, 0

    def offers(self, service, country): return [dict(o) for o in self._offers.get(service, [])]
    def rule(self, service): return dict(self._rules.get(service, {}))

    def check(self, service, detail):
        if detail in self._due: return {"ok": True, "holder": self._holders.get(detail), "due": self._due[detail][0], "due_day": self._due[detail][1]}
        return {"ok": True, "holder": self._holders[detail]} if detail in self._holders else {"ok": not self._holders, "holder": None, **({} if not self._holders else {"why": "not_known"})}

    def buy(self, purchase_id, service, offer, detail, amount, currency):
        self.calls += 1
        if purchase_id in self.asked: return dict(self.asked[purchase_id])                  # the same purchase number is one purchase
        state = self.plan.pop(0) if self.plan else "delivered"
        a = {"state": state, **({"result": {"kind": "token", "text": f"{purchase_id[:4]}-SAMPLE"}, "commission": amount * self.commission_bps // 10000} if state == "delivered" else {"why": "sample"} if state == "failed" else {})}
        self.asked[purchase_id] = a; return dict(a)

    def happened(self, purchase_id): return dict(self.asked.get(purchase_id, {"state": "failed", "why": "never_received"}))
    def settle(self, purchase_id, state):
        """The sandbox's own later news about a purchase it answered "unknown"."""
        self.asked[purchase_id] = {"state": state, **({"result": {"kind": "token", "text": f"{purchase_id[:4]}-SAMPLE"}, "commission": 0} if state == "delivered" else {"why": "sample"})}
