"""Bank statement files, read in the layouts banks give them (LynkAcc test 001, fix 4). The reference for ts/src/statements.ts;
both must agree on contract/vectors/statements.v1.json (python3 tools/statements_vectors.py after a change).

A file is read into the rows of the Move in kind bank_statement (catalog/enterprise.v1.json: date, amount, reference,
description, kind), dates as YYYY-MM-DD and amounts as plain signed decimals, so the same check report (core/enterprise.py
check) decides whether anything joins. Formats: CSV (any delimiter, a header row, money in and out in one column or two),
OFX, CAMT.053 and MT940; an Excel file is turned into CSV rows by its reader first. The statement's own opening and closing
balances are taken from the file where it carries them. Nothing here guesses: a value that cannot be read is left as written,
so the check report shows it on its row."""
import re

HEADER = ["date", "amount", "reference", "description", "kind"]
MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
NAMES = {   # header words banks use, matched in upper case with spaces and punctuation removed
    "date": ["DATE", "BOOKINGDATE", "TRANSACTIONDATE", "POSTINGDATE", "VALUEDATE", "TXNDATE", "POSTED", "DATUM", "BUCHUNGSDATUM", "BUCHUNGSTAG", "FECHA", "DATEOPERATION", "DATEDOPERATION", "DATA", "DATAOPERAZIONE", "DATUMBOEKING", "TARIKH"],
    "amount": ["AMOUNT", "TRANSACTIONAMOUNT", "VALUE", "AMT", "BETRAG", "IMPORTE", "MONTANT", "VALOR", "IMPORTO", "BEDRAG", "MONTO", "JUMLAH", "KIASI"],
    "in": ["MONEYIN", "CREDIT", "CREDITS", "DEPOSIT", "DEPOSITS", "PAIDIN", "CR", "RECEIPTS"],
    "out": ["MONEYOUT", "DEBIT", "DEBITS", "WITHDRAWAL", "WITHDRAWALS", "PAIDOUT", "DR", "PAYMENTS"],
    "reference": ["REFERENCE", "REF", "CHEQUE", "CHEQUENO", "CHECK", "CHECKNO", "CHECKNUMBER", "DOCUMENT", "TRANSACTIONID", "FITID", "REFERENZ", "REFERENCIA", "REFERENCE2", "RIFERIMENTO", "KENMERK"],
    "description": ["DESCRIPTION", "DETAILS", "NARRATIVE", "NARRATION", "MEMO", "PARTICULARS", "PAYEE", "NAME", "TEXT", "VERWENDUNGSZWECK", "BUCHUNGSTEXT", "CONCEPTO", "DESCRIPCION", "LIBELLE", "DESCRICAO", "DESCRIZIONE", "OMSCHRIJVING", "KETERANGAN", "MAELEZO"],
    "kind": ["TYPE", "KIND", "TRANSACTIONTYPE", "TRNTYPE"],
    "balance": ["BALANCE", "RUNNINGBALANCE"],
}
KINDS = {"CHECK": "cheque", "CHEQUE": "cheque", "CHQ": "cheque", "DIRECTDEBIT": "direct_debit", "DIRECTDEP": "transfer", "XFER": "transfer",
         "TRANSFER": "transfer", "TRF": "transfer", "CASH": "cash", "ATM": "cash", "POS": "card", "CARD": "card", "FEE": "other", "SRVCHG": "other",
         "INT": "other", "DD": "direct_debit", "DIRECTDEBITS": "direct_debit", "MOBILE": "mobile"}


def _key(s):
    return re.sub(r"[^0-9A-Z]", "", str(s).upper())


def read_date(text, month_first=False, year=None):
    """A statement date in the common layouts: 2026-12-03, 20261203, 03/12/2026 (day first unless month_first), 03.12.26,
    Dec 03 2026, 03 Dec 2026, Dec 03 (year given). Returns YYYY-MM-DD or None."""
    t = str(text).strip()
    m = re.fullmatch(r"(\d{4})-?(\d{2})-?(\d{2})(?:[T ].*)?", t) or re.fullmatch(r"(\d{4})(\d{2})(\d{2})\d*(?:\[.*\])?(?:\.\d+)?", t)
    if m:
        return _real(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = re.fullmatch(r"(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})", t)
    if m:
        a, b, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        y = y + 2000 if y < 100 else y
        return _real(y, a, b) if month_first else _real(y, b, a)
    m = re.fullmatch(r"([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?(?:\s+(\d{4}))?", t) or None
    d = re.fullmatch(r"(\d{1,2})[\s\-]([A-Za-z]{3})[a-z]*\.?[\s\-]?(\d{4}|\d{2})?", t)
    if m:
        mon, day, yr = m.group(1), m.group(2), m.group(3)
    elif d:
        mon, day, yr = d.group(2), d.group(1), d.group(3)
    else:
        return None
    if mon.upper() not in MONTHS:
        return None
    yr = int(yr) + (2000 if yr and len(yr) == 2 else 0) if yr else year
    return _real(yr, MONTHS.index(mon.upper()) + 1, int(day)) if yr else None


def _real(y, m, d):
    import datetime
    try:
        return datetime.date(y, m, d).isoformat()
    except (ValueError, TypeError):
        return None


def read_amount(text):
    """A statement amount as a plain signed decimal string: currency signs and thousands separators dropped; (8,500), 8,500-,
    8,500 DR and -8,500 are money out; 8,500 CR is money in; a single comma with two digits after it is the decimal mark.
    Returns None when nothing readable is left."""
    t = str(text).strip().replace(" ", "").replace(" ", "")
    if not t:
        return None
    neg = False
    u = t.upper()
    if u.endswith("DR") or u.endswith("CR"):
        neg, t = u.endswith("DR"), t[:-2]
    if t.startswith("(") and t.endswith(")"):
        neg, t = True, t[1:-1]
    t = re.sub(r"^[^\d\-+(]+", "", t)
    t = re.sub(r"[^\d.,\-]+$", "", t)
    if t.endswith("-"):
        neg, t = True, t[:-1]
    if t.startswith("-"):
        neg, t = True, t[1:]
    elif t.startswith("+"):
        t = t[1:]
    t = re.sub(r"^[^\d]+", "", t)
    if re.fullmatch(r"\d{1,3}(\.\d{3})+,\d{1,2}", t):        # 1.234,56
        t = t.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d+,\d{1,2}", t):                     # 8500,00
        t = t.replace(",", ".")
    else:
        t = t.replace(",", "")
    if not re.fullmatch(r"\d+(\.\d+)?", t):
        return None
    if re.fullmatch(r"0+(\.0+)?", t):
        return t
    return ("-" if neg else "") + t


def _kind(text):
    k = _key(text)
    return KINDS.get(k, "other") if k else ""


def split_csv(text):
    """CSV rows with the delimiter found in the header (tab, semicolon or comma) and quoted cells kept whole."""
    lines = [l for l in str(text).replace("\r\n", "\n").replace("\r", "\n").split("\n") if l.strip()]
    if not lines:
        return []
    head = lines[0]
    sep = "\t" if "\t" in head else ";" if head.count(";") > head.count(",") else ","
    rows = []
    for line in lines:
        cells, cur, q, i = [], "", False, 0
        while i < len(line):
            ch = line[i]
            if q:
                if ch == '"' and i + 1 < len(line) and line[i + 1] == '"':
                    cur += '"'; i += 1
                elif ch == '"':
                    q = False
                else:
                    cur += ch
            elif ch == '"':
                q = True
            elif ch == sep:
                cells.append(cur); cur = ""
            else:
                cur += ch
            i += 1
        cells.append(cur)
        rows.append([c.strip() for c in cells])
    return rows


def from_table(rows, month_first=False, year=None):
    """Rows with a header (CSV or a sheet) into statement rows: the columns are found by their names."""
    if not rows:
        return {"format": "csv", "header": HEADER, "rows": [], "opening": None, "closing": None, "missing": ["date", "amount"]}
    def columns(row):
        head, found = [_key(h) for h in row], {}
        for name, words in NAMES.items():
            for i, h in enumerate(head):
                if h in words and name not in found:
                    found[name] = i
        return found
    # a bank's export often starts with a title and the account before its header row: the header is the first of the first
    # ten rows that names a date and an amount (or money in and out); without one, the first row
    start = next((i for i, r in enumerate(rows[:10]) if "date" in columns(r) and any(c in columns(r) for c in ("amount", "in", "out"))), 0)
    col = columns(rows[start])
    missing = [c for c in ("date",) if c not in col] + ([] if "amount" in col or ("in" in col or "out" in col) else ["amount"])
    out, closing = [], None
    for r in rows[start + 1:]:
        g = lambda c: r[col[c]].strip() if c in col and col[c] < len(r) else ""
        if not any(x.strip() for x in r):
            continue
        if "amount" in col:
            amount = read_amount(g("amount"))
            raw_amount = g("amount")
        else:
            a_in, a_out = read_amount(g("in")) if g("in") else None, read_amount(g("out")) if g("out") else None
            amount = a_in if a_in and not a_out else ("-" + a_out.lstrip("-")) if a_out and not a_in else None
            raw_amount = g("in") or g("out")
        date = read_date(g("date"), month_first, year)
        out.append([date or g("date"), amount if amount is not None else raw_amount, g("reference"), g("description"), _kind(g("kind")) or _kind_from(g("reference"), g("description"))])
        if g("balance"):
            closing = read_amount(g("balance"))
    return {"format": "csv", "header": HEADER, "rows": out, "opening": None, "closing": closing, "missing": missing}


def _kind_from(ref, desc):
    words = re.findall(r"[A-Z]+", f"{ref} {desc}".upper())
    for w in words:
        if w in ("CHQ", "CHEQUE", "CHECK"):
            return "cheque"
        if w in ("DD",):
            return "direct_debit"
        if w in ("TRF", "TRANSFER", "XFER"):
            return "transfer"
    return "other"


def _tag(block, name):
    m = re.search(r"<" + name + r">\s*([^<\r\n]*)", block)
    return m.group(1).strip() if m else ""


def from_ofx(text):
    rows = []
    for b in re.findall(r"<STMTTRN>(.*?)(?:</STMTTRN>|(?=<STMTTRN>)|(?=</BANKTRANLIST>))", text, re.S):
        date = read_date(_tag(b, "DTPOSTED")[:8])
        ref = _tag(b, "CHECKNUM") or _tag(b, "REFNUM") or _tag(b, "FITID")
        kind = "cheque" if _tag(b, "CHECKNUM") else _kind(_tag(b, "TRNTYPE")) or "other"
        rows.append([date or _tag(b, "DTPOSTED"), read_amount(_tag(b, "TRNAMT")) or _tag(b, "TRNAMT"), ref, " ".join(x for x in (_tag(b, "NAME"), _tag(b, "MEMO")) if x), kind])
    led = re.search(r"<LEDGERBAL>(.*?)(?:</LEDGERBAL>|$)", text, re.S)
    return {"format": "ofx", "header": HEADER, "rows": rows, "opening": None, "closing": read_amount(_tag(led.group(1), "BALAMT")) if led else None, "missing": []}


def from_camt(text):
    rows = []
    for b in re.findall(r"<Ntry>(.*?)</Ntry>", text, re.S):
        amt = re.search(r"<Amt[^>]*>([^<]+)</Amt>", b)
        ind = re.search(r"<CdtDbtInd>([^<]+)</CdtDbtInd>", b)
        dt = re.search(r"<BookgDt>\s*<Dt(?:Tm)?>([^<]+)</Dt(?:Tm)?>", b)
        ref = re.search(r"<(?:NtryRef|AcctSvcrRef|EndToEndId|ChqNb)>([^<]+)</", b)
        desc = re.search(r"<(?:Ustrd|AddtlNtryInf)>([^<]+)</", b)
        a = read_amount(amt.group(1)) if amt else None
        if a is not None and ind and ind.group(1).strip() == "DBIT" and not a.startswith("-"):
            a = "-" + a
        chq = re.search(r"<ChqNb>", b) or re.search(r"<Cd>CHK</Cd>", b)
        rows.append([read_date(dt.group(1)[:10]) if dt else "", a if a is not None else (amt.group(1) if amt else ""), ref.group(1).strip() if ref else "", desc.group(1).strip() if desc else "", "cheque" if chq else "other"])

    def bal(code):
        for b in re.findall(r"<Bal>(.*?)</Bal>", text, re.S):
            if re.search(r"<Cd>" + code + r"</Cd>", b):
                amt = re.search(r"<Amt[^>]*>([^<]+)</Amt>", b)
                ind = re.search(r"<CdtDbtInd>([^<]+)</CdtDbtInd>", b)
                a = read_amount(amt.group(1)) if amt else None
                return ("-" + a) if a and ind and ind.group(1).strip() == "DBIT" else a
        return None
    return {"format": "camt.053", "header": HEADER, "rows": rows, "opening": bal("OPBD"), "closing": bal("CLBD"), "missing": []}


def from_mt940(text):
    rows, opening, closing = [], None, None
    parts = re.split(r"\r?\n(?=:\d{2}[A-Z]?:)", "\n" + text.replace("\r\n", "\n"))
    last = None

    def bal(v):
        m = re.match(r"([CD])\d{6}[A-Z]{3}([\d,]+)", v)
        if not m:
            return None
        a = read_amount(m.group(2).replace(",", ".") if m.group(2).count(",") == 1 else m.group(2))
        return ("-" + a) if a and m.group(1) == "D" else a
    for p in parts:
        p = p.strip()
        m = re.match(r":(\d{2}[A-Z]?):(.*)", p, re.S)
        if not m:
            continue
        tag, v = m.group(1), m.group(2).strip()
        if tag in ("60F", "60M"):
            opening = bal(v)
        elif tag in ("62F", "62M"):
            closing = bal(v)
        elif tag == "61":
            t = re.match(r"(\d{6})(\d{4})?(R?[CD])[A-Z]?([\d,]+)[NFS]([A-Z0-9]{3})([^/\n]*)(?://([^\n]*))?", v)
            if not t:
                rows.append([v[:6], "", "", v, "other"]); last = rows[-1]; continue
            y, mo, d = 2000 + int(t.group(1)[:2]), int(t.group(1)[2:4]), int(t.group(1)[4:6])
            raw = t.group(4)
            a = read_amount(raw.replace(",", ".") if raw.count(",") == 1 else raw)
            if a is not None and t.group(3) in ("D", "RC") and a != "0":
                a = "-" + a
            ref = (t.group(6) or "").strip()
            ref = "" if ref.upper() == "NONREF" else ref
            rows.append([_real(y, mo, d) or t.group(1), a if a is not None else raw, ref, (t.group(7) or "").strip(), "cheque" if t.group(5) == "CHK" else _kind(t.group(5)) or "other"])
            last = rows[-1]
        elif tag == "86" and last is not None:
            text86 = " ".join(x.strip() for x in v.split("\n"))
            last[3] = (last[3] + " " + text86).strip() if last[3] else text86
    return {"format": "mt940", "header": HEADER, "rows": rows, "opening": opening, "closing": closing, "missing": []}


def from_qif(text):
    """A QIF statement (Quicken Interchange Format): records of D (date), T or U (amount), N (number), P (payee) and M (memo) lines,
    each record ending with ^. Dates are M/D/Y (the usual order) unless the file itself shows a first number above 12, which means
    day first. An apostrophe before a two-digit year means 20YY."""
    firsts = [(int(a), int(b)) for a, b in re.findall(r"^D\s*(\d{1,2})[/.-](\d{1,2})", text, re.M)]
    month_first = not any(a > 12 for a, _ in firsts) or any(b > 12 for _, b in firsts)
    rows = []
    for rec in re.split(r"\n\^\s*(?:\n|$)", text.replace("\r", "")):
        f = {}
        for ln in rec.split("\n"):
            k, v = ln[:1], ln[1:].strip()
            if k and not ln.startswith("!") and k not in f:
                f[k] = v
        if "D" not in f or ("T" not in f and "U" not in f):
            continue
        raw = re.sub(r"\s+", "", re.sub(r"'\s*", "/20", f["D"], count=1))
        amt = f.get("T", f.get("U", ""))
        date, ref = read_date(raw, month_first), f.get("N", "")
        desc = " ".join(x for x in (f.get("P"), f.get("M")) if x)
        rows.append([date or raw, read_amount(amt) or amt, ref, desc, "cheque" if re.fullmatch(r"\d+", ref) else _kind_from(ref, desc)])
    return {"format": "qif", "header": list(HEADER), "rows": rows, "opening": None, "closing": None, "missing": []}


def detect(text):
    t = str(text).lstrip()
    if re.match(r"!Type:", t, re.I):
        return "qif"
    if "<Document" in t and ("camt.053" in t or "<BkToCstmrStmt>" in t):
        return "camt.053"
    if "OFXHEADER" in t[:200] or "<OFX>" in t:
        return "ofx"
    if re.search(r"(^|\n):20:", t) and ":61:" in t:
        return "mt940"
    return "csv"


def read(text, month_first=False, year=None):
    """Any statement text: the format is found from its content."""
    f = detect(text)
    if f == "qif":
        return from_qif(text)
    if f == "camt.053":
        return from_camt(text)
    if f == "ofx":
        return from_ofx(text)
    if f == "mt940":
        return from_mt940(text)
    return from_table(split_csv(text), month_first, year)
