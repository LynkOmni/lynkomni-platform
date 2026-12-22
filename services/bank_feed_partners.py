"""The bank feed partner (enterprise step 11, ERP-11C; catalog/gl.v1.json bank_feeds; providers/registry.v1.json bank_feeds).

A bank feed brings a business's statement lines in through an authorised account information provider, only while the business's
own consent at its bank is live. The business gives that consent on the bank's or the provider's own page: LynkOmni never sees
or keeps a bank password, and keeps only the provider's consent reference. Only the provider's answer, written by the cloud,
makes a consent live, renews it or ends it. The business pays the provider's fee, shown first or inside its plan (who_pays
user). Feeds stay "Coming to your country soon." until a provider is signed there; statement files work everywhere meanwhile.
The sandbox below and its TypeScript twin (ts/src/bankfeedlive.ts SandboxBankFeed) are used until then.

Rules every adapter keeps: a request carries only its own id and the country, never an account number in LynkOmni's logs; the
sandbox answers "pending" and never claims a consent; lines are handed over only for a consent reference the cloud holds.
"""


class BankFeed:
    def start(self, request_id, country):
        raise NotImplementedError

    def end(self, consent_ref):
        raise NotImplementedError

    def lines(self, consent_ref, since):
        raise NotImplementedError


class SandboxBankFeed(BankFeed):
    """SANDBOX: accepts a consent request and answers "pending"; hands over only the sample lines a test put in."""
    def __init__(self):
        self.sample = {}

    def start(self, request_id, country):
        if not (isinstance(request_id, str) and request_id):
            return {"ok": False, "reason": "request_needed"}
        if not (isinstance(country, str) and len(country) == 2 and country.isupper()):
            return {"ok": False, "reason": "country_needed"}
        return {"ok": True, "request_id": request_id, "state": "pending", "status": "sandbox"}

    def end(self, consent_ref):
        return {"ok": isinstance(consent_ref, str) and bool(consent_ref), "status": "sandbox"}

    def lines(self, consent_ref, since):
        return [dict(x) for x in self.sample.get(consent_ref, []) if x["date"] >= since]
