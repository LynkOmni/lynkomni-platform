"""The automations around a layout (LL piece 11; catalog/automations.v1.json layout-answer-waits, layout-fill-places, layout-work-good, layout-things-back; section 8). They tell
or ask, once each; they never send, offer, pay or complete anything themselves."""
from core import layout_money as LM
from core import layout_sell as LS
from services.improvements import Table

HELP, HOUR, DAY = LM.LM["helps"], 3600, 86400


class LayoutAutomations:
    def __init__(s, platform): s.p, s.t = platform, Table(platform.c.store.db, "la_told"); s.free = lambda now: []         # [business, event, day, free places]: from the service that sells them

    def _once(s, key, now, kind, who, ref, **facts):
        if s.t.get(key) is not None: return 0
        s.t.put(key, {"at": now}); s.p.notifier.notify(kind, who, key, now, record=ref, facts=facts); return 1

    def tick(s, now):
        t = int(now); n = 0; O = s.p.layout_orders
        for ref, r in list(O.o.items()):
            over = (r["last"] + 1) * DAY - LM.ZONE
            for p in r["order"]["parts"]:
                k = f"{ref}|{p['id']}"
                if p["state"] == "asked":
                    offer = s.p.layout_money.o.get(k)
                    if offer and t >= offer["at"] + HELP["answer_hours"] * HOUR and t < r["day"] * DAY: n += s._once(f"wait:{k}", t, "layout_answer_waits", p["seller"], k) + s._once(f"wait2:{k}", t, "layout_answer_waits", r["who"], ref)
                if p["state"] == "booked" and p["earning"] in ("E7", "E15") and t >= over + HELP["good_days"] * DAY: n += s._once(f"good:{k}", t, "layout_work_good", r["who"], k)
                if p["state"] in ("booked", "done") and p["earning"] == "E1h" and over <= t < over + 14 * DAY: n += s._once(f"back:{ref}", t, "layout_things_back", r["who"], ref)
        for m, event, day, free in s.free(t):
            if free > 0 and 0 < day * DAY - LM.ZONE - t <= HELP["fill_hours"] * HOUR and s.p.layout_links.on(m, "offered") and not any(x["m"] == m and x["day"] == day and x["on"] and x["kind"] in ("E5e", "E5t") for _, x in s.p.layout_sellers.t.items()):
                n += s._once(f"fill:{m}|{event}", t, "layout_fill_places", m, event, places=min(free, LS.SELL["most_places"]))
        return n
