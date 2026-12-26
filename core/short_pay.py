"""Short pay addresses for paper and QR codes (ADDRESS SYSTEM, blueprint 110.6 and 110.9; catalog/addresses.v1.json "short").
The reference for ts/src/shortpay.ts; contract/vectors/short-pay.v1.json (tools/short_pay_register.py) proves the two agree.

What is printed is the whole address in capitals, so the QR code is smaller; what is read may be in any case. An address only says
which page to open: it never pays, and a public id never grants access by itself."""
import re

from core import ids
from core.addresses import ADDR

SHORT = ADDR["short"]
KINDS = SHORT["kinds"]
_READ = re.compile(r"^(?:https://)?" + re.escape(SHORT["host"]) + r"/([a-z])(?:/([a-z]{4,6}-[0-9]{4}-[0-9]{4}-[0-9]{4}))?/?(?:#([A-Za-z0-9_-]{8,200}))?$", re.I)


def kind_of(public_id):
    """The short kind of a public id ("i" for LOINV-), or None when it has no short address."""
    code = (public_id or "").upper().split("-")[0]
    return next((k for k, v in KINDS.items() if v.get("id") == code), None)


def address(public_id):
    """The short address people read and type: https://pay.lynkomni.com/i/LOINV-1234-5678-9012 (the id must be a real one)."""
    ids.parse(public_id)
    k = kind_of(public_id)
    if k is None:
        raise ValueError("this number has no short address")
    return f"https://{SHORT['host']}/{k}/{public_id}"


def printed(public_id):
    """The same address as a printed QR code writes it: all capitals."""
    return address(public_id).upper()


def read(text):
    """{"kind", "id", "path", "code"} for a short address in any case, or None when it is not one. A wrong check digit, the wrong
    kind of number and an address with more or less than it should have are all None: never a guess."""
    m = _READ.match((text or "").strip())
    k = m and KINDS.get(m.group(1).lower())
    if not k:
        return None
    kind, number, code = m.group(1).lower(), (m.group(2) or "").upper(), m.group(3) or ""
    if k.get("code"):
        return None if number or not code else {"kind": kind, "id": "", "path": k["to"], "code": code}
    if code or not number:
        return None
    try:
        if "LO" + ids.parse(number)[0] != k["id"]:
            return None
    except ValueError:
        return None
    return {"kind": kind, "id": number, "path": k["to"].replace("{" + k["id"] + "}", number), "code": ""}
