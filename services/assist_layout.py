"""LynkAssist helps with a layout (LL piece 11; catalog/assist.v1.json layout_find_sellers, layout_prepare_order, layout_explain_bill; section 8): it finds who can do it,
prepares one order and explains a bill. It never sends, agrees, pays or cancels: the person presses Send and Pay. Every price comes from the order's own doors."""
from services.assist_account import AccountAssist
from services.layouts import Refused

LAYOUT_ACTIONS = ("layout_find_sellers", "layout_prepare_order", "layout_explain_bill")


class LayoutAssist(AccountAssist):
    def __init__(self, account, platform, billing=None):
        super().__init__(account, billing); self.p = platform; self.handlers.update({"layout_find_sellers": self._find, "layout_prepare_order": self._prepare, "layout_explain_bill": self._bill})

    def do(self, person, action_id, confirmed=False, stepup_token=None, now=None, **args):
        m = (args.get("layout") or [None])[0]
        if m is not None and not self.p.layout_links.on(m, "assist"): raise ValueError("LynkAssist is switched off for layouts here")
        return super().do(person, action_id, confirmed=confirmed, stepup_token=stepup_token, now=now, **args)

    def _find(self, person, need, day, layout=None, now=None):
        O = self.p.layout_orders; l = O.halls(need, day); return {"label": "suggestion", "sent": False, "halls": [{"id": i, "price": O.h.get(i)["price"]} for i in l[:5]]}

    def _prepare(self, person, ref, day, need, area, parts, cur="USD", layout=None, now=None):
        try: o = self.p.layout_orders.make(ref, person, day, need, area, parts, cur, layout=layout, now=now)
        except Refused as e: raise ValueError(e.why)
        return {"order": ref, "sent": False, "paid": False, "total": sum(p["amount"] for p in o["parts"]), "parts": [{"id": p["id"], "amount": p["amount"]} for p in o["parts"]]}

    def _bill(self, person, business, bill, line, layout=None, now=None):
        """Only somebody of that business, and only what the bill itself says."""
        x = next((b for b in self.p.seller_bill.of(business, person) if b["id"] == bill), None); l = next((y for y in (x or {}).get("lines", ()) if y["ref"] == line), None)
        if l is None: raise ValueError("that line is not on this bill")
        s = self.p.layout_money.t.get(line); return {"line": line, "amount": l["amount"], "source": l["source"], **({"sale": s["amount"], "earning": s["earning"], "how": "the customer paid you directly"} if s and s["m"] == business else {})}
