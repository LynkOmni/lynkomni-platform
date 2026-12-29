"""How much of each product a business has, read from its event log (the log is the source of truth). One place, so the API
(services/api_routes.py) and LynkStock's automations (services/shop_automations.py) never say two different things."""
TYPES = ("StockReceived", "StockAdjusted", "StockCounted", "SaleRecorded", "SaleVoided", "ReturnRecorded")


def moves(events):
    """Every change as (event, product, thousandths), oldest first. A count moves by its difference, so sales made meanwhile stay counted."""
    lines, gone = {}, set()
    for e in events:
        x, t = e["payload"], e["type"]
        if t == "StockReceived":
            yield from ((e, l["product_id"], l["quantity_milli"]) for l in x["lines"])
        elif t == "StockAdjusted":
            yield e, x["product_id"], x["delta_milli"]
        elif t == "StockCounted":
            yield e, x["product_id"], x["counted_milli"] - x["device_view_milli"]
        elif t == "SaleRecorded":
            lines[x.get("sale_id")] = x.get("lines", [])          # a sale rung up as one amount moves no stock
            yield from ((e, l["product_id"], -l["quantity_milli"]) for l in x.get("lines", []))
        elif t == "SaleVoided" and x["sale_id"] in lines and x["sale_id"] not in gone:
            gone.add(x["sale_id"])
            yield from ((e, l["product_id"], l["quantity_milli"]) for l in lines[x["sale_id"]])
        elif t == "ReturnRecorded":
            yield from ((e, l["product_id"], l["quantity_milli"]) for l in x["lines"] if l["restock"])


def levels(store, m):
    out = {}
    for _, product, n in moves(store.of(m, *TYPES)):
        out[product] = out.get(product, 0) + n
    return out
