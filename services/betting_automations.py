"""LynkBet's automations (build section 9, blueprint 86), registered in catalog/automations.v1.json, run by LynkFlow on
services/betting.py. The owner hears about a Please check flag and about a slip to refund; a settlement goes to the books once; a customer
hears only the result they asked for. Never an offer, odds or a prompt to bet, and no event or message carries a name."""


def register(flow, platform):
    k = platform.betting
    note = lambda message, who, ref, now, **kw: platform.notifier.notify(message, who, ref, now, **kw)["state"] not in ("refused", "suppressed", "duplicate")

    def alert(f, m, p, now):
        return {"told": 1, "why": "the counter's own records show something worth a look; it is never an accusation and blocks nothing"} if note("bet_flag", m, f"flag:{p['flag']}:{int(now // 60)}", now, facts={"flag": p["flag"], "count": p["count"]}, record=p["flag"]) else None

    def refund(f, m, p, now):
        b = k.bets.get(p["request_id"])
        return {"told": 1, "why": "the operator refused a slip taken without internet, so the full stake is owed back"} if b and b["slip"] and p["refund_due"] and note("bet_refused", m, p["request_id"], now, facts={"reason": p["reason"], "stake": b["stake"], "currency": b["currency"]}, record=p["request_id"]) else None

    def books(f, m, p, now):
        x = next((x for x in k.statements if x["id"] == p["statement_id"]), None)
        if not x: return None
        jid = k.to_books(m, x["id"]); note("bet_settlement", m, x["id"], now, facts={"net": x["net"], "currency": p["currency"], "differences": len(x["differences"])}, record=x["id"])
        return {"journal": jid, "differences": x["differences"], "why": "the operator's statement is posted once; what differs from the shop's own records is listed, never hidden"}

    def referral(f, m, p, now):
        r = k.referrals.get(p["referral_id"]); told = 0
        for person, code in sorted(k.wants):
            if r and code == r["ticket"]: told += note("bet_result", person, f"{r['id']}:{p['step']}", now, facts={"step": p["step"]}, record=r["id"], consent=True)
        return {"told": told, "why": "the customer asked to hear about this ticket"} if told else None

    def results(kind, subjects, now):
        """Decided tickets, told once to the people who asked."""
        if kind != "minutely": return []
        k.tick(now)
        for r in k.results(now): note("bet_result", r["person"], f"{r['ticket']}:{r['result']}", now, facts={"result": r["result"]}, record=r["bet"], consent=True)
        return []

    for aid, fn in {"bet-owner-alerts": alert, "bet-slip-refund": refund, "bet-settlement-to-books": books, "bet-result-message": referral}.items(): flow.handle(aid, fn)
    flow.on_tick.append(results)
