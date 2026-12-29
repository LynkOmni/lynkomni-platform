"""The code of a gate, the hours of an address and the lines with whoever brings an order of LynkMarket (services/my_addresses.py, services/market_carry.py)."""
import json
import os
import unittest
import uuid

T0, D = 1_800_000_000, 86400


class Carry(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.c = self.p.market, self.p.market_carry; self.m = str(uuid.uuid4()); self.n = 0
        self.p.business.create(self.m, "Shop", "shop", "KE", "KES", now=T0); self.k.set_shop(self.m, own={"rule": "fixed", "fee": 200, "by": "own_rider"}, place=[-1_286_000, 36_817_000])
        self.tea = self.k.put(self.m, "Tea", "pantry", 1000, on_hand_milli=30000, now=T0)

    def lend(self, oid, **more):
        """The order's own copy, as an order with a saved address gets it."""
        from core import my_data as M
        a = {"text": "12 Market Street", **M.address_details(more)}
        self.p.my_addresses.lent[oid] = {"person": "ana", "ref": self.p.vault.put("ana", "address", json.dumps(a)), "ends": None}

    def order(self, to="on_the_way"):
        self.n += 1; r = self.k.order("ana", self.m, [{"listing": self.tea, "qty_milli": 1000}], "delivery", "cash", 1200, f"k{self.n}", choice="own", metres=900, now=T0); oid = r["order"]
        for s in ("accepted", "ready", "on_the_way"):
            self.k.shop_moves(self.m, oid, s, now=T0 + 5)
            if s == to: break
        return oid

    def test_the_code_of_the_gate_is_seen_only_while_the_order_is_carried_and_goes_first(self):
        oid = self.order("ready"); self.lend(oid, door="2580#"); see = self.p.my_addresses.for_order
        self.assertEqual(see(oid, "deliverer", "ready"), {}); self.assertEqual(see(oid, "deliverer", "on_the_way")["door"], "2580#"); self.assertEqual(see(oid, "shop", "on_the_way"), {}); self.assertEqual(see(oid, "buyer", "ready")["door"], "2580#")
        self.p.my_addresses.ended(oid, T0); kept = see(oid, "buyer", "received"); self.assertNotIn("door", kept); self.assertEqual(kept["text"], "12 Market Street")
        self.assertNotIn("2580#", str([r for r in self.p.vault.db.execute("select * from pii_vault").fetchall()]))

    def test_a_time_when_nobody_is_at_the_address_is_refused_with_the_reason(self):
        w = self.p.market_wishes; w.set_times(self.m, {"hours": {str(d): [[480, 1200]] for d in range(1, 8)}, "slot": 60, "ahead": 7, "lead": 0}, now=T0)
        all_ = w.slots(self.m, T0); from core import market_times as MI
        there = {"days": [1, 2, 3, 4, 5], "from": 540, "to": 720}
        for s in all_[:80]:
            fits = MI.weekday(s[0]) <= 5 and 540 <= s[1] and s[2] <= 720
            self.assertEqual(w.problem(self.m, s, None, None, T0, there=there), None if fits else {"why": "nobody_there"})

    def test_lines_only_while_it_is_on_its_way_and_deleted_after(self):
        early = self.order("ready"); self.assertEqual(self.c.say(early, "ana", "coming", T0), {"refused": "not_now"})
        oid = self.order(); self.assertEqual(self.c.say(oid, self.m, "here", T0), {"said": "here"}); self.assertEqual(self.c.say(oid, self.m, "here", T0), {"refused": "twice"}); self.assertEqual(self.c.say(oid, "ana", "coming", T0), {"said": "coming"})
        self.assertEqual([x["by"] for x in self.c.lines(oid, "ana")], ["carrier", "buyer"])
        for who in ("ben", str(uuid.uuid4())): self.assertRaises(ValueError, self.c.say, oid, who, "here", T0); self.assertRaises(ValueError, self.c.lines, oid, who)
        self.assertRaises(ValueError, self.c.say, oid, "ana", "my number is 0700", T0)
        for i in range(20): self.c.say(oid, "ana", ("wait", "door")[i % 2], T0)
        self.assertEqual(sum(x["by"] == "buyer" for x in self.c.lines(oid, "ana")), 10); self.assertEqual(self.c.say(oid, "ana", "again", T0), {"refused": "full"})
        said = [e["payload"] for e in self.p.c.store.of(self.m, "CarryLineSaid")]; self.assertEqual(set(said[0]) - {"side"}, {"order_id", "by", "n"}); self.assertNotIn("coming", str(said))
        self.k.shop_moves(self.m, oid, "failed", self.k_fail()[0], now=T0 + 9); self.assertEqual(self.c.lines(oid, "ana"), [])

    def k_fail(self):
        from core import market as M
        return list(M.MARKET["orders"]["fail_reasons"])


if __name__ == "__main__":
    unittest.main()
