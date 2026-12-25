"""Orders from other sales channels (services/outside_orders.py), with every figure worked by hand beside it."""
import json, time, unittest

from contract.tools.validate_contract import REGISTRY
from core import market as M
from jsonschema import Draft202012Validator as V
from tests.test_api_routes import Base


class Orders(Base):
    biz = "0190a000-0000-7000-8000-0000000000a1"; RICE, OIL = "01a00000-0000-7000-8000-000000000001", "01a00000-0000-7000-8000-000000000002"
    def setUp(self):
        super().setUp(); self.o = self.p.outside_orders; self.till = lambda t, x: self.p.c.store.append(self.biz, "till", t, x)
        for i, n in ((self.RICE, "Rice"), (self.OIL, "Oil")): self.till("ProductCreated", {"product_id": i, "name": n, "unit": "kg", "price": 1800, "track_stock": True, "currency": "RWF"})
        self.till("StockReceived", {"stock_receipt_id": "r1", "lines": [{"product_id": self.RICE, "quantity_milli": 10_000}]})
    def send(self, number="A-1", way="delivery", paid="elsewhere"):
        # 2.5 kg x 1,800 = 4,500 and 0.333 kg x 1,001 = 333.333, so 333: 4,833
        return self.ok("pos:orders.write", "POST", body={"channel": "Eats", "number": number, "way": way, "paid": paid, "lines": [{"product": self.RICE, "quantity_thousandths": 2500, "unit_minor": 1800}, {"product": self.OIL, "quantity_thousandths": 333, "unit_minor": 1001}]})
    def test_from_the_channel_to_the_till(self):
        r = self.send(); self.assertEqual((r["total_minor"], r["state"], r["answer_by"] - r["made_at"]), (4833, "placed", 3600)); d = self.o.desk(self.biz)[0]; self.assertEqual((d["from"], d["code"], d["next"]), ("Eats", "A-1", ["accepted", "refused"]))
        with self.assertRaises(ValueError): self.o.sale(self.biz, r["id"])                                  # not before it is ready
        for to in ("accepted", "ready", "on_the_way"): self.o.move(self.biz, r["id"], to)
        self.assertEqual(self.ask("pos:orders.write", "PATCH", f"/{r['id']}", {"state": "cancelled"})[0], 422, "the shop has it already")
        sale, pay = self.o.sale(self.biz, r["id"]); sale[1]["receipt_number_local"] = "T1-000001"
        for t, x in (sale, pay): self.assertEqual([y.message for y in V({**REGISTRY["events"][t]["payload"], "$defs": REGISTRY["$defs"]}).iter_errors(x)], [], t)
        self.assertEqual((sale[1]["total"], pay[1]["method"], pay[1]["status"]), (4833, "credit", "credit_open")); self.till(*sale); self.till(*pay)
        x = self.ok("pos:orders.read", tail=f"/{r['id']}"); self.assertEqual((x["state"], x["sale"]), ("received", sale[1]["sale_id"])); self.assertEqual([s["id"] for s in self.ok("pos:sales.read")["records"]], [sale[1]["sale_id"]], "counted once, as a sale")
        self.assertEqual([s["quantity_thousandths"] for s in self.ok("stock:stock.read")["records"] if s["id"] == self.RICE], [7_500])               # 10 less 2.5
        self.assertEqual([e["payload"]["state"] for e in self.p.c.store.of(self.biz, "OutsideOrderPlaced", "OutsideOrderMoved")], ["placed", "accepted", "prepared", "on_the_way", "received"]); self.assertEqual(self.p.tracking.t.state("market_order", r["id"]), "confirmed")
    def test_cash_joins_the_till_and_a_number_is_taken_once(self):
        r = self.send(way="pickup", paid="cash"); [self.o.move(self.biz, r["id"], x) for x in ("accepted", "ready")]; self.assertEqual([x[1].get("status") for x in self.o.sale(self.biz, r["id"])], [None, "cash_received"])
        with self.assertRaises(ValueError): self.o.move(self.biz, r["id"], "on_the_way")                         # somebody collects it
        b = {"channel": "Eats", "number": "A-1", "way": "pickup", "paid": "cash", "lines": [{"product": self.RICE, "quantity_thousandths": 1, "unit_minor": 1}]}; self.assertEqual(self.ask("pos:orders.write", "POST", body=b)[0], 422); self.assertEqual(self.ok("pos:orders.write", "POST", body={**b, "channel": "Other"})["total_minor"], 0)    # 0.001 x 1 rounds to nothing
        self.assertEqual(self.ask("pos:orders.write", "POST", body={**b, "number": "A-9", "lines": [{**b["lines"][0], "product": "none"}]})[0], 404); self.assertEqual(self.ask("pos:orders.write", "POST", body={**b, "number": "A-9", "customer": "Ama"})[0], 422, "nobody's name is taken")
    def test_refused_cancelled_and_not_answered(self):
        a, b, c = (self.send(f"A-{n}")["id"] for n in range(3))
        with self.assertRaises(ValueError): self.o.move(self.biz, a, "refused")
        self.assertEqual(self.o.move(self.biz, a, "refused", "out_of_stock")["why"], "out_of_stock"); self.assertEqual(self.ok("pos:orders.write", "PATCH", f"/{b}", {"state": "cancelled"})["state"], "cancelled"); self.assertEqual(self.ok("pos:orders.write", "PATCH", f"/{b}", {"state": "cancelled"})["state"], "cancelled")
        self.p.flow.tick("minutely", [], now=time.time() + M.ANSWER_S + 1); self.assertEqual([x["state"] for x in self.ok("pos:orders.read")["records"]], ["refused", "cancelled", "lapsed"]); self.assertEqual(self.ask("pos:orders.read", tail=f"/{a}", m="m2")[0], 403)
        h = self.d.add_endpoint(self.app, "dev", "live", "https://hooks.example.com/x", ["OutsideOrderMoved"], now=1); self.d.follow(self.biz); s = [json.loads(x) for (x,) in self.d.db.execute("select body from dv_sends where hook=?", (h["hook"],))]; self.assertNotIn("Eats", json.dumps(s))


if __name__ == "__main__": unittest.main()
