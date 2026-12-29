"""An invoice or credit note in the open standard UBL 2.1 (OASIS Universal Business Language), written for the e-invoice network and read
from a supplier (services/einvoice.py). The totals are the document's own whole minor units, never worked out again here. Anything the
standard needs and the document lacks is named, never made up; what is read is taken only when it is exact.
"""
import re
import xml.etree.ElementTree as ET

ROOT = "urn:oasis:names:specification:ubl:schema:xsd:"
CAC, CBC = "{" + ROOT + "CommonAggregateComponents-2}", "{" + ROOT + "CommonBasicComponents-2}"
KINDS = {"invoice": ("Invoice", "InvoiceTypeCode", "380", "InvoicedQuantity"), "credit_note": ("CreditNote", "CreditNoteTypeCode", "381", "CreditedQuantity")}
MOST = 5_000_000                    # a document read is never larger
TAX_KINDS = ("S", "Z", "E", "AE", "K", "G", "O")      # the standard's own letters: standard, zero, exempt, reverse charge, inside the EEA, export, outside the tax


def missing(doc):
    """What must be filled in before the document can be written, as plain field names; empty when it is ready."""
    out = [k for k in ("no", "day", "currency") if not doc.get(k)]
    if doc.get("kind") not in KINDS:
        out.append("kind")
    if doc.get("kind") == "credit_note" and not doc.get("of"):
        out.append("of")
    for who in ("seller", "buyer"):
        p = doc.get(who) or {}
        out += [f"{who}_{k}" for k in ("name", "country") if not p.get(k)]
    if not (doc.get("seller") or {}).get("tax_number"):
        out.append("seller_tax_number")
    if not doc.get("lines"):
        out.append("lines")
    for n, ln in enumerate(doc.get("lines") or [], 1):
        out += [f"line_{n}_{k}" for k in ("text",) if not ln.get(k)]
        if ln.get("tax_bp", 0) == 0 and ln.get("tax_kind") not in TAX_KINDS[1:]:
            out.append(f"line_{n}_tax_kind")                              # no tax has a reason, and only the business knows it
        if ln.get("tax_kind", "Z") not in ("S", "Z") and not ln.get("tax_reason"):
            out.append(f"line_{n}_tax_reason")
    return out


def adds_up(doc):
    """Every line and the three totals agree, in whole minor units."""
    ls, whole = doc["lines"], lambda *v: all(type(x) is int and x >= 0 for x in v)
    return (whole(doc.get("net_minor"), doc.get("tax_minor"), doc.get("total_minor")) and all(whole(l.get("net"), l.get("tax"), l.get("total"), l.get("qty"), l.get("tax_bp", 0)) and l["qty"] > 0 and l["net"] + l["tax"] == l["total"] for l in ls)
            and sum(l["net"] for l in ls) == doc["net_minor"] and sum(l["tax"] for l in ls) == doc["tax_minor"] and doc["net_minor"] + doc["tax_minor"] == doc["total_minor"])


def thousandths(n):
    q, r = divmod(n, 1000)
    return f"{q}.{r:03d}".rstrip("0").rstrip(".") if r else str(q)


def percent(bp):
    q, r = divmod(bp, 100)
    return f"{q}.{r:02d}"


def write(doc):
    """The document as UTF-8 XML. Call missing() and adds_up() first; a document that fails either is refused."""
    from providers.connect import major_string
    if missing(doc) or not adds_up(doc):
        raise ValueError("the document is not ready")
    name, type_tag, code, qty_tag = KINDS[doc["kind"]]
    cur, scheme = doc["currency"], doc.get("tax_scheme", "VAT")
    ET.register_namespace("cac", CAC[1:-1]); ET.register_namespace("cbc", CBC[1:-1]); ET.register_namespace("", ROOT + name + "-2")
    root = ET.Element("{" + ROOT + name + "-2}" + name)
    def say(at, tag, text, **more):
        if text not in (None, ""):
            ET.SubElement(at, CBC + tag, more).text = re.sub(r"[^\t\n\r\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]", "", str(text))
    def part(at, *tags):
        for t in tags:
            at = ET.SubElement(at, CAC + t)
        return at
    money = lambda at, tag, minor: say(at, tag, major_string(minor, cur), currencyID=cur)
    def tax_kind(at, tag, letter, bp, why):
        c = part(at, tag); say(c, "ID", letter)
        if letter != "O":
            say(c, "Percent", percent(bp))
        if tag == "TaxCategory" and letter not in ("S", "Z"):
            say(c, "TaxExemptionReason", why)
        say(part(c, "TaxScheme"), "ID", scheme)
    for tag in ("CustomizationID", "ProfileID"):
        say(root, tag, doc.get(tag))                                           # named by the network's own profile, only when it asks for one
    say(root, "ID", doc["no"]); say(root, "IssueDate", doc["day"])
    if doc["kind"] == "invoice":
        say(root, "DueDate", doc.get("due"))
    say(root, type_tag, code); say(root, "DocumentCurrencyCode", cur); say(root, "BuyerReference", doc.get("buyer_reference"))
    if doc.get("order"):
        say(part(root, "OrderReference"), "ID", doc["order"])
    if doc.get("of"):
        say(part(root, "BillingReference", "InvoiceDocumentReference"), "ID", doc["of"])
    for tag, p in (("AccountingSupplierParty", doc["seller"]), ("AccountingCustomerParty", doc["buyer"])):
        at = part(root, tag, "Party")
        if p.get("endpoint"):
            say(at, "EndpointID", p["endpoint"]["id"], schemeID=p["endpoint"]["scheme"])
        say(part(at, "PartyName"), "Name", p["name"])
        a = part(at, "PostalAddress")
        for t, k in (("StreetName", "street"), ("CityName", "city"), ("PostalZone", "postcode")):
            say(a, t, p.get(k))
        say(part(a, "Country"), "IdentificationCode", p["country"])
        if p.get("tax_number"):
            t = part(at, "PartyTaxScheme"); say(t, "CompanyID", p["tax_number"]); say(part(t, "TaxScheme"), "ID", scheme)
        say(part(at, "PartyLegalEntity"), "RegistrationName", p["name"])
    groups = {}
    for l in doc["lines"]:
        k = (l.get("tax_kind") or "S", l.get("tax_bp", 0), l.get("tax_reason") or ""); g = groups.setdefault(k, [0, 0]); g[0] += l["net"]; g[1] += l["tax"]
    at = part(root, "TaxTotal"); money(at, "TaxAmount", doc["tax_minor"])
    for (letter, bp, why), (net, tax) in sorted(groups.items()):
        s = part(at, "TaxSubtotal"); money(s, "TaxableAmount", net); money(s, "TaxAmount", tax); tax_kind(s, "TaxCategory", letter, bp, why)
    at = part(root, "LegalMonetaryTotal")
    for tag, v in (("LineExtensionAmount", doc["net_minor"]), ("TaxExclusiveAmount", doc["net_minor"]), ("TaxInclusiveAmount", doc["total_minor"]), ("PayableAmount", doc["total_minor"])):
        money(at, tag, v)
    for n, l in enumerate(doc["lines"], 1):
        at = part(root, name + "Line"); say(at, "ID", n); say(at, qty_tag, thousandths(l["qty"]), unitCode=l.get("unit", "C62")); money(at, "LineExtensionAmount", l["net"])
        i = part(at, "Item"); say(i, "Name", l["text"]); tax_kind(i, "ClassifiedTaxCategory", l.get("tax_kind") or "S", l.get("tax_bp", 0), "")
        p = part(at, "Price"); money(p, "PriceAmount", l["net"]); say(p, "BaseQuantity", thousandths(l["qty"]), unitCode=l.get("unit", "C62"))      # the line's own price for its own quantity: never a rounded unit price
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


def _whole(text, places):
    """A decimal as a whole number of 10^-places, or None when it does not fit exactly."""
    m = re.fullmatch(r"(\d{1,12})(?:\.(\d{1,12}))?", (text or "").strip())
    part = (m[2] or "").rstrip("0") if m else ""
    return None if not m or len(part) > places else int(m[1]) * 10 ** places + int(part.ljust(places, "0") or 0)


def read(data):
    """A supplier's document as {"ok": True, "kind", "supplier", "supplier_tax_id", "number", "date", "currency", "net", "tax_bp", "total", "lines"?},
    or {"ok": False, "why"}: never a figure that is not in it exactly."""
    from providers.connect import minor_exact
    if len(data) > MOST:
        return {"ok": False, "why": "too_large"}
    if re.search(rb"<!\s*(DOCTYPE|ENTITY)", data, re.I) or b"\x00" in data:      # no part of the standard; the way harmful files are made
        return {"ok": False, "why": "not_allowed"}
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        return {"ok": False, "why": "not_readable"}
    kind = next((k for k, v in KINDS.items() if root.tag == "{" + ROOT + v[0] + "-2}" + v[0]), None)
    if not kind:
        return {"ok": False, "why": "not_an_invoice"}
    def text(at, path):
        e = at.find("/".join((CBC if p[0] == "." else CAC) + p.lstrip(".") for p in path.split("/"))) if at is not None else None
        return (e.text or "").strip() if e is not None else ""
    seller = root.find(f"{CAC}AccountingSupplierParty/{CAC}Party"); sums = root.find(CAC + "LegalMonetaryTotal"); cur = text(root, ".DocumentCurrencyCode")
    amount = lambda at, path: minor_exact(text(at, path), cur)
    out = {"ok": True, "kind": kind, "supplier": text(seller, "PartyLegalEntity/.RegistrationName") or text(seller, "PartyName/.Name"), "supplier_tax_id": text(seller, "PartyTaxScheme/.CompanyID"),
           "number": text(root, ".ID"), "date": text(root, ".IssueDate"), "currency": cur, "net": amount(sums, ".TaxExclusiveAmount"), "total": amount(sums, ".TaxInclusiveAmount")}
    if not all(out[k] for k in ("supplier", "number", "date", "currency")) or not re.fullmatch(r"\d{4}-\d\d-\d\d", out["date"]):
        return {"ok": False, "why": "incomplete"}
    if out["net"] is None or out["total"] is None:
        return {"ok": False, "why": "amounts_not_exact"}
    rates = {_whole(text(s, "TaxCategory/.Percent") or "0", 2) for s in root.findall(f"{CAC}TaxTotal/{CAC}TaxSubtotal")} or {0}
    if None in rates or len(rates) != 1:
        return {"ok": False, "why": "several_tax_rates"}                         # a person enters it line by line
    out["tax_bp"] = rates.pop()
    lines, po = [], text(root, "OrderReference/.ID")
    for l in root.findall(f"{CAC}{KINDS[kind][0]}Line"):
        qty, net, price, per = _whole(text(l, "." + KINDS[kind][3]), 3), amount(l, ".LineExtensionAmount"), amount(l, "Price/.PriceAmount"), _whole(text(l, "Price/.BaseQuantity") or "1", 3)
        item = text(l, "Item/SellersItemIdentification/.ID") or text(l, "Item/.Name")
        if None in (qty, net, price, per) or not qty or not per or price * 1000 % per or price * 1000 // per * qty != net * 1000:
            lines = None; break                                                  # one line that cannot be told exactly: the lines are left out, the totals stay
        lines.append({"item": item, "po": po, "qty": qty, "price": price * 1000 // per, "net": net})
    if lines and sum(l["net"] for l in lines) == out["net"]:
        out["lines"] = [{k: l[k] for k in ("item", "po", "qty", "price")} for l in lines]
    return out
