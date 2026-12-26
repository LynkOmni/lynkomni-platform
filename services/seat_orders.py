"""Food and drinks brought to somebody's own place (LynkLayout, 47; section 8), on core/seat_orders.py: the cloud holds the list, so that two guests never both get the last one.

- The service that sold the place says whose ticket it is and where it sits (ticket) and when the event ends; without that answer nothing is ordered.
- LynkOmni never holds the money: online it goes to the business through the payment partner, whose own answer alone makes the order go to the kitchen; cash is taken by who brings it.
- Staff see the place and the things, never who sits there. What was sold goes to the business's own till and books through `sold`, once: the
  device of who brought it writes it as an ordinary LynkPOS sale (till), so stock, the day's close and the receipt all know it."""
import calendar
import json
import time

from core import seat_orders as SO
from contract.tools.validate_contract import uuid7
from services.improvements import Table
from services.layouts import MAY, Refused


TILL_AGAIN_S = 600                                                            # a sale its device never wrote (it broke, or was switched off) is given to another one after this long


class SeatOrders:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.o, s.m = platform, Table(db, "so_orders"), Table(db, "so_menus")
        s.ticket = lambda m, service, ref, person, ticket: None      # the service that sold it: {"place", "end"}, or None when it is not this person's
        s.sold = []                                                  # f(m, order): the till and the books of the business, once for each order that was brought
        platform.c.store.observers.append(s._till_heard)

    def _do(s, f, *a):
        try: return f(*a)
        except SO.Bad as e: raise Refused(str(e))

    @staticmethod
    def _at(m, service, ref): return f"{m}|{service}|{ref}"
    def _menu(s, at): return {k: dict(x) for k, x in ((s.m.get(at) or {}).get("items") or {}).items()}
    def _keep(s, at, items): s.m.put(at, {"items": items})
    def _list(s, at): return [o for _, o in s.o.items() if o["where"] == at]
    def _get(s, i):
        o = s.o.get(i)
        if o is None: raise Refused("none")
        return dict(o)

    def _staff(s, m, by, only=None):
        r = s.p.shared.role(m, by)
        if r is None or (only and r not in only): raise Refused("not_allowed")

    def offer(s, m, by, service, ref, items):
        """What is brought to the places there: {id: {"name", "price", "left"}}. An empty one ends it; what was ordered is still brought."""
        s._staff(m, by, MAY)
        if any(not isinstance(x, dict) or not str(x.get("name") or "").strip() or not SO._whole(x.get("price")) or not SO._whole(x.get("left")) for x in items.values()) or len(items) > 60: raise Refused("number")
        had = s._menu(s._at(m, service, ref)); s._keep(s._at(m, service, ref), {k: {"name": x["name"].strip()[:60], "price": x["price"], "left": x["left"], "product": x.get("product") or (had.get(k) or {}).get("product") or uuid7()} for k, x in items.items()})

    def menu(s, m, service, ref): return {k: {y: z for y, z in x.items() if y != "product"} for k, x in s._menu(s._at(m, service, ref)).items() if x["left"]}

    def order(s, m, service, ref, person, ticket, want, pay, key, now=None):
        """key: the page's own word, so that the same order sent twice is one."""
        t = int(time.time() if now is None else now); at, i = s._at(m, service, ref), f"{m}|{person}|{str(key)[:40]}"; had = s.o.get(i)
        if had is not None: return s._mine(had)
        x = s.ticket(m, service, ref, person, ticket)
        if not x: raise Refused("none")
        o, menu = s._do(SO.order, i, ticket, x["place"], want, s._menu(at), pay, t, x["end"]); s._keep(at, menu); s.o.put(i, {**o, "where": at, "m": m, "who": person, "end": x["end"], "returned": 0, "answers": [], "sale": uuid7(), "payment": uuid7(), "called": [[k, menu[k]["name"], menu[k]["product"]] for k, _, _ in o["items"]], "till": 0}); return s._mine(s.o.get(i))

    @staticmethod
    def _mine(o): return {k: json.loads(json.dumps(o[k])) for k in ("id", "place", "items", "total", "pay", "state", "at", "owed", "returned")}
    def mine(s, person): return sorted((s._mine(o) for _, o in s.o.items() if o["who"] == person), key=lambda o: (o["at"], o["id"]))

    def paid(s, i, answer, amount):
        """The payment partner's answer, written by the cloud alone; the same one twice counts once."""
        o = s._get(i)
        if answer in o["answers"]: return s._mine(o)
        n = s._do(SO.paid, o, amount); s.o.put(i, {**n, "answers": [*o["answers"], answer]}); return s._mine(s.o.get(i))

    def bring(s, m, by, service, ref):
        s._staff(m, by); menu = s._menu(s._at(m, service, ref)); return [{**x, "items": [[(menu.get(k) or {}).get("name") or k, n] for k, n in x["items"]]} for x in SO.to_bring(s._list(s._at(m, service, ref)))]

    def step(s, m, by, i, to, now=None):
        """Being made, brought, or it cannot be brought. Brought in cash: who brings it has taken the money."""
        s._staff(m, by); o = s._get(i)
        if o["m"] != m: raise Refused("none")
        t = int(time.time() if now is None else now); n, menu = s._do(SO.step, o, to, s._menu(o["where"])); s._keep(o["where"], menu); s.o.put(i, {**n, "by": by, **({"till": t} if to == "given" else {})})
        if to == "given":
            for f in s.sold: f(m, dict(s.o.get(i)))
            return s._sale(s.o.get(i)) if n["total"] else None

    # ---- the till (LynkPOS): what was brought is a sale like any other
    def _sale(s, o):
        """What the device writes: SaleRecorded and PaymentRecorded of the contract, with its own receipt number. The ids are the order's, so the same sale is never two."""
        cur = s.p.c.profile(o["m"])["currency"]; called = {k: (n, p) for k, n, p in o["called"]}
        lines = [{"line_no": j + 1, "product_id": called[k][1], "product_name": called[k][0], "quantity_milli": n * 1000, "unit_price": price, "discount": 0, "line_total": n * price} for j, (k, n, price) in enumerate(o["items"])]
        return {"sale": {"sale_id": o["sale"], "lines": lines, "subtotal": o["total"], "discount_total": 0, "tax_total": 0, "tax_mode": "none", "total": o["total"], "currency": cur},
                "payment": {"payment_id": o["payment"], "sale_id": o["sale"], "method": "cash" if o["pay"] == "cash" else "other", "amount": o["total"], "status": "cash_received" if o["pay"] == "cash" else "pending_confirmation", "currency": cur}}

    def unsold(s, m, by, now=None):
        """Sales whose device never wrote them: given once more, to the device that asks."""
        s._staff(m, by); t = int(time.time() if now is None else now); out = []
        for i, o in s.o.items():
            if o["m"] == m and o["state"] == "given" and o["till"] and t - o["till"] >= TILL_AGAIN_S and o["total"]: s.o.put(i, {**o, "till": t}); out.append(s._sale(o))
        return out

    def _till_heard(s, m, type_, payload, at):
        """The sale is in the log: it is not given out again, and money that the partner confirmed before is confirmed there too."""
        if type_ not in ("SaleRecorded", "PaymentRecorded"): return
        for i, o in s.o.items():
            if o["m"] != m or o.get("sale") != payload.get("sale_id"): continue
            if type_ == "SaleRecorded": s.o.put(i, {**o, "till": 0})
            elif o["pay"] == "online" and payload.get("payment_id") == o["payment"] and not o.get("told"):
                s.o.put(i, {**o, "told": True}); s.p.cloud.event(m, "PaymentStatusChanged", {"payment_id": o["payment"], "from_status": "pending_confirmation", "to_status": "confirmed", "source": "provider_callback"}, now=calendar.timegm(time.strptime(at, "%Y-%m-%dT%H:%M:%SZ")))
            return

    def moved(s, m, service, ref, ticket, place):
        for o in SO.moved(s._list(s._at(m, service, ref)), ticket, place): s.o.put(o["id"], o)

    def given_back(s, i, answer, amount):
        """The partner's answer to the money that goes back."""
        o = s._get(i)
        if answer in o["answers"]: return s._mine(o)
        if amount != o["owed"] - o["returned"] or not amount: raise Refused("number")
        s.o.put(i, {**o, "returned": o["returned"] + amount, "answers": [*o["answers"], answer]}); return s._mine(s.o.get(i))

    def tick(s, now):
        """Events that are over: what was never brought is owed back."""
        for at in {o["where"] for _, o in s.o.items() if o["end"] <= now and o["state"] in ("waiting", "paid", "making")}:
            l = [o for o in s._list(at) if o["end"] <= now]; out, menu = SO.close(l, s._menu(at)); s._keep(at, menu)
            for o in out: s.o.put(o["id"], o)
