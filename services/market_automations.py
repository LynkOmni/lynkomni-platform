"""LynkMarket's two messages a person asks for (section 7, blueprint 104): an item is back, or its price dropped. Registered in
catalog/automations.v1.json, run by LynkFlow on services/market.py and sent only by services/messages.py. Nobody is told who did not
ask for that item; each is told once for an item coming back and once for each lower price, by LynkOmni's own free ways (never a
text), and the business is never told who asked. No event carries a person."""


def register(flow, platform):
    k = platform.market

    def tell(kind, aid, signal, message, why):
        def run(f, m, p, now):
            due = k.alerts_due(m, kind, now); told = 0
            for a in due:
                ref = f"{a['listing']}:{a['price']}:{a['asked']}"
                r = platform.notifier.notify(message, a["buyer"], ref, now, facts={"item": a["name"], "price": a["price"], "currency": a["currency"]}, record=a["listing"], lang=a["lang"], consent=True)
                told += r["state"] not in ("refused", "suppressed", "duplicate")
            for x in sorted({a["listing"] for a in due}):
                f.emit(m, signal, {"listing": x, "price": k.listings[x]["price"], "currency": k.listings[x]["currency"]}, aid, now)
            return {"told": told, "why": why} if due else None
        return run

    flow.handle("back-in-stock", tell("back_in_stock", "back-in-stock", "MarketItemBack", "item_back", "an item people asked about is back in stock: each is told once"))
    flow.handle("price-drop", tell("price_drop", "price-drop", "MarketPriceDropped", "item_price_drop", "the price of an item people asked about is lower: each is told once for each lower price"))
