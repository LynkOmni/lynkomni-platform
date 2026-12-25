"""Orders from other sales channels (LynkAPI, build section 11): a food delivery app, an online shop or a phone order system sends an order; a person of
the shop accepts or refuses it, on the same steps, reasons and answer time as a LynkMarket order (core/market.py). The order is handed over by an
ordinary sale at a till, marked with the order's number (intake_id), so the shop's books, stock and till count it once and only then. What the
customer already paid on the channel is money the channel owes the shop (credit), never money LynkOmni saw. The channel never sends who bought: no
name, contact or address is taken."""
import json, time

from contract.tools.validate_contract import uuid7
from core import market as M
from core.api_fields import order_says


class OutsideOrders:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.db.execute("create table if not exists oo_orders(id text primary key, business text, channel text, ref text, doc text, unique(business, channel, ref))")
        platform.c.store.observers.append(s._heard)

    def _get(s, m, i):
        r = s.db.execute("select doc from oo_orders where id=? and business=?", (i, m)).fetchone()
        if not r: raise KeyError("there is no such record")
        return json.loads(r[0])
    def _put(s, m, o): s.db.execute("update oo_orders set doc=? where id=? and business=?", (json.dumps(o, ensure_ascii=False), o["id"], m)); s.db.commit()
    def of(s, m): return [json.loads(r[0]) for r in s.db.execute("select doc from oo_orders where business=? order by rowid", (m,))]

    def place(s, m, channel, ref, way, paid, lines, now=None):
        """One order, once: a channel's number is never taken twice (a request sent again with its own repeat key gets the first answer)."""
        t = int(time.time() if now is None else now); have = s.p.outside_goods.known(m); why = order_says(channel, ref, lines)
        if why: raise ValueError(why)
        for l in lines:
            if l["product"] not in have or have[l["product"]]["archived"]: raise KeyError("there is no such product")
        rows = [{"product": l["product"], "name": have[l["product"]]["name"], "quantity_thousandths": l["quantity_thousandths"], "unit_minor": l["unit_minor"], "total_minor": M.line_value({"qty_milli": l["quantity_thousandths"], "price": l["unit_minor"]})} for l in lines]
        if s.db.execute("select 1 from oo_orders where business=? and channel=? and ref=?", (m, channel, ref)).fetchone(): raise ValueError("this channel sent this number already")
        o = {"id": uuid7(), "channel": channel, "ref": ref, "way": way, "paid": paid, "lines": rows, "total_minor": sum(x["total_minor"] for x in rows), "currency": s.p.outside_goods.currency(m), "step": "placed", "why": None, "at": t, "changed": t, "sale": None}
        s.db.execute("insert into oo_orders values(?,?,?,?,?)", (o["id"], m, channel, ref, json.dumps(o, ensure_ascii=False))); s.db.commit()
        s.p.cloud.signal(m, "OutsideOrderPlaced", {"state": "placed", "order_id": o["id"], "way": way, "total": o["total_minor"], "currency": o["currency"], "lines": len(rows)}, now=t); return o
    def _to(s, m, o, to, why, t):
        o.update(step=to, why=why, changed=int(t)); s._put(m, o); s.p.cloud.signal(m, "OutsideOrderMoved", {"state": "prepared" if to == "ready" and o["way"] == "delivery" else to, "order_id": o["id"], "to": to, "reason": why}, now=t); return o
    def move(s, m, i, to, reason=None, now=None):
        """The shop accepts, refuses, makes ready, sends out or says it could not be handed over. Only a sale at a till hands it over."""
        t = time.time() if now is None else now; o = s._get(m, i)
        if M.may_move(o["step"], to, "shop") or to == "on_the_way" and o["way"] != "delivery": raise ValueError("this order cannot move that way")
        if to in ("refused", "failed") and reason not in M.ORDERS["refuse_reasons" if to == "refused" else "fail_reasons"]: raise ValueError("choose a reason")
        return s._to(m, o, to, reason, t)
    def cancel(s, m, i, now=None):
        """The channel takes an order back: only while the shop has not accepted it."""
        o = s._get(m, i)
        if o["step"] == "cancelled": return o
        if M.may_move(o["step"], "cancelled", "buyer"): raise ValueError("the shop has this order already: ask the shop")
        return s._to(m, o, "cancelled", None, time.time() if now is None else now)
    def tick(s, m, now):
        """An order nobody answered in time ends by itself, so the channel can tell its customer."""
        out = [s._to(m, o, "lapsed", None, now)["id"] for o in s.of(m) if o["step"] == "placed" and now >= o["at"] + M.ANSWER_S]; return out

    def sale(s, m, i):
        """What the till writes when it hands the order over: the sale and how it was paid. Cash joins the till's own cash; what the channel took is
        owed by the channel until it pays the shop."""
        o = s._get(m, i)
        if o["step"] not in ("ready", "on_the_way"): raise ValueError("this order is not ready to be handed over")
        sid = uuid7(); total = o["total_minor"]; lines = [{"line_no": n, "product_id": l["product"], "product_name": l["name"], "quantity_milli": l["quantity_thousandths"], "unit_price": l["unit_minor"], "discount": 0, "line_total": l["total_minor"]} for n, l in enumerate(o["lines"], 1)]
        return [["SaleRecorded", {"sale_id": sid, "lines": lines, "subtotal": total, "discount_total": 0, "tax_total": 0, "tax_mode": "none", "total": total, "currency": o["currency"], "intake_id": i}],
                ["PaymentRecorded", {"payment_id": uuid7(), "sale_id": sid, "method": "cash" if o["paid"] == "cash" else "credit", "amount": total, "status": "cash_received" if o["paid"] == "cash" else "credit_open", "currency": o["currency"], "intake_id": i}]]
    def _heard(s, m, type_, payload, ts):
        if type_ != "SaleRecorded" or not payload.get("intake_id"): return
        try: o = s._get(m, payload["intake_id"])
        except KeyError: return                                                        # a sale from a checked file, not from a channel
        if o["step"] not in ("received", "refused", "cancelled", "lapsed", "failed"): o["sale"] = payload["sale_id"]; s._to(m, o, "received", None, time.time())

    def desk(s, m):
        """The shop's list, on the same fields as its LynkMarket orders, with what it may do next."""
        return [{"id": o["id"], "code": o["ref"], "from": o["channel"], "step": o["step"], "way": o["way"], "cash": o["paid"] == "cash", "total": o["total_minor"], "currency": o["currency"], "at": o["at"], "why": o["why"], "answer_by": o["at"] + M.ANSWER_S if o["step"] == "placed" else None,
                 "next": M.shop_next(o["step"], o["way"]), "lines": [{"name": l["name"], "qty_milli": l["quantity_thousandths"], "price": l["unit_minor"]} for l in o["lines"]]} for o in s.of(m)]


def register(flow, p):
    def clock(kind, subjects, now):
        """The answer time of orders from other channels."""
        if kind == "minutely": [p.outside_orders.tick(m, now) for (m,) in p.c.store.db.execute("select distinct business from oo_orders").fetchall()]
        return []
    flow.on_tick.append(clock)
