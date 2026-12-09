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
