"""LynkEssential's automations (build section 9, blueprint 85.4), registered in catalog/automations.v1.json, run by LynkFlow on
services/essential.py. Money moves only under the person's own capped instruction held by the licensed partner, and they are told every
time, before and after. LynkOmni's own free ways only, never a text. No event carries a number, a meter, an amount or a name."""


def register(flow, platform):
    k = platform.essential

    def note(message, person, ref, now, **kw): return platform.notifier.notify(message, person, ref, now, **kw)["state"] not in ("refused", "suppressed", "duplicate")

    def bill_due(f, person, p, now):
        due = k.bills_due(person, now); told = sum(note("bill_due", person, f"bill:{d['saved']}:{d['day']}", now, record=d["saved"], consent=True, facts={x: d[x] for x in ("day", "total", "currency")}) for d in due)
        mine = k.keep.reminders_for(person, now); ends = k.keep.plans_end(person, now)
        told += sum(note("bill_due", person, f"own:{d['id']}:{d['day']}", now, record=d["id"], consent=True, facts={"day": d["day"]}) for d in mine) + sum(note("bill_due", person, f"ends:{d['id']}:{d['day']}", now, record=d["id"], consent=True, facts={"day": d["day"]}) for d in ends)
        if (mine or ends) and not due: return {"told": told, "why": "a reminder the person wrote, or a plan of their own that ends within three days"}
        return {"told": told, "why": "a bill the person asked to be reminded of is due within three days, from the provider's own answer"} if due else None

    def top_up(f, person, p, now):
        d = k.top_up(person, p["watch_id"], now)
        if d is None: return None
        note("top_up_done" if d["what"] == "bought" else "top_up_held", person, f"topup:{p['watch_id']}:{int(now // 3600)}", now, record=p["watch_id"], facts={"total": d.get("total"), "currency": d.get("currency"), "why": d.get("why")})
        return {"what": d["what"], "why": "the balance is low and the person's own instruction covers it, inside their own monthly limit" if d["what"] == "bought" else "the instruction did not cover it, so the person decides"}

    def low(f, person, p, now):
        return {"told": 1, "why": "the supplier shares what is left, and it is under the line the person chose"} if note("usage_low", person, f"low:{p['watch_id']}:{int(now // 86400)}", now, record=p["watch_id"]) else None

    def split(f, person, p, now):
        told = sum(note("split_bill_share", who, f"split:{p['purchase_id']}:{who}", now, record=p["purchase_id"], facts={"share": n, "currency": k.buys[p["purchase_id"]]["currency"]}) for who, n in k.shares[p["purchase_id"]].items() if who != person)
        return {"asked": told, "why": "each person gets their own share only"}

    def best(f, person, p, now):
        rows = k.compare(p["service"], p["country"], p.get("size"), p.get("days"), now)
        return {"offer": rows[0]["id"], "why": "the least money for what was asked, across every provider here; what a provider pays LynkOmni is never looked at"} if rows else None

    def regular(kind, subjects, now):
        """Regular purchases: told three days before with the full amount, then bought only at or below it; otherwise the person is asked."""
        if kind != "daily": return []
        for d in k.regular_tick(now):
            note({"tell": "regular_purchase_soon", "go": "regular_purchase_placed"}.get(d["what"], "regular_purchase_held"), d["person"], f"{d['regular']}:{d['day']}:{d['what']}", now, record=d["regular"], facts={x: d[x] for x in ("day", "total", "currency")} | {"why": d["what"]})
        return []

    for aid, fn in {"bill-due-reminder": bill_due, "auto-top-up": top_up, "usage-low-alert": low, "split-bill-request": split, "best-value-suggest": best}.items(): flow.handle(aid, fn)
    flow.on_tick.append(regular)
