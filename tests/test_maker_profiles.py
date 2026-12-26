"""Device profiles from makers and developers (DRIVER UPDATE D32 and D57; build section 11)."""
import json, os, unittest
from core import drivers, hardware as H, maker_profiles as K
from services.platform import Platform
from tools import hardware_vectors as V


class Rules(unittest.TestCase):
    def test_by_hand(self):
        r = {"from": 7, "length": 8, "decimals": 0, "unit": "kg"}
        self.assertEqual([K.read(r, x) for x in ("ST,GS,   1.250kg", "ST,GS,   0.005kg", "ST,GS,  -1.250kg", "ST,GS")], [1250, 5, None, None])
        self.assertEqual(K.read({"from": 1, "length": 4, "decimals": 2, "unit": "lb"}, "0100"), 454)            # one pound is 453.59237 g
        self.assertEqual(K.read({"from": 1, "length": 4, "decimals": 2, "unit": "oz"}, "0100"), 28)             # one ounce is 28.349523125 g
    def test_money_law_doors_and_power_are_never_a_makers_profile(self):
        self.assertEqual(set(K.M["kinds"]) & set(drivers.REGISTER["no_shortcut"]), set()); self.assertFalse({"cash_drawer", "cash_acceptor", "pump_controller", "ev_charger"} & set(K.M["kinds"]))
        for k in K.M["kinds"]: self.assertLessEqual(set(next(x for x in drivers.REGISTER["kinds"] if x["id"] == k)["connections"]), {"usb", "bluetooth", "network", "serial", "audio_jack"})


class Cloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.d = self.p.developers; self.m = self.d.makers; self.d.hub.staff = lambda who: who.startswith("lk")
        self.app = self.d.create_app("ana", "Acme devices", ["stock:stock.read"]); self.app = self.app if isinstance(self.app, str) else self.app["app"]
    def test_from_the_makers_desk_to_a_shop(self):
        i = self.m.save(self.app, "ana", V.SCALE)
        with self.assertRaises(ValueError): self.m.send(i, "ana")
        self.assertTrue(K.passed(self.m.self_test(i, "ana"))); self.m.save(self.app, "ana", {**V.SCALE, "model": "S-2"}, i)
        with self.assertRaises(ValueError): self.m.send(i, "ana")
        self.m.self_test(i, "ana"); self.m.send(i, "ana"); self.assertIsNone(self.m.for_model("shop", "Acme", "S-2"), "nobody gets it before the check")
        for who in ("ana", "bob"):
            with self.assertRaises(PermissionError): self.m.look(i, who, True)
        with self.assertRaises(ValueError): self.m.look(i, "lk1", False)
        self.assertEqual(self.m.look(i, "lk1", True), "listed"); got = self.m.for_model("shop", "acme", "s-2 "); self.assertEqual(H.abilities(got)["read"], V.SCALE["read"]); self.assertFalse(H.abilities(got)["plain"])
        self.assertEqual([x["model"] for x in self.m.works_with()], ["S-2"])
        self.m.save(self.app, "ana", {**V.SCALE, "model": "S-2", "ways": ["bluetooth"]}, i); self.assertIsNotNone(self.m.for_model("shop", "Acme", "S-2"), "a change waits; what was checked stays in use")
        for n in range(3): self.m.for_model(f"shop{n}", "Acme", "S-2")
        self.assertIsNone(self.m.used(i, "ana"), "four businesses: not shown"); self.m.for_model("shop9", "Acme", "S-2"); self.m.for_model("shop9", "Acme", "S-2"); self.assertEqual(self.m.used(i, "ana"), 5)
        self.m.pause(i, "lk1", "The maker called it back"); self.assertIsNone(self.m.for_model("shop", "Acme", "S-2")); self.assertEqual(self.m.works_with(), [])
    def test_a_name_belongs_to_the_first(self):
        i = self.m.save(self.app, "ana", V.PRINT); self.m.self_test(i, "ana"); self.m.send(i, "ana"); j = self.m.save(self.app, "ana", {**V.PRINT, "maker": "ACME"}); self.assertFalse(self.m.self_test(j, "ana")["free"])


if __name__ == "__main__": unittest.main()
