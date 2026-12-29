"""LynkMarket's automations (section 7, blueprint 104): the two messages a person asks for (an item is back, or its price dropped) and regular orders. Registered in
catalog/automations.v1.json, run by LynkFlow on services/market.py and sent only by services/messages.py. Nobody is told who did not
ask for that item; each is told once for an item coming back and once for each lower price, by LynkOmni's own free ways (never a
text), and the business is never told who asked. No event carries a person."""

from core.brand_care import CARE


def register(flow, platform):
    k = platform.market

    def tell(kind, aid, signal, message, why):
        def run(f, m, p, now):
            due = k.alerts_due(m, kind, now); told = 0
            for a in due:
                if kind == "back_in_stock" and platform.person_side.waits(m, k.listings[a["listing"]].get("product"), a["buyer"]): continue      # their own waiting order tells them
                ref = f"{a['listing']}:{a['price']}:{a['asked']}"
                r = platform.notifier.notify(message, a["buyer"], ref, now, facts={"item": a["name"], "price": a["price"], "currency": a["currency"]}, record=a["listing"], lang=a["lang"], consent=True)
                told += r["state"] not in ("refused", "suppressed", "duplicate")
            for x in sorted({a["listing"] for a in due}):
                f.emit(m, signal, {"listing": x, "price": next(a["price"] for a in due if a["listing"] == x), "currency": k.listings[x]["currency"]}, aid, now)
            return {"told": told, "why": why} if due else None
        return run

    flow.handle("back-in-stock", tell("back_in_stock", "back-in-stock", "MarketItemBack", "item_back", "an item people asked about is back in stock: each is told once"))
    flow.handle("price-drop", tell("price_drop", "price-drop", "MarketPriceDropped", "item_price_drop", "the price of an item people asked about is lower: each is told once for each lower price"))

    def regular(f, m, p, now):
        """Regular orders: money moves only under the buyer's own instruction, and they are told every time, before and after."""
        done = k.regular_day(m, now)
        for d in done:
            platform.notifier.notify({"soon": "regular_order_soon", "placed": "regular_order_placed", "held": "regular_order_held"}[d["what"]], d["buyer"], f"{d['regular']}:{d['day']}:{d['what']}", now,
                                     facts={"day": d["day"], "total": d["total"], "currency": d["currency"], "why": d.get("why")}, record=d["regular"], lang=d["lang"])
        return {"soon": sum(d["what"] == "soon" for d in done), "placed": sum(d["what"] == "placed" for d in done), "held": sum(d["what"] == "held" for d in done), "why": "the buyers asked for these orders to repeat; each is told before and after"} if done else None

    flow.handle("regular-orders", regular)

    talk = platform.market_talk

    def question_asked(f, m, p, now):
        platform.notifier.notify("item_question", m, p["question_id"], now, facts={"item": k.listings[p["listing"]]["name"]}, record=p["listing"], business=m)
        return {"why": "a buyer asked a public question about one of the shop's items"}

    def question_answered(f, m, p, now):
        q = talk.questions.get(p["question_id"])
        if not q or not q["tell"]: return None
        platform.notifier.notify("item_answered", q["person"], f"{p['question_id']}:{p['by']}", now, facts={"item": k.listings[p["listing"]]["name"]}, record=p["listing"], consent=True)
        return {"why": "the person who asked ticked that they want to hear of an answer"}

    flow.handle("item-question-told", question_asked); flow.handle("item-answer-told", question_answered)

    ahead = platform.market_ahead

    def ahead_here(f, m, p, now):
        x = ahead.all.get(p["pre_order"])
        if not x or p["state"] != "arrived": return None
        platform.notifier.notify("ahead_item_here", x["person"], f"{x['id']}:here", now, facts={"item": k.listings[x["listing"]]["name"], "until": x["until"]}, record=x["listing"])
        return {"why": "an item this person ordered ahead is here and kept for them"}

    def ahead_moved(f, m, p, now):
        who = [x for x in ahead.all.values() if x["listing"] == p["listing"] and x["state"] == "waiting"]
        for x in who: platform.notifier.notify("ahead_day_moved", x["person"], f"{x['id']}:{p['day']}", now, facts={"item": k.listings[x["listing"]]["name"], "day": p["day"]}, record=x["listing"])
        return {"told": len(who), "why": "the shop moved the day an item goes on sale"} if who else None

    flow.handle("ahead-item-here", ahead_here); flow.handle("ahead-day-moved", ahead_moved)

    def carry_said(f, m, p, now):
        """The other side is told that a line waits, never which one: it is read on the order itself, while it is on its way."""
        o = k.orders.get(p["order_id"])
        if not o or o["step"] != "on_the_way": return None
        ref = f"{o['id']}:{p['n']}"
        if p["by"] == "carrier": platform.notifier.notify("carrier_line", o["buyer"], ref, now, record=o["id"])
        else: platform.notifier.notify("carrier_answer", m, ref, now, record=o["id"], business=m)
        return {"why": "the buyer and whoever brings the order reach each other without a number"}

    flow.handle("carry-line-told", carry_said)

    c = platform.brand_care

    def staff(m, kind, ref, now, facts, record):
        return platform.notifier.notify(kind, m, ref, now, facts=facts, record=record, business=m)

    def brand_asked(f, m, p, now):
        x = c.cases[p["case_id"]]; staff(m, "brand_question", x["id"], now, {"answer_by": x["at"] + CARE["answer_hours"] * 3600}, x["listing"])
        return {"why": "a brand's holder or the check at listing asks about one item; the shop can answer before people decide"}

    def brand_decided(f, m, p, now):
        x = c.cases[p["case_id"]]; staff(m, "brand_decided", f"{x['id']}:{p['state']}", now, {"state": p["state"]}, x["listing"])
        return {"why": "people at LynkOmni decided a question about a brand"}

    def brand_buyers(f, m, p, now):
        """A buyer hears it once, only after the shop's own time to ask again is over."""
        due = c.buyers_to_tell(now, m)
        for d in due: platform.notifier.notify("bought_item_removed", d["buyer"], f"{d['case']}:{d['order']}", now, facts={"item": d["name"]}, record=d["order"])
        return {"told": len(due), "why": "an item these people bought was removed for a brand; they can ask for their money back"} if due else None

    flow.handle("brand-question-told", brand_asked); flow.handle("brand-decision-told", brand_decided); flow.handle("removed-item-buyers", brand_buyers)

    def clock(kind, subjects, now):
        """LynkMarket's own clock: holds that ran out, orders and problems nobody answered in time, and the day's visit marks deleted."""
        if kind == "minutely": k.tick(now)
        return []

    flow.on_tick.append(clock)
