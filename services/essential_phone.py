"""Pay a provider by basic phone (blueprint 85; build section 9): the cloud's side of the number menus of core/channels.py
provider_start, provider_page and provider_step. A session belongs to the account the phone's number is confirmed for. The person pays
in the payment partner's own request on the phone, never by typing a PIN here; what was bought, its code too, is read again under My
purchases, so nothing is sent by text message."""
import time
from core import channels as C, essential as E

NOT_HERE = ("device",)              # a travel eSIM needs a phone that can hold one
REFUSED = {"coming_soon": "coming_soon", "partner_decides": "es_n_partner", "provider_down": "es_n_down", "offer_gone": "es_n_offer_gone", "offer": "es_n_offer", "amount": "es_n_amount", "missing": "es_n_missing", "only_digits": "es_n_digits",
           "length": "es_n_length", "check_digit": "es_n_check", "not_known": "es_n_not_known"}


class PhoneSession:
    """One call or USSD session. `words(key)` gives the person's language, `money(minor, currency)` its amounts, `minor(text, currency)`
    turns a typed amount into whole minor units or None."""
    def __init__(s, essential, person, number, country, words, money, minor, key, clock=time.time):
        s.e, s.person, s.number, s.country, s.words, s.money, s._minor, s.key, s.clock = essential, person, number, country, words, money, minor, key, clock
        s.state, s.ended, s.bought, s.seen, s.why = C.provider_start(), False, None, {}, None

    def _services(s): return [(i, s.words(f"es_s_{i}")) for i, x in E.SERVICES.items() if not x.get("partner_decides") and not x.get("step_up") and x["detail"] not in NOT_HERE and s.e.find(i, s.country, s.clock())]

    def _offer(s, o, currency):
        size = f"{o['size']} MB" if o.get("size") else o.get("name") or ""
        return f"{size} {s.money(o['amount'], currency)}".strip()

    def _quote(s, st):
        k = tuple(st[x] for x in ("service", "provider", "offer", "amount", "detail")); q = s.seen.get(k)
        if q is None or s.clock() - q.get("made", 0) >= E.RULES["quote_keep_s"] or not E.held({"until": q.get("until")}, s.clock()):
            q = s.seen[k] = s.e.quote(s.person, st["provider"], st["service"], s.country, st["detail"], offer=st["offer"], amount=st["amount"], now=s.clock())
        if "refused" in q: s.seen.pop(k); return {"refused": REFUSED.get(q["refused"], "es_n_not_known")}
        return {"id": q["id"], "provider": s.e.providers[st["provider"]]["name"], "holder": q["holder"], "fee": s.money(q["fee"], q["currency"]), "total": s.money(q["total"], q["currency"]), "signs": list(q["signs"]), "must": list(q["must_confirm"])}

    def _mine(s):
        says = {"waiting_payment": "waiting", "payment_failed": "failed", "refund_due": "refund", "refund_asked": "refund"}
        return [{"name": f"{s.words('es_s_' + b['service'])}, {s.money(b['total'], b['currency'])}", "says": says.get(b["state"], b["state"]), "code": (b["result"] or {}).get("text") if b["state"] == "delivered" else None}
                for b in sorted((x for x in s.e.buys.values() if x["person"] == s.person), key=lambda b: b["at"], reverse=True)]

    def ctx(s):
        cur = lambda p: s.e.providers[p]["currency"]; rule = lambda v, p: s.e.providers[p]["adapter"].rule(v)
        return {"say": s.words, "own": s.number, "services": s._services, "providers": lambda v: [(x["id"], x["name"]) for x in s.e.find(v, s.country, s.clock())],
                "offers": lambda v, p: [(o["id"], s._offer(o, cur(p))) for o in s.e.offers(p, v, s.country)], "kind": lambda v: E.SERVICES[v]["amount"], "detail": lambda v: E.SERVICES[v]["detail"],
                "limits": lambda v, p: {"least": s.money(rule(v, p).get("least") or 1, cur(p)), "most": s.money(rule(v, p).get("most") or 0, cur(p))}, "minor": lambda x: s._minor(x, cur(s.state["provider"])),
                "quote": s._quote, "asked": lambda st: s.why or "waiting", "mine": s._mine}

    def page(s): return C.provider_page(s.state, s.ctx())

    def reply(s, text):
        """One reply; returns the next page. The same session never buys twice, however often the network repeats its last message."""
        if s.ended: return s.page()
        s.state, s.ended, action = C.provider_step(s.state, text, s.ctx())
        if action:
            q = s._quote(s.state); r = s.e.buy(s.person, q["id"], s.key, confirmed=q["must"], now=s.clock()) if "id" in q else q
            if "purchase" in r: s.bought = r["purchase"]; s.why = "approval" if r.get("asks") else "waiting"
            else: s.why = None; s.state["screen"], s.ended = "check", False; s.seen.clear()     # the price moved: the new one is shown first
        return s.page()
