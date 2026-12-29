"""Buying from a provider in another country (SERVICES UPDATE 67.13 and 67.17, build section 10): airtime, data or a bill abroad, paid in
the person's own money through LynkExchange's licensed partner (services/exchange_partners.py; catalog/exchange.v1.json).

The partner's own price for this amount is the rate, with LynkOmni's part of an exchange inside it: one full price, held only as long as
the partner holds it. Where no partner is signed in the person's country, or the account has no legal name yet, there is no rate and the
price stays in the provider's own currency, never a guess. Once the person's payment is confirmed the partner is given the order; the
provider is asked only after the partner took it. Delivered: the order is carried out. Not delivered: it is given back whole, and so is
the person's money. LynkOmni never holds the money, and the partner gets the legal name only through the gate, told first."""
from services import billing as BL

BP = 10_000


class Abroad:
    def __init__(s, platform):
        s.p = platform; s.orders = {}                          # purchase id -> "taken" | "done" | "given_back"

    @property
    def partner(s): return s.p.exchange_office.partner

    def payer(s, person):
        """The country and legal-name reference of an account, or None: a licensed partner changes money only for somebody it can name."""
        r = s.p.account.db.execute("select country, legal_ref from acct_signup where person=?", (person,)).fetchone()
        return r if r and r[0] and r[1] else None

    def rate(s, person, currency, mine, amount, t, hold_s):
        """From the provider's `currency` to the person's own, for this amount: {"num", "den", "source", "at", "mid", "part_bps"} or None."""
        from providers import availability
        who = s.payer(person)
        if not who or not getattr(s.partner, "exact", False) or availability("exchange", who[0])["state"] != "available": return None
        part = BL.exchange_part_bps("free", 0); q = s.partner.quote(mine, currency, amount)
        if not q.get("ok") or q.get("practice"): return None
        ask = -(-amount * q["rate"][1] * BP // (q["rate"][0] * (BP - part)))                 # what the person pays for it, so the partner prices the real size
        q = s.partner.quote(mine, currency, ask)
        if not q.get("ok") or q["seconds"] <= 0: return None
        pays = -(-amount * q["rate"][1] * BP // (q["rate"][0] * (BP - part)))                # rounded up once: the partner never gets less than its price
        return {"num": pays, "den": amount, "source": "exchange_partner", "at": int(t) + min(q["seconds"], hold_s) - hold_s, "mid": [q["mid"][1], q["mid"][0]], "part_bps": part}

    def begin(s, b):
        """The person's money is confirmed: the partner takes the order, to deliver exactly the provider's amount. True only when it did."""
        if b["id"] in s.orders: return s.orders[b["id"]] == "taken"
        ref = s.p.account.share_legal_name_ref(b["person"], "exchange", getattr(s.partner, "partner_id", "exchange_partner"))
        got = s.partner.place(b["id"], {"kind": "send", "from": b["currency"], "to": b["amount_currency"], "amount": b["pay"], "to_amount": b["amount"], "fixed": "to", "rate": [b["rate"]["den"], b["rate"]["num"]]}, f"vault:{ref}", None)
        if not got.get("ok"): return False
        s.orders[b["id"]] = "taken"; return True

    def end(s, b, delivered):
        """What the provider said decides it, once: carried out, or given back whole."""
        if s.orders.get(b["id"]) != "taken": return
        s.orders[b["id"]] = "done" if delivered else "given_back"
        (s.partner.carry_out if delivered else s.partner.give_back)(b["id"])
