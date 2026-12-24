"""A business's own web addresses (section 7): one for its payment pages and one for its Storefront. An address counts only while the record
LynkOmni gave is found at the business's own domain settings; when the record is gone, buyers go back to LynkOmni's address by themselves.
It never belongs to two businesses at once, and nothing of LynkOmni's can be asked for (core/cart.py domain)."""
import secrets

from core import cart as K

RECORD = {"pay": K.CART["domain"]["record"], "shop": "_lynkomni-shop"}


class Domains:
    def __init__(s, may): s.may, s.rows = may, {}            # may(merchant): is it in their plan; (merchant, use) -> {host, token, on}

    def ask(s, m, use, text):
        """The record to add; nothing changes until it is found."""
        h = K.domain(text)
        if not s.may(m): raise PermissionError("a higher plan has your own web address")
        if not h: raise ValueError("write a domain such as pay.yourshop.example")
        if any(x["host"] == h and x["on"] and k[0] != m for k, x in s.rows.items()): raise ValueError("this domain is already used by another business")
        if any(x["host"] == h and k == (m, u) and u != use for u in RECORD for k, x in s.rows.items()): raise ValueError("this domain is already used by another of your pages")
        s.rows[(m, use)] = {"host": h, "token": secrets.token_hex(16), "on": False}
        return {"name": f"{RECORD[use]}.{h}", "value": s.rows[(m, use)]["token"]}

    def check(s, m, use, records):
        """`records` are the texts found at that name now."""
        x = s.rows.get((m, use))
        if x: x["on"] = x["token"] in records and not any(y["host"] == x["host"] and y["on"] and k[0] != m for k, y in s.rows.items())
        return bool(x and x["on"])

    def host(s, m, use):
        x = s.rows.get((m, use)); return x["host"] if x and x["on"] and s.may(m) else None
