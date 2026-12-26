"""The supplier screening partner (enterprise step 4c; catalog/sourcing.v1.json screening; providers/registry.v1.json
supplier_screening).

When a supplier registers, LynkStock asks a screening partner to check the business against sanctions and watch lists. LynkOmni
never decides a match itself: the partner's answer ("clear" or "possible_match") is written by the cloud alone, and a possible
match waits for an owner's review with a reason. It is never an accusation. The business that asks pays the partner's fee,
shown first (who_pays user). The check stays "Coming to your country soon." until a partner is signed there; meanwhile the
sandbox below and its TypeScript twin (ts/src/sourcelive.ts SandboxScreening) are used.

Rules every adapter keeps: the request carries only its own id, the country and the registration's fingerprint (never a name,
tax number or contact in LynkOmni's logs); the sandbox answers "pending" and never claims a result.
"""


class SupplierScreening:
    def start(self, request_id, country, fingerprint):
        raise NotImplementedError


class SandboxSupplierScreening(SupplierScreening):
    """SANDBOX: accepts the request and answers "pending"; the partner's answer is written by the cloud alone."""
    def start(self, request_id, country, fingerprint):
        if not (isinstance(request_id, str) and request_id and isinstance(fingerprint, str) and fingerprint):
            return {"ok": False, "reason": "request_needed"}
        if not (isinstance(country, str) and len(country) == 2 and country.isupper()):
            return {"ok": False, "reason": "country_needed"}
        return {"ok": True, "request_id": request_id, "state": "pending", "status": "sandbox"}


class ListScreening(SupplierScreening):
    """The connector for a screening list that answers at once (providers/connectors.v1.json opensanctions): off until its ledger entry is
    signed for the country. name_of gives the registered name from the vault for this one call; neither the name nor the list's own entries
    are kept, only "clear" or "possible_match", which the cloud then writes. A match is never decided here."""
    def __init__(self, connection, name_of):
        self.c, self.name_of, self.answers = connection, name_of, {}

    def start(self, request_id, country, fingerprint):
        first = SandboxSupplierScreening().start(request_id, country, fingerprint)
        if not first["ok"]:
            return first
        name = self.name_of(fingerprint)
        if not name:
            return {"ok": False, "reason": "request_needed"}
        r = self.c.run("check", key=request_id, name=name, country=country)
        if r["state"] != "sent" or not isinstance(r.get("answer"), list):
            return {"ok": False, "reason": "partner_down"}                       # no answer is never "clear"
        self.answers[request_id] = "possible_match" if any(x.get("match") for x in r["answer"]) else "clear"
        return {"ok": True, "request_id": request_id, "state": "pending"}

    def answer(self, request_id):
        """What the list said, once, for the cloud to write; None when nothing was asked."""
        return self.answers.pop(request_id, None)
