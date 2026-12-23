"""The tax filing partner (enterprise step 11, ERP-12B; catalog/gl.v1.json tax_returns; providers/registry.v1.json tax_filing).

A tax return is prepared from the business's books, agreed with its tax accounts and reviewed by a second person before anything
leaves LynkOmni. A person then files it, only through the tax authority's own filing connection or a certified filing partner
signed for that country. Only the authority's answer, written by the cloud, moves a filed return on (accepted, confirmed with
its receipt, or failed with the reason). The business pays the filing fee, shown first or inside its plan (who_pays user).
Filing stays "Coming to your country soon." until a connection is signed there; meanwhile the business files the reviewed return
itself and may record the authority's reference, always shown as recorded by the business. The sandbox below and its TypeScript
twin (ts/src/taxreturnlive.ts SandboxTaxFiling) are used until then.

Rules every adapter keeps: a submission carries its own id and version, the country, the tax number, the period and the boxes as
whole minor units, never a float; the same id and version is taken once; the sandbox answers "pending" and never claims the
authority accepted anything.
"""


class TaxFiling:
    def submit(self, payload):
        raise NotImplementedError


class SandboxTaxFiling(TaxFiling):
    """SANDBOX: takes a return for the countries a test put in it and answers "pending"; it never accepts or confirms one."""
    def __init__(self, countries=()):
        self.countries = list(countries)
        self.got = []

    def submit(self, payload):
        need = ("id", "country", "number", "from", "to", "boxes")
        if not isinstance(payload, dict) or any(not payload.get(k) for k in need):
            return {"ok": False, "reason": "return_incomplete"}
        if payload["country"] not in self.countries:
            return {"ok": False, "reason": "country_not_signed"}
        if any(isinstance(b.get("amount"), bool) or not isinstance(b.get("amount"), int) for b in payload["boxes"]):
            return {"ok": False, "reason": "whole_minor_units_only"}
        if any(p["id"] == payload["id"] for p in self.got):
            return {"ok": False, "reason": "already_sent"}
        self.got.append(json_copy(payload))
        return {"ok": True, "id": payload["id"], "state": "pending", "status": "sandbox"}


def json_copy(value):
    import json
    return json.loads(json.dumps(value))
