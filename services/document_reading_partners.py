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
import base64
import datetime
import hashlib
import re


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


MONTHS = {m: i for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1)}


def amount_on_paper(text, currency):
    """Whole minor units from a printed amount ('$1,234.50', '1.234,50 EUR'), or None when it can be read in two ways or not exactly."""
    from core.money import CURRENCIES
    d = CURRENCIES.get(currency)
    t = re.sub(r"[\s\u00a0\u202f'\u2019]", "", text or ""); m = re.fullmatch(r"[^\d.,()-]*(-?)[^\d.,()-]*(\d[\d.,]*?)[.,]?-?[^\d.,()-]*\.?", t)
    if d is None or not m or m[1] or t.startswith("(") or t.endswith("-"):
        return None                                                              # a sum below nothing is a credit note: a person looks at it
    n, marks = m[2], re.findall(r"[.,]", m[2])
    if not marks:
        return int(n) * 10 ** d
    last = marks[-1]; head, tail = n.rsplit(last, 1)
    if len(set(marks)) == 2:
        point = marks.count(last) == 1                                           # the last of two kinds is the decimal mark
    elif len(marks) > 1:
        point = False                                                            # the same mark twice only groups thousands
    elif len(tail) == 3:
        if d == 3:
            return None                                                          # 1.234 dinars: one and a bit, or a thousand
        point = False
    else:
        point = True
    groups = re.split(r"[.,]", head if point else n)
    if len(groups) > 1 and not (1 <= len(groups[0]) <= 3 and all(len(g) == 3 for g in groups[1:])):
        return None
    if not point:
        return int("".join(groups)) * 10 ** d
    part = tail.rstrip("0")
    return None if len(part) > d or not tail else int("".join(groups)) * 10 ** d + int(part.ljust(d, "0") or 0)


def day_on_paper(text):
    """'2026-12-29' from a printed date, or None when day and month could be swapped (03/04/2026) or it is no real day."""
    t = (text or "").strip().lower(); y = m = d = None
    if a := re.fullmatch(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", t):
        y, m, d = map(int, a.groups())
    elif a := re.fullmatch(r"(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})", t):
        p, q, y = map(int, a.groups())
        if p <= 12 and q <= 12 and p != q:
            return None
        d, m = (p, q) if q <= 12 else (q, p)
    elif a := re.fullmatch(r"(\d{1,2})(?:st|nd|rd|th)?[-/. ]+([a-z]{3,9})\.?,?[-/. ]+(\d{4})", t):
        d, m, y = int(a[1]), MONTHS.get(a[2][:3]), int(a[3])
    elif a := re.fullmatch(r"([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})", t):
        d, m, y = int(a[2]), MONTHS.get(a[1][:3]), int(a[3])
    try:
        return datetime.date(y, m, d).isoformat()
    except (TypeError, ValueError):
        return None


class ConnectedDocReader(DocReader):
    """The connector for a reader that answers at once (providers/connectors.v1.json aws_textract): off until its ledger entry is signed for
    the country. The file is sent once and kept nowhere here. A value that can be read in two ways is left out, never guessed."""
    KINDS = {"VENDOR_NAME": "supplier", "INVOICE_RECEIPT_ID": "number", "INVOICE_RECEIPT_DATE": "date", "SUBTOTAL": "net", "TAX": "tax", "TOTAL": "total"}
    MOST, TYPES = 5_000_000, (b"\x89PNG", b"\xff\xd8\xff", b"%PDF")               # what it takes in one call; a WebP photo is turned into JPEG before

    def __init__(self, connection):
        self.c = connection

    def read(self, data):
        data = bytes(data)
        if len(data) > self.MOST or not data.startswith(self.TYPES):
            return {"ok": False, "reason": "file_not_taken"}
        r = self.c.run("read", key=hashlib.sha256(data).hexdigest(), file=base64.b64encode(data).decode())
        if r["state"] != "sent":
            return {"ok": False, "reason": "unreadable" if r["http"] == 400 else "partner_down"}
        docs = r.get("answer") or []
        if len(docs) != 1:
            return {"ok": False, "reason": "several_bills" if docs else "unreadable"}       # two bills on one paper are never mixed into one
        best, money = {}, {}
        for f in docs[0].get("SummaryFields") or []:
            k, v = self.KINDS.get((f.get("Type") or {}).get("Text")), f.get("ValueDetection") or {}
            sure = min(self._bp(v.get("Confidence")), self._bp((f.get("Type") or {}).get("Confidence")))
            if code := (f.get("Currency") or {}).get("Code"):
                money[code] = max(money.get(code, 0), self._bp(f["Currency"].get("Confidence")))
            if k and (v.get("Text") or "").strip() and sure > best.get(k, ("", -1))[1]:
                best[k] = (v["Text"].strip(), sure)
        fields, sure = {}, {}
        def give(k, v, s):
            if v is not None and v != "":
                fields[k], sure[k] = v, s
        if len(money) == 1:                                                                # two currencies on one bill: a person says which
            give("currency", *next(iter(money.items())))
        cur = fields.get("currency"); amount = {k: (amount_on_paper(best[k][0], cur), min(best[k][1], sure["currency"])) for k in ("net", "tax", "total") if cur and k in best}
        for k in ("supplier", "number"):
            if k in best:
                give(k, " ".join(best[k][0].split()), best[k][1])
        if "date" in best:
            give("date", day_on_paper(best["date"][0]), best["date"][1])
        for k in ("net", "total"):
            if k in amount:
                give(k, *amount[k])
        n, t, x = (amount.get(k, (None, 0)) for k in ("net", "tax", "total"))
        if None not in (n[0], t[0], x[0]) and n[0] > 0 and n[0] + t[0] == x[0]:            # the three agree on the paper itself
            bp = (t[0] * 10_000 * 2 + n[0]) // (2 * n[0])
            if abs(n[0] * bp - t[0] * 10_000) <= 10_000:
                give("tax_bp", bp, min(n[1], t[1], x[1]))
        elif None not in (n[0], x[0]) and "tax" in best:
            sure["net"] = sure["total"] = 0                                                # they do not agree: a person looks at both
        return {"ok": bool(fields), "fields": fields, "sure": sure} if fields else {"ok": False, "reason": "unreadable"}

    @staticmethod
    def _bp(percent):
        m = re.fullmatch(r"(\d{1,3})(?:\.(\d{1,2})\d*)?", str(percent if percent is not None else 0))
        return min(10_000, int(m[1]) * 100 + int((m[2] or "").ljust(2, "0"))) if m else 0
