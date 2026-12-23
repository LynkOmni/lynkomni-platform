"""The document reading partner (enterprise step 11, ERP-02B; catalog/p2p.v1.json bills_in; providers/registry.v1.json
document_reading).

A photo or PDF of a supplier's paper bill is read into suggested fields (supplier, number, date, currency, amounts), each with how
sure the reader is. It is only ever a suggestion: a person checks and confirms every bill, and nothing reaches the books before
that. The reader keeps no copy of the file and trains on nothing. The business pays the reader's fee, shown first or inside its
plan (who_pays user). Reading stays "Coming to your country soon." until a partner is signed there; typing a bill by hand and
importing a file work everywhere meanwhile. The sandbox below and its TypeScript twin (ts/src/billsinlive.ts SandboxDocReader)
are used until then.

Rules every adapter keeps: amounts come back as whole minor units, never floats; a field the reader could not read is left out,
never guessed; how sure it is comes back in basis points (0 to 10000) for each field it gives.
"""
import hashlib


class DocReader:
    def read(self, data):
        raise NotImplementedError


class SandboxDocReader(DocReader):
    """SANDBOX: gives back only what a test or the labelled sample put in for that exact file; any other file is unreadable."""
    def __init__(self):
        self.answers = {}

    def put(self, data, fields, sure):
        self.answers[hashlib.sha256(bytes(data)).hexdigest()] = {"fields": dict(fields), "sure": dict(sure)}

    def read(self, data):
        got = self.answers.get(hashlib.sha256(bytes(data)).hexdigest())
        if not got:
            return {"ok": False, "reason": "unreadable"}
        for k, v in got["fields"].items():
            if k in ("net", "total", "tax_bp") and not (isinstance(v, int) and not isinstance(v, bool)):
                return {"ok": False, "reason": "amount_not_whole"}
        for k, v in got["sure"].items():
            if not (isinstance(v, int) and 0 <= v <= 10000):
                return {"ok": False, "reason": "sure_out_of_range"}
        return {"ok": True, "fields": dict(got["fields"]), "sure": dict(got["sure"]), "status": "sandbox"}
