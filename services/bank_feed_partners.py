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
import datetime
import json
from pathlib import Path

from providers.connect import minor_exact

MOST_DAYS = json.loads((Path(__file__).resolve().parents[1] / "catalog" / "gl.v1.json").read_text(encoding="utf-8"))["bank_feeds"]["max_days"]
PAGES = 40                                                          # 500 lines a page: a month of a very large shop, never an endless loop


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


class ConnectedBankFeed(BankFeed):
    """The connector for a provider with its own consent page (providers/connectors.v1.json plaid): off until its ledger entry is signed for
    the country. `keys` is the secret store: the provider's long-lived access key goes straight into it and is in no answer, record or log.
    One consent reference is "item/account", because one visit to the bank may show several accounts and a feed is for one of them."""
    def __init__(self, connection, keys, today=lambda: datetime.date.today().isoformat()):
        self.c, self.keys, self.today, self.pages = connection, keys, today, {}

    @staticmethod
    def _place(item):
        return f"bank_feeds/consent/{item}"

    def start(self, request_id, country, language="en"):
        first = SandboxBankFeed().start(request_id, country)
        if not first["ok"]:
            return first
        r = self.c.run("order", key=request_id, country=country, language=language)
        if r["state"] != "sent" or not r.get("answer"):
            return {"ok": False, "reason": "partner_down"}
        self.pages[request_id] = r["ref"]
        return {"ok": True, "request_id": request_id, "state": "pending", "page": r["answer"]}      # the person consents there, never here

    def accounts(self, request_id):
        """After the person came back: the accounts they allowed, for them to choose one, with the consent's own last day. None while nobody
        has finished. Each has its reference, the bank's name for it, its last digits and its currency."""
        if request_id not in self.pages:
            return None
        r = self.c.run("consented", key=request_id, ref=self.pages[request_id])
        tokens = [x["public_token"] for s in r.get("answer") or [] for x in (s.get("results") or {}).get("item_add_results") or [] if x.get("public_token")]
        if not tokens:
            return None
        out, last = [], (datetime.date.fromisoformat(self.today()) + datetime.timedelta(days=MOST_DAYS)).isoformat()
        for token in tokens:
            got = self.c.run("token", key=request_id, public_token=token)
            if got["state"] != "sent" or not got["ref"]:
                continue
            self.keys.put(self._place(got["ref"]), got["answer"]["access_token"])
            seen = self.c.run("accounts", key=request_id, access_token=self.keys.get(self._place(got["ref"])))
            data = seen.get("answer") or {}; ends = ((data.get("item") or {}).get("consent_expiration_time") or last)[:10]
            out += [{"ref": f"{got['ref']}/{a['account_id']}", "name": a.get("name") or "", "last": a.get("mask") or "", "currency": (a.get("balances") or {}).get("iso_currency_code"),
                     "until": min(ends, last)} for a in data.get("accounts") or []]
        del self.pages[request_id]
        return out

    def end(self, consent_ref):
        """Ends it at the provider, then forgets the key. When the provider does not answer the key stays, so it can be asked again."""
        item = (consent_ref or "").split("/")[0]
        if not self.keys.has(self._place(item)):
            return {"ok": False, "reason": "consent_needed"}
        if self.c.run("end", key=item, access_token=self.keys.get(self._place(item)))["state"] != "sent":
            return {"ok": False, "reason": "partner_down"}
        self.keys.drop(self._place(item))
        return {"ok": True}

    def lines(self, consent_ref, since):
        """Settled lines only, oldest first; money in is above nothing. A line whose amount is not exactly whole minor units, or in no known
        currency, comes with amount None: the books hold it back for a person. None (not an empty list) when a page did not arrive, so that no
        day is taken for read when it was not."""
        item, _, account = (consent_ref or "").partition("/")
        if not account or not self.keys.has(self._place(item)):
            return None
        got, offset = [], 0
        for _ in range(PAGES):
            r = self.c.run("lines", key=f"{item}:{offset}", access_token=self.keys.get(self._place(item)), account=account, since=since, until=self.today(), offset=offset)
            if r["state"] != "sent":
                return None
            page = r["answer"].get("transactions") or []; got += page; offset += len(page)
            if not page or offset >= r["answer"].get("total_transactions", 0):
                break
        else:
            return None
        out = {}
        for x in got:
            if x.get("pending") or x.get("account_id") != account:
                continue
            n = minor_exact(x.get("amount"), x.get("iso_currency_code"))            # this provider writes money out above nothing
            out[x["transaction_id"]] = {"id": x["transaction_id"], "date": x["date"], "amount": None if n is None else -n, "ref": ((x.get("payment_meta") or {}).get("reference_number") or "").strip(),
                                        "desc": (x.get("original_description") or x.get("merchant_name") or x.get("name") or "").strip(), "currency": x.get("iso_currency_code")}
        return sorted((x for x in out.values() if x["date"] >= since), key=lambda x: (x["date"], x["id"]))
