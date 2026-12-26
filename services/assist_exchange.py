"""LynkAssist beside LynkExchange (EXCHANGE UPDATE, blueprint 65; section 10): "I want to send 500 dollars to Lagos" becomes one full price with
everything that still stands in the way, ready on the person's own screen. It is class D: prepared for a person, never carried out. Placing,
approving, new bank details, ending a pause and coins are never LynkAssist's; the person presses, proves it is them, and only the licensed
partner's answer moves the money. The price comes from LynkExchange's own cloud service, so LynkAssist can never show a better one."""
from services.assist_business import BusinessAssist

EXCHANGE_ACTIONS = ("exchange_request",)
NEVER = ("place", "approve", "add_payee", "end_pause", "crypto", "change_limits")


class ExchangeAssist(BusinessAssist):
    def __init__(self, platform, merchant, owner, acting_as, **kw):
        super().__init__(merchant, owner, **kw)
        self.p, self.m, self.by = platform, merchant, acting_as

    def prepare(self, frm, to, amount, payee=None):
        """The price and what is still in the way, in the order a person would meet it. Nothing is placed and nobody is told."""
        o, c, waits = self.p.exchange_office, self.p.exchange_cloud, []
        if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0: raise ValueError("whole minor units above zero")
        out = {"label": "draft", "decides": "person", "placed": False, "opens": "/exchange", "amount": amount, "currency": frm, "to_currency": to}
        x = c.pauses.get(self.m)
        if x and o.now() < x["until"]: waits.append({"why": "paused", "until": x["until"]})
        if payee is not None:
            pe = o.payees.get(f"{self.m}|{payee}")
            if not pe or pe.get("stopped"): waits.append({"why": "no_payee"})
            elif o.now() < pe.get("ready", 0): waits.append({"why": "payee_waits", "until": pe["ready"]})
        rule = o.settings.get(self.m)
        if rule and amount > rule["over"]: waits.append({"why": "second_person"})
        q = o.quote(self.m, frm, to, amount, kind="send" if payee else "convert")
        if q["state"] != "quoted": return {**out, "price": None, "waits": [{"why": q["state"]}, *waits]}
        return {**out, "price": {k: q[k] for k in ("quote_id", "to_amount", "part", "seconds", "above_mid_bps")}, "waits": waits}

    def do(self, device_id, person, role, action_id, **kw):
        """Class D runs nothing, so what it prepared is handed over beside the decision, and only when the decision allowed it."""
        args = {k: kw[k] for k in ("frm", "to", "amount", "payee") if k in kw}
        r = super().do(device_id, person, role, action_id, **kw)
        if action_id == "exchange_request" and r["needs"] == "hand_over": r["prepared"] = self.prepare(**args)
        return r
