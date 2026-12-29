"""LynkMPay's automations (section 14, blueprint 67.8), registered in catalog/automations.v1.json, run by LynkFlow on services/mpay.py. They ask
what happened, give back what was only held, and tell the owner; none of them charges anyone or answers a dispute."""


def register(flow, platform):
    x = platform.mpay

    def asks(f, m, p, now):
        """Requests nobody knows about: the same provider is asked again with the same key, never another one."""
        due = x.to_ask_again(m, now); return {"asked": [d["payment"] for d in due], "why": "the request was sent and no answer came; only the same provider can say what happened, so nobody is charged twice"} if due else None

    def round_(kinds, why):
        def run(f, m, p, now):
            rows = [r for r in s_round(m, now) if r["what"] in kinds]
            for r in rows: x.watch.remove((m, r))
            return {"told": [r["id"] for r in rows], "why": why} if rows else None
        return run

    def s_round(m, now):
        x.watch += [(m, r) for r in x.tick(m, now)]; return [r for mm, r in list(x.watch) if mm == m]   # one round serves three automations: each takes its own

    def unusual(f, m, p, now):
        """Payments a person should look at before goods leave: once each, with their signals, never as an accusation."""
        rows = [q for q in x.pays.values() if q["m"] == m and q["look"] == "please_check" and ("look", q["id"]) not in x.told]
        for q in rows: x.told.add(("look", q["id"]))
        return {"look_at": [{"payment": q["id"], "signals": q["signals"]} for q in rows], "why": "two or more signals together; the payment went to the provider as usual, and a person decides"} if rows else None

    for aid, fn in {"payment-answer-follow": asks, "hold-end-follow": round_(("hold_ends_soon", "hold_over"), "a hold ends soon, or its time is over and the money went back to the customer"),
                    "payment-unknown-day": round_(("nobody_knows",), "a payment has had no answer for a day; ask the provider with its reference"), "dispute-deadline": round_(("dispute_ends_soon",), "the last day to answer a dispute is near"), "risk-signal": unusual}.items(): flow.handle(aid, fn)
