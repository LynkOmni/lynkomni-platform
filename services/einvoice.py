"""Government e-invoices (OFFICE UPDATE, master blueprint 66.3; section 4 step D2a), behind one interface.

Where a country requires invoices in a set digital format or sent through the tax office, LynkInv hands each issued invoice to
the confirmed tax-office connector or a certified e-invoice partner and shows the five states (queued, sent, accepted,
confirmed, failed). Only the network writes accepted, confirmed or failed; LynkOmni never claims an invoice was cleared before
the network answers. Until the partner is signed in a country (provider ledger e_invoice_network) the invoice still issues and
its e-invoice waits as queued, said plainly. Supplier e-invoices received go into Bills to pay.

SANDBOX: SandboxEInvoiceNetwork accepts a complete invoice and confirms it on the next poll; it refuses an invoice with no lines,
no seller tax number where one is needed, or a total that does not add up. It is for tests and the emulators only."""
import urllib.parse

from core import invoices as I, ubl

STATES = tuple(I.INV["e_invoice"]["states"])


class EInvoiceNetwork:
    """The interface every real e-invoice connector implements (one per country or certified partner)."""
    def submit(self, invoice):
        """Hand over an issued invoice; returns {"state": "sent", "ref"} or {"state": "failed", "reason"}."""
        raise NotImplementedError

    def poll(self, ref):
        """The network's answer for a sent invoice: {"state": accepted|confirmed|failed, "reason"?}."""
        raise NotImplementedError

    def receive(self):
        """Supplier e-invoices waiting for this entity, each a bill to pay."""
        raise NotImplementedError


class SandboxEInvoiceNetwork(EInvoiceNetwork):
    def __init__(self, needs_tax_number=False):
        self.needs_tax_number, self.sent, self.inbox, self._n = needs_tax_number, {}, [], 0

    def submit(self, invoice):
        if not invoice.get("lines"):
            return {"state": "failed", "reason": "no_lines"}
        if self.needs_tax_number and not invoice.get("seller_tax_number"):
            return {"state": "failed", "reason": "seller_tax_number_missing"}
        if sum(ln.get("total", 0) for ln in invoice["lines"]) != invoice.get("total_minor"):
            return {"state": "failed", "reason": "totals_do_not_add_up"}
        self._n += 1
        ref = f"sandbox-{self._n}"
        self.sent[ref] = "accepted"
        return {"state": "sent", "ref": ref}

    def poll(self, ref):
        if ref not in self.sent:
            return {"state": "failed", "reason": "unknown_ref"}
        state = self.sent[ref]
        self.sent[ref] = "confirmed"
        return {"state": state}

    def receive(self):
        out, self.inbox = self.inbox, []
        return out


class ConnectedEInvoiceNetwork(EInvoiceNetwork):
    """The connector for a certified network that takes the open UBL 2.1 format and turns it into each country's own
    (providers/connectors.v1.json avalara_einvoicing). Off until the ledger entry is signed for the country. `mandate` is the network's
    own name for the country's rule; `parties(doc)` reads the seller's and buyer's details from the vault at the moment of sending."""

    def __init__(self, connection, country, mandate, parties, seen=()):
        self.c, self.country, self.mandate, self.parties, self.seen, self.unread = connection, country, mandate, parties, set(seen), []

    def _ask(self, op, **params):
        try:
            r = self.c.run(op, **params)
        except OSError:
            return None                                                           # no line to the network: nothing is known
        return None if r["http"] >= 500 or r["http"] == 429 else r

    def _sent_before(self, number):
        """The network keeps no key of ours, so a lost answer is looked up before anything is sent a second time."""
        r = self._ask("find", number=urllib.parse.quote(number, safe=""))
        if r is None or r["state"] != "sent":
            return None, False
        mine = [d for d in r["answer"].get("value") or [] if d.get("documentNumber") == number and d.get("companyId") == self.c._key("company_id") and d.get("status") != "Error"]
        return (mine[0]["id"] if mine else None), True

    def submit(self, invoice):
        doc = {**invoice, **self.parties(invoice)}
        lacks = ubl.missing(doc)
        if lacks:
            return {"state": "failed", "reason": "missing_" + lacks[0]}
        if not ubl.adds_up(doc):
            return {"state": "failed", "reason": "totals_do_not_add_up"}
        ref, known = self._sent_before(doc["no"])
        if ref:
            return {"state": "sent", "ref": ref}
        r = self._ask("submit", key=doc["no"], data_format="ubl-invoice" if doc["kind"] == "invoice" else "ubl-creditnote", country=self.country, mandate=self.mandate, file=ubl.write(doc)) if known else None
        if r is None or (r["state"] == "sent" and not r["ref"]):
            return {"state": "queued", "reason": "no_answer"}                     # it waits; the next try looks it up first
        return {"state": "sent", "ref": r["ref"]} if r["state"] == "sent" else {"state": "failed", "reason": "refused_by_network"}

    def poll(self, ref):
        r = self._ask("look", ref=urllib.parse.quote(ref, safe=""))
        if r is None or r["state"] != "sent" or r["answer"].get("id") != ref:
            return {"state": "sent"}                                              # no answer changes nothing
        a = r["answer"]
        if a.get("status") == "Error":
            said = [e.get("message") for e in a.get("events") or [] if e.get("message")]
            return {"state": "failed", "reason": "refused_by_network", "said": said[-1] if said else ""}
        return {"state": {"Complete": "confirmed", "Pending": "accepted"}.get(a.get("status"), "sent"), **({"said": a["businessStatus"]} if a.get("businessStatus") else {})}

    def receive(self):
        """Supplier bills not handed over before. One that cannot be read exactly, or a credit note, is kept in `unread` with its reason
        for a person, never dropped."""
        out, skip, ids = [], 0, []
        while (r := self._ask("inbox", skip=skip)) and r["state"] == "sent" and skip < 10_000:
            page = r["answer"].get("value") or []
            ids += [d["id"] for d in page if d.get("companyId") == self.c._key("company_id") and d["id"] not in self.seen and d["id"] not in ids]
            skip += len(page)
            if len(page) < 100:
                break
        for i in ids:
            f = self._ask("file", ref=urllib.parse.quote(i, safe=""))
            if f is None or f["state"] != "sent":
                continue                                                          # asked for again the next time
            self.seen.add(i); got = ubl.read(f["answer"])
            if not got["ok"] or got["kind"] != "invoice":
                self.unread.append({"id": i, "why": got.get("why", "credit_note"), **({"number": got["number"], "supplier": got["supplier"]} if got["ok"] else {})})
            else:
                out.append({"id": i, **{k: v for k, v in got.items() if k not in ("ok", "kind")}})
        return out


def next_state(current, answer):
    """The shown state only moves forward along the five states; failed is final until a fix is sent again as a new submission."""
    order = {"queued": 0, "sent": 1, "accepted": 2, "confirmed": 3}
    new = answer.get("state")
    if new not in STATES or current in ("confirmed", "failed"):
        return current
    if new == "failed":
        return "failed"
    return new if order[new] > order.get(current, -1) else current
