"""The map API (MAP, build table 120.12 row 11): a business's own places and areas, the price at a door, and every name that changed."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import api_fields as F, map_rules as R
from tests.test_api_routes import Base, T

c = lambda *l: [{"latitude_udeg": y, "longitude_udeg": x} for y, x in l]
BOX = lambda y, x, d: c((y, x), (y, x + d), (y + d, x + d), (y + d, x))


class Places(Base):
    def test_a_place_is_kept_changed_once_and_never_overwritten_blindly(self):
        s = self.ok("map:places.write", "POST", body=F.F["samples"]["map:places.write"]); self.assertEqual((s["name"], s["version"], s["public"]), ("Corner shop", 1, True))
        n = self.ok("map:places.write", "PATCH", f"/{s['id']}", {"version": 1, "landmark": "Next to the pharmacy"}); self.assertEqual((n["version"], n["name"], n["landmark"]), (2, "Corner shop", "Next to the pharmacy"))
        st, b = self.ask("map:places.write", "PATCH", f"/{s['id']}", {"version": 1, "name": "Old copy"}); self.assertEqual((st, "changed since" in b["error"]["message"]), (422, True)); self.assertEqual(self.ok("map:places.read", tail=f"/{s['id']}")["name"], "Corner shop")
        self.assertEqual(self.ask("map:places.write", "PATCH", "/none", {"version": 1})[0], 404); self.assertEqual(self.ask("map:places.write", "POST", body={**F.F["samples"]["map:places.write"], "latitude_udeg": 90_000_001})[0], 422)
    def test_another_business_never_sees_them_and_nothing_private_is_written_down(self):
        s = self.ok("map:places.write", "POST", body={**F.F["samples"]["map:places.write"], "name": "Quiet gate"}); self.ok("map:areas.write", "POST", body={**F.F["samples"]["map:areas.write"], "name": "Quiet area"})
        self.d.allow("m2", self.app, self.scopes, "m2", now=T); self.assertEqual(self.ok("map:places.read", m="m2")["records"], []); self.assertEqual(self.ask("map:places.read", tail=f"/{s['id']}", m="m2")[0], 404); self.assertEqual(self.ok("map:areas.read", m="m2")["records"], [])
        plain = " ".join(str(r) for t in ("map_place", "map_shape", "events") for r in self.p.c.store.db.execute(f"select * from {t}")); self.assertNotIn("Quiet", plain); self.assertNotIn("36817223", plain); self.assertNotIn("36810000", plain)


class Areas(Base):
    def setUp(self):
        super().setUp(); self.p.billing.set_plan("m1", "lynkmap", "plus")
    def add(self, name, points, price=None, cur=None, kind="delivery"): return self.ok("map:areas.write", "POST", body={"kind": kind, "name": name, "points": points, **({"price_minor": price, "currency": cur} if price is not None else {})})
    def door(self, y, x, cur=""): return self.ok("map:areas.read", tail=f"?at={y},{x}{cur}")["records"]
    def test_the_cheaper_area_counts_a_no_go_area_wins_and_outside_is_nothing(self):
        # A big area for 300 and a small one inside it for 150; a no-go square inside the small one.
        self.add("Big", BOX(0, 0, 1000), 300, "KES"); small = self.add("Small", BOX(400, 400, 200), 150, "KES"); self.add("Works", BOX(480, 480, 20), kind="no_go")
        self.assertEqual([a["name"] for a in self.door(100, 100)], ["Big"]); self.assertEqual([(a["name"], a["price_minor"]) for a in self.door(450, 450)], [("Small", 150)]); self.assertEqual([a["kind"] for a in self.door(490, 490)], ["no_go"])
        self.assertEqual(self.door(1001, 5), []); self.assertEqual([a["name"] for a in self.door(1000, 5)], ["Big"], "on the edge is inside")
        self.ok("map:areas.write", "PATCH", f"/{small['id']}", {"price_minor": 350}); self.assertEqual([a["name"] for a in self.door(450, 450)], ["Big"], "300 is now the cheaper one")
        off = self.ok("map:areas.write", "PATCH", f"/{small['id']}", {"state": "off"}); self.assertEqual((off["state"], off["version"], off["price_minor"]), ("off", 3, 350))
    def test_two_currencies_are_never_compared(self):
        self.add("Shillings", BOX(0, 0, 100), 300, "KES"); self.add("Francs", BOX(0, 0, 100), 100, "RWF"); self.assertEqual(self.door(50, 50), [], "which money must be said"); self.assertEqual([a["name"] for a in self.door(50, 50, "&currency=KES")], ["Shillings"])
        self.assertEqual(self.ask("map:areas.read", tail="?at=here")[0], 422)
    def test_across_the_date_line(self):
        self.add("Fiji side", c((0, 179_999_000), (0, -179_999_000), (1000, -179_999_000), (1000, 179_999_000)), 5, "FJD"); self.assertEqual(len(self.door(500, 179_999_900)), 1); self.assertEqual(len(self.door(500, -179_999_900)), 1); self.assertEqual(self.door(500, 0), [])
    def test_a_crossing_edge_and_a_wrong_price_are_refused_in_plain_words(self):
        for points, price, cur, word in ((c((0, 0), (10, 10), (0, 10), (10, 0)), 1, "KES", "crosses"), (c((0, 0), (0, 5), (0, 9)), 1, "KES", "crosses"), (BOX(0, 0, 10), None, None, "price"), (BOX(0, 0, 10), 1, "kes", "price")):
            s, b = self.ask("map:areas.write", "POST", body={"kind": "delivery", "name": "x", "points": points, "price_minor": price, "currency": cur}); self.assertEqual((s, word in b["error"]["message"]), (422, True), b)
    def test_the_plan_holds_so_many_areas_and_one_switched_off_makes_room(self):
        self.p.billing.set_plan("m1", "lynkmap", "free"); a = self.add("One", BOX(0, 0, 10), 1, "KES"); s, b = self.ask("map:areas.write", "POST", body={"kind": "sales", "name": "Two", "points": BOX(0, 0, 10)}); self.assertEqual((s, "plan" in b["error"]["message"]), (422, True))
        self.ok("map:areas.write", "PATCH", f"/{a['id']}", {"state": "off"}); self.add("Two", BOX(0, 0, 10), kind="sales")


class Names(Base):
    def setUp(self):
        super().setUp(); m = self.m = self.p.map_cloud; day = 86400; m.know("st1", "street", now=T)
        for i, (name, lang) in enumerate((("Old Road", "en"), ("New Road", "en"), ("Nouvelle rue", "fr"))): m.say_name("st1", lang, name, "official", "council", from_day=f"2027-0{i + 1}-15", now=T + i * 60 * day)     # T is 15 January 2027
    def test_the_name_of_a_day_and_everything_since_a_number(self):
        r = self.ok("map:maps.read")["records"]; self.assertEqual([(x["id"], x["name"], x["from_day"]) for x in r], [("1", "Old Road", "2027-01-15"), ("2", "New Road", "2027-02-15"), ("3", "Nouvelle rue", "2027-03-15")])
        on = lambda d, l="en": [x["name"] for x in self.ok("map:maps.read", tail=f"?place=st1&day={d}&lang={l}")["records"]]
        self.assertEqual([on("2027-01-14"), on("2027-02-14"), on("2027-02-15"), on("2027-04-01"), on("2027-04-01", "fr")], [[], ["Old Road"], ["New Road"], ["New Road"], ["Nouvelle rue"]], "each language on its own")
        self.assertEqual([x["id"] for x in self.ok("map:maps.read", tail="?after=1")["records"]], ["2", "3"]); self.assertNotIn("council", str(r), "never who said it")
    def test_a_name_that_waits_is_never_given_out(self):
        self.m.say_name("st1", "en", "Funny Road", "person", "p1", now=T + 90 * 86400); self.assertEqual(len(self.ok("map:maps.read")["records"]), 3); self.assertEqual(self.ask("map:maps.read", "POST", body={"x": 1})[0], 405)


class Shape(unittest.TestCase):
    def test_a_real_street_corner_shape_is_fine(self):
        L = [(0, 0), (0, 30), (10, 30), (10, 10), (30, 10), (30, 0)]; self.assertFalse(R.area_crosses(L)); self.assertTrue(R.area_crosses([*L[:4], (-5, 10), (30, 0)]))


if __name__ == "__main__": unittest.main()
