"""LynkMap in the cloud (MAP, section 7B): places on every device, links and shares that end, road news, corrections, changed names, and
the nine automations. Every expected figure is worked by hand."""
import json
import os
import unittest
import uuid

from core import map_rules as R
from core.permissions import REG, place_says
from services.platform import Platform

T0 = 1_798_102_800          # 24 December 2026, 09:00 UTC
DAY = 86400
AT = [-1_284_100, 36_821_900]


class Rules(unittest.TestCase):
    def test_road_news_warns_stands_fades_and_ends(self):
        r = lambda by, t, **k: {"road": "r1", "kind": "flood", "t": t, "by": by, **k}
        self.assertEqual(R.road_news([r("a", 100)], 700), [{"road": "r1", "kind": "flood", "t": 100, "state": "warns", "age_s": 600}])
        self.assertEqual(R.road_news([r("a", 100), r("a", 200)], 700)[0]["state"], "warns")           # one person twice is still one
        self.assertEqual(R.road_news([r("a", 100), r("b", 200)], 700)[0]["state"], "stands")
        self.assertEqual(R.road_news([r("a", 100), r("b", 200)], 200 + 21_600), [])                   # a flood lives six hours
        gone = [r("c", 300, gone=1), r("d", 310, gone=1)]
        self.assertEqual(R.road_news([r("a", 100), r("b", 200)] + gone[:1], 700)[0]["state"], "stands")
        self.assertEqual(R.road_news([r("a", 100), r("b", 200)] + gone, 700), [])

    def test_who_may_change_a_name(self):
        q = 3 * DAY
        self.assertEqual(R.name_step("country", "person", 99, [], 0, 9 * DAY), "refused")
        self.assertEqual(R.name_step("country", "official", 1, ["a"], 0, 0), "checking"); self.assertEqual(R.name_step("country", "official", 1, ["a", "b"], 0, 0), "live")
        self.assertEqual(R.name_step("street", "official", 1, [], 0, 0), "live")
        self.assertEqual(R.name_step("street", "open_map", 1, [], 0, q - 1), "waiting"); self.assertEqual(R.name_step("street", "open_map", 1, [], 0, q), "live")
        self.assertEqual(R.name_step("street", "person", 4, [], 0, 0), "waiting"); self.assertEqual(R.name_step("street", "person", 5, [], 0, 0), "live")
        self.assertEqual(R.name_step("town", "person", 5, [], 0, 0), "checking")

    def test_every_reason_a_position_is_missing_is_told_apart(self):
        self.assertEqual([place_says("allowed", 0, a) for a in (8, 60, 61)], ["here", "here", "rough"])
        self.assertEqual(place_says("allowed", 0, 8, precise=False), "approximate_only")
        self.assertEqual(place_says("allowed", 0, 8, background=True, scope="while_using"), "only_while_open")
        self.assertEqual([place_says("ask", 1), place_says("blocked"), place_says("allowed", 2), place_says("allowed", 3), place_says("not_on_device")], ["refused", "blocked", "switched_off", "not_found", "not_on_device"])
        self.assertTrue(set(REG["place"]["guides"]) < set(REG["place"]["finds_near"]) < set(REG["place"]["says"]))


class OnThePlatform(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0); self.c = self.p.map_cloud

    def ran(self, subject, aid): return [x["did"] for x in self.p.flow.history(subject, 500) if x["automation"] == aid]

    def test_places_lists_and_a_clash(self):
        a = self.c.put("ama", "home", "Home", AT, "Blue gate", now=T0); self.assertEqual((a["version"], a["at"], a["landmark"]), (1, AT, "Blue gate"))
        b = self.c.put("ama", "home", "Home", AT, "Green gate", place_id=a["place_id"], version=1, now=T0 + 5); self.assertEqual(b["version"], 2)
        late = self.c.put("ama", "home", "Old phone", AT, place_id=a["place_id"], version=1, now=T0 + 9); self.assertTrue(late["clash"]); self.assertEqual(late["landmark"], "Green gate")
        self.assertIsNone(self.c.get("kofi", a["place_id"]))                                             # nobody else reads it
        self.c.in_list("ama", "Weekend", a["place_id"]); self.assertEqual(self.c.lists("ama"), {"Weekend": [a["place_id"]]})
        raw = " ".join(str(r) for t in ("map_place", "map_list", "map_link") for r in self.c.db.execute(f"select * from {t}")); self.assertNotIn("36821900", raw); self.assertNotIn("Green", raw)
        self.assertTrue(self.c.remove("ama", a["place_id"])); self.assertEqual((self.c.places("ama"), self.c.lists("ama")), ([], {}))
        self.assertEqual(self.c.db.execute("select count(*) from pii_vault where subject='ama'").fetchone()[0], 0)
        self.c.put(self.m, "shop", "Safi", AT, "Market", public=True, now=T0); self.c.put(self.m, "warehouse", "Depot", AT, now=T0); self.assertEqual([x["name"] for x in self.c.shown(self.m)], ["Safi"])
        for bad in (("", AT), ("x", [91_000_000, 0]), ("x", [1.5, 2])):
            with self.assertRaises(ValueError): self.c.put("ama", "home", *bad, now=T0)

    def test_a_business_puts_itself_on_the_map_and_takes_itself_off(self):
        box, c = [-90_000_000, -180_000_000, 90_000_000, 180_000_000], self.c; a = c.put(self.m, "shop", "Safi", AT, "Market", public=True, now=T0)["place_id"]; b = c.put(self.m, "warehouse", "Depot", AT, now=T0)["place_id"]
        self.assertEqual(c.businesses(box), []); self.assertTrue(c.on_the_map(self.m, a, ["bread", " cakes "], [{"day": 1, "open": 480, "close": 1020}]))
        self.assertEqual(c.businesses(box, lambda m: (6, 27) if m == self.m else (0, 0)), [{"id": a, "name": "Safi", "at": AT, "offers": ["bread", "cakes"], "hours": [{"day": 1, "open": 480, "close": 1020}], "reviews": 6, "stars_sum": 27}])
        self.assertEqual(c.businesses([80_000_000, 0, 81_000_000, 1]), [])
        for bad in ((b, ["x"], None), (a, [], None), (a, ["y" * 41], None), (a, ["x"], [{"day": 7, "open": 0, "close": 1}]), (a, ["x"], [{"day": 1, "open": 9, "close": 9}])):
            with self.assertRaises(ValueError): c.on_the_map(self.m, *bad)
        self.assertFalse(c.on_the_map(self.m, a, None)); self.assertEqual(c.businesses(box), []); c.on_the_map(self.m, a, ["bread"]); c.put(self.m, "shop", "Safi", AT, "Market", public=False, place_id=a, now=T0); self.assertEqual(c.businesses(box), [], "no longer shown is no longer on the map")

    def test_a_photo_of_the_gate_goes_with_the_link_and_with_the_place(self):
        from services.images import PictureRefused
        from tools import picture_samples as S
        good = S.png_bytes(S.product(800))
        a = self.c.put("ama", "home", "Home", AT, "Blue gate", now=T0)["place_id"]; code = self.c.link("ama", a, 2, now=T0)["url"].split("#")[1]; self.assertNotIn("photo", self.c.open_link(code, now=T0))
        one = self.c.photo("ama", a, good); self.assertEqual(self.c.open_link(code, now=T0)["photo"], one["picture_id"]); two = self.c.photo("ama", a, good); self.assertEqual(self.c.open_link(code, now=T0)["photo"], two["picture_id"])
        with self.assertRaises(LookupError): self.c.photo("eve", a, good)
        with self.assertRaises(PictureRefused): self.c.photo("ama", a, b"not a picture")
        numbered = S.png_bytes(S.with_text(S.scene(800, 800), "SALE 50% OFF", (100, 336), 80))
        with self.assertRaises(PictureRefused): self.c.photo("ama", a, numbered)
        held = self.c.photo("ama", a, numbered, ask=True); self.assertEqual(held["state"], "accepted"); self.assertNotIn("photo", self.c.open_link(code, now=T0))
        self.p.images.decide(held["picture_id"], True, "staff1"); self.assertEqual(self.c.open_link(code, now=T0)["photo"], held["picture_id"])
        self.c.remove("ama", a); self.assertEqual(self.p.images.shown("ama", "gate_photo", a), [])

    def test_a_link_ends_by_itself_and_its_code_is_never_kept(self):
        a = self.c.put("ama", "home", "Home", AT, "Blue gate", now=T0); l = self.c.link("ama", a["place_id"], 2, now=T0); code = l["url"].split("#")[1]
        self.assertEqual(l["ends"], T0 + 172_800); self.assertEqual(self.c.open_link(code, now=T0 + 172_799), {"name": "Home", "at": AT, "landmark": "Blue gate"}); self.assertIsNone(self.c.open_link(code, now=T0 + 172_800))
        self.assertNotIn(code, str(self.c.db.execute("select * from map_link").fetchall())); again = self.c.link("ama", a["place_id"], now=T0)["url"].split("#")[1]; self.assertEqual(self.c.stop_links("ama", a["place_id"]), 2); self.assertIsNone(self.c.open_link(again, now=T0 + 1))

    def test_a_shared_position_is_seen_by_those_named_only_and_is_gone_at_the_end(self):
        x = self.c.share_me("ama", ["kofi"], 900, now=T0); s = x["share_id"]; self.assertTrue(self.c.i_am("ama", s, AT, now=T0 + 10)); self.assertFalse(self.c.i_am("kofi", s, AT, now=T0 + 10))
        self.assertEqual(self.c.where_is("kofi", s, now=T0 + 40), {"at": AT, "age_s": 30, "ends": T0 + 900}); self.assertIsNone(self.c.where_is("eve", s, now=T0 + 40))
        self.p.flow.tick("minutely", ["lynkmap"], now=T0 + 899); self.assertEqual(self.ran("lynkmap", "map-share-ends"), [])
        self.p.flow.tick("minutely", ["lynkmap"], now=T0 + 960); self.assertEqual(self.ran("lynkmap", "map-share-ends"), [{"ended": 1}]); self.assertEqual(self.c.last, {}); self.assertIsNone(self.c.where_is("kofi", s, now=T0 + 960))
        y = self.c.share_me("ama", ["kofi"], 900, now=T0)["share_id"]; self.c.i_am("ama", y, AT, now=T0); self.assertTrue(self.c.stop_me("ama", y)); self.assertIsNone(self.c.where_is("kofi", y, now=T0 + 1))
        for bad in ((["ama"], 900), (["kofi"], 30), (["kofi"], 86_401)):
            with self.assertRaises(ValueError): self.c.share_me("ama", *bad, now=T0)

    def test_traffic_needs_five_who_said_yes_keeps_nobody_and_is_gone_in_minutes(self):
        self.assertFalse(self.c.passed("ama", "e1", True, "car", 5_000, now=T0)); box = [-1_300_000, 36_800_000, -1_200_000, 36_900_000]
        for i in range(5): self.c.share_speed(f"p{i}")
        for i in range(4): self.assertTrue(self.c.passed(f"p{i}", "e1", True, "car", 5_000 + i * 100, now=T0 + i))
        self.c.passed("p0", "e1", True, "car", 5_050, now=T0 + 9); self.assertEqual(self.c.traffic("KE", box, ["e1"], now=T0 + 10), {})      # one person twice is still one
        self.c.passed("p4", "e1", True, "bus", 9_000, now=T0 + 10); self.assertEqual(self.c.traffic("KE", box, ["e1"], now=T0 + 20), {"e1>big": {"mms": 5_200, "vehicles": 5, "age_s": 10, "source": "LynkOmni"}})
        self.assertEqual(self.c.traffic("KE", box, ["e"], now=T0 + 20), {}); self.assertNotIn("p0", str(self.c.db.execute("select * from map_pass").fetchall()))
        for bad in ((0, "car"), (60_001, "car"), (5_000, "walk"), (5.5, "car")): self.assertFalse(self.c.passed("p0", "e1", True, bad[1], bad[0], now=T0 + 20))
        self.c.share_speed("p4", False); self.assertEqual(self.c.traffic("KE", box, ["e1"], now=T0 + 20), {}); self.c.passed("p1", "e2", False, "car", 5_000, now=T0 + 2_000)
        self.assertEqual(self.c.db.execute("select count(*) from map_pass").fetchone()[0], 1)

    def test_a_traffic_partner_fills_only_what_nobody_drove_and_only_once_signed(self):
        from unittest import mock
        from services import map_cloud as M
        from services.movement_partners import SandboxTraffic
        box, P = [-1_300_000, 36_800_000, -1_200_000, 36_900_000], SandboxTraffic(); self.assertEqual(self.c.traffic("KE", box, ["e1"], P, now=T0), {})
        for i in range(5): self.c.share_speed(f"p{i}"); self.c.passed(f"p{i}", "e1", True, "car", 6_000, now=T0)
        with mock.patch.object(M, "enabled", lambda c, x: x == "traffic_data"): got = self.c.traffic("KE", box, ["e1", "e2"], P, now=T0 + 5)
        self.assertEqual({k: (v["mms"], v["source"]) for k, v in got.items()}, {"e1>big": (6_000, "LynkOmni"), "e2>big": (4_000, "Sample")}); self.assertFalse(P.speeds(5, 0, 1, 1, ["e1"], T0)["ok"])

    def test_the_rain_on_a_way_comes_only_from_the_signed_weather_partner(self):
        from unittest import mock
        from services import map_cloud as M
        from services.movement_partners import SandboxWeather
        P, line = SandboxWeather(), [[-1_284_300, 36_821_500], [-1_290_000, 36_800_000], [-1_300_000, 36_780_000]]
        self.assertIsNone(self.c.rain("KE", line, 1_200, P, now=T0)); self.assertIsNone(self.c.rain("KE", line, 1_200, now=T0))      # nobody signed, nobody asked
        with mock.patch.object(M, "enabled", lambda c, x: x == "weather_data"):
            got = self.c.rain("KE", line, 1_200, P, now=T0); self.assertEqual((got["source"], got["made"]), ("Sample", T0))
            self.assertEqual([c["at"] for c in got["cells"]], [[-1_300_000, 36_800_000]], "rounded places, each once: the exact way never leaves")
            self.assertEqual([h["um"] for h in got["cells"][0]["hours"]][:3], [2_000, 2_000, 0]); self.assertTrue(all(type(h["um"]) is int for h in got["cells"][0]["hours"]))
            for bad in ({"ok": False}, {"ok": True, "source": "", "made": T0, "cells": []}, {"ok": True, "source": "x", "made": T0 - 21_601, "cells": []}, {"ok": True, "source": "x", "made": T0, "cells": [{"at": [0, 0], "hours": [{"t": T0, "um": 1.5}]}]}):
                with mock.patch.object(P, "rain", lambda *a, bad=bad: bad): self.assertIsNone(self.c.rain("KE", line, 1_200, P, now=T0))
            self.assertIsNone(self.c.rain("KE", line[:1], 1_200, P, now=T0))
        self.assertFalse(P.rain([], T0, T0 + 1)["ok"]); self.assertFalse(P.rain([(99_000_000, 0)], T0, T0 + 1)["ok"])

    def test_busy_times_are_agreed_by_another_or_told_by_the_places_own_business(self):
        c, m = self.c, self.m; self.p.shared.roles.put(f"{m}|ada", {"role": "owner"}); box = (-1_300_000, 36_800_000, -1_270_000, 36_830_000); week = [1, 2, 3, 4, 5]
        b = c.busy_tell("ama", "school", AT, "Kilimani School", week, start=420, end=480); self.assertEqual(c.busy_near(*box), [])
        with self.assertRaises(PermissionError): c.busy_agree("ama", b)
        c.busy_agree("kofi", b); self.assertEqual(c.busy_near(*box), [{"id": b, "kind": "school", "at": AT, "name": "Kilimani School", "weekdays": week, "date": "", "month_day": 0, "from": 420, "to": 480}]); self.assertEqual(c.busy_near(0, 0, 1, 1), [])
        self.assertNotIn("ama", str(c.db.execute("select * from map_busy").fetchall()))
        shop = c.put(m, "shop", "Stadium", [-1_290_000, 36_825_000], public=True, now=T0); c.busy_tell("ada", "match", shop["at"], "Stadium", date="2027-01-10", start=960, end=1_110, business=m); self.assertEqual([x["name"] for x in c.busy_near(*box)], ["Kilimani School", "Stadium"])
        c.busy_tell("ada", "payday", [-1_291_000, 36_825_000], "Next door", month_day=25, business=m); self.assertEqual(len(c.busy_near(*box)), 2, "a business speaks alone only for its own place")
        for bad, why in ((("school", AT, "x", []), "days"), (("prayer", AT, "x", [5], "", 0, 480, 420), "times"), (("match", AT, "x", [], "2026-13-40", 0, 1, 2), "days"), (("payday", AT, "x"), "days"), (("party", AT, "x"), "kind"), (("school", AT, " ", [1]), "name"), (("school", AT, "Kilimani School", week, "", 0, 420, 480), "twice")):
            with self.assertRaisesRegex(ValueError, why): c.busy_tell("eve", *bad)
        with self.assertRaises(PermissionError): c.busy_tell("eve", "school", AT, "y", [1], start=1, end=2, business=m)

    def test_own_colour_and_own_website_need_the_plan_and_only_named_sites_may_show_the_map(self):
        c, m = self.c, self.m; roles = self.p.shared.roles; roles.put(f"{m}|ada", {"role": "owner"}); roles.put(f"{m}|ben", {"role": "cashier"})
        with self.assertRaises(PermissionError): c.own_look(m, "ada", "#0a7d4b")                          # not on Free
        self.assertIn("frame-ancestors 'none'", c.embed_headers(m)["Content-Security-Policy"]); self.assertIn("X-Frame-Options", c.embed_headers(m))
        real = self.p.billing.entitlement; self.addCleanup(setattr, self.p.billing, "entitlement", real)
        self.p.billing.entitlement = lambda a, f, service=None: {"map_pin_colour": True, "map_on_website": True}
        with self.assertRaises(PermissionError): c.own_look(m, "ben", "#0A7D4B")
        with self.assertRaises(ValueError): c.own_look(m, "ada", "green")
        c.own_look(m, "ada", "#0a7d4b"); self.assertEqual(c.own_sites(m, "ada", ["https://www.Safi.co.ke/shop", "safi.co.ke", "www.safi.co.ke"]), {"ok": True, "sites": ["safi.co.ke", "www.safi.co.ke"]})
        self.assertEqual(c.own_sites(m, "ada", ["safi.co.ke", "localhost", "10.0.0.1", "a b.com"]), {"ok": False, "bad": ["localhost", "10.0.0.1", "a b.com"]}); self.assertEqual(c.own(m), {"colour": "#0A7D4B", "sites": ["safi.co.ke", "www.safi.co.ke"]})
        h = c.embed_headers(m); self.assertIn("frame-ancestors https://safi.co.ke https://www.safi.co.ke;", h["Content-Security-Policy"]); self.assertNotIn("X-Frame-Options", h); self.assertNotIn("Set-Cookie", h); self.assertIn("geolocation=()", h["Permissions-Policy"])
        self.p.billing.entitlement = real; self.assertEqual(c.own(m), {"colour": None, "sites": []}); self.assertIn("'none'", c.embed_headers(m)["Content-Security-Policy"])

    def test_a_late_delivery_brings_what_the_business_promised_and_a_credit_only_after_it_came(self):
        for who, role in (("ada", "owner"), ("ben", "manager"), ("cy", "cashier")): self.p.shared.roles.put(f"{self.m}|{who}", {"role": role})
        c, m = self.c, self.m; cid = str(uuid.uuid4()); c.promise(m, "ada", 15, "message", now=T0); r = c.promise(m, "ada", 60, "credit", 500, "USD", 800, now=T0)
        with self.assertRaises(PermissionError): c.promise(m, "cy", 20, "message", now=T0)
        with self.assertRaises(PermissionError): c.promise_approve(m, "ada", r, now=T0)
        for bad in ((4, "message"), (20, "gift"), (30, "credit", 500, "EUR", 800), (30, "credit", 900, "USD", 800), (15, "message")):
            with self.assertRaises(ValueError): c.promise(m, "ada", *bad, now=T0)
        P = T0 + 1_000; self.assertEqual(c.late(m, "o0", T0 + 1, P, arrived=P + 3_600, now=P + 3_600), [], "not approved yet")
        c.promise_approve(m, "ben", r, now=T0 + 10); go = lambda o, made=T0 + 20, **k: [(x["kind"], x["minor"]) for x in c.late(m, o, made, P, now=P + 9_000, **k)]
        self.assertEqual(go("o1", expected=P + 899), []); self.assertEqual(go("o1", expected=P + 7_200), [("message", 0)], "a forecast never brings money"); self.assertEqual(go("o1", arrived=P + 3_600), [("message", 0), ("credit", 500)]); self.assertEqual(len(go("o1", arrived=P + 3_600)), 2, "once")
        self.assertEqual(go("o2", arrived=P + 3_600), [], "500 + 500 is over the 800 of the month"); self.assertEqual(go("o3", made=T0 + 5, arrived=P + 3_600), [], "promised before the rule"); self.assertEqual(go("o4", expected=P + 7_200, by_customer=True), [])
        self.assertIsNone(c.take_credit(m, "o2", cid, now=P)); got = c.take_credit(m, "o1", cid, now=P + 9_100); self.assertTrue(got); self.assertIsNone(c.take_credit(m, "o1", cid, now=P + 9_200)); self.assertEqual(self.p.office_money.balance(m, got), 500)
        self.assertEqual([x["offered"] for x in self.ran(m, "map-late-offer")][-1:], [[{"kind": "credit", "minor": 500, "currency": "USD"}]]); self.assertTrue(c.promise_end(m, "ben", r, now=T0 + 50)); self.assertFalse(c.promise_end(m, "ben", r, now=T0 + 60))

    def test_how_exact_a_country_is_is_said_only_from_enough_trips_of_enough_people(self):
        self.assertFalse(self.c.finished("p0", "KE", 1_000, 1_050, now=T0))
        for i in range(5): self.c.share_speed(f"p{i}")
        for i in range(29): self.assertTrue(self.c.finished(f"p{i % 5}", "KE", 1_000, 1_100 if i < 20 else 1_101, now=T0))
        self.assertIsNone(self.c.exact("KE")); self.assertTrue(self.c.finished("p0", "KE", 1_000, 900, now=T0)); self.assertEqual(self.c.exact("KE"), {"within": 21, "trips": 30}); self.assertIsNone(self.c.exact("CM"))
        for bad in ((0, 5), (1_000, 9_000), (1_000, 100), (1.5, 2)): self.assertFalse(self.c.finished("p0", "KE", *bad, now=T0))
        for i in range(30): self.c.finished("p1", "RW", 1_000, 1_000, now=T0)
        self.assertIsNone(self.c.exact("RW"), "one busy person is not a country"); self.c.share_speed("p0", False); self.assertIsNone(self.c.exact("KE"))
        self.c.finished("p1", "KE", 1_000, 1_000, now=T0 + 91 * 86_400); self.assertEqual(self.c.db.execute("select count(*) from map_trip").fetchone()[0], 1)

    def test_a_closed_road_finds_the_planned_routes_that_use_it_and_fades(self):
        self.c.plan(self.m, "van-1", ["r1", "r2"]); self.c.plan(self.m, "van-2", ["r3"])
        self.assertEqual(self.c.report("ama", "r2", "flood", now=T0), "warns"); self.assertEqual(self.ran("lynkmap", "map-new-way"), [])
        self.assertEqual(self.c.report("kofi", "r2", "flood", now=T0 + 60), "stands"); self.assertEqual(self.ran("lynkmap", "map-new-way"), [{"road": "r2", "routes": [{"owner": self.m, "route": "van-1"}]}])
        self.c.report("eve", "r2", "flood", now=T0 + 90); self.assertEqual(len(self.ran("lynkmap", "map-new-way")), 1)      # told once
        self.p.flow.tick("hourly", ["lynkmap"], now=T0 + 21_660); self.assertEqual(self.ran("lynkmap", "map-road-news-fade"), [{"faded": 2}]); self.assertEqual(self.c.news(T0 + 21_660)[0]["state"], "warns")

    def test_a_correction_is_checked_by_someone_else_and_a_burst_is_held(self):
        f = self.c.correct("ama", "place-1", "hours", "Closed on Sunday", now=T0); self.assertFalse(f["held"]); self.assertEqual(self.ran("lynkmap", "map-corrections-due")[0]["waiting"], 1)
        with self.assertRaises(PermissionError): self.c.decide(f["fix_id"], True, "ama", "owner")
        with self.assertRaises(PermissionError): self.c.decide(f["fix_id"], True, "kofi", "driver")
        self.assertEqual(self.c.decide(f["fix_id"], True, "kofi", "manager"), "accepted"); held = [self.c.correct("eve", f"p{i}", "hours", "x", now=T0 + i)["held"] for i in range(21)]; self.assertEqual(held.count(True), 1)      # twenty an hour are taken, the next is held
        self.assertNotIn("Sunday", json.dumps([e["payload"] for e in self.p.c.store.since("lynkmap", 0)]) if hasattr(self.p.c.store, "since") else "")

    def test_a_street_gets_its_new_name_on_its_day_and_open_records_get_a_draft(self):
        self.c.know("street-1", "street", now=T0); self.c.uses(self.m, "lynkcrm", "customer-1", "customer", "street-1"); self.c.uses(self.m, "lynkinv", "inv-1", "invoice", "street-1")
        said = [self.c.say_name("street-1", "en", "Independence Avenue", "person", w, now=T0 + i)["state"] for i, w in enumerate("abcde")]; self.assertEqual(said, ["waiting"] * 4 + ["live"])
        self.assertEqual(self.c.name("street-1"), "Independence Avenue"); d = self.ran(self.m, "map-address-draft"); self.assertEqual(len(d), 1); self.assertEqual((d[0]["records"], d[0]["kept"]), ([{"service": "lynkcrm", "record": "customer-1"}], 1))
        self.c.say_name("street-1", "en", "Unity Road", "official", "council", from_day="2027-01-01", now=T0 + 99); self.assertEqual(self.c.name("street-1"), "Independence Avenue")
        self.p.flow.tick("daily", ["lynkmap"], now=T0 + 7 * DAY); self.assertEqual(self.c.name("street-1"), "Independence Avenue")        # 31 December
        self.p.flow.tick("daily", ["lynkmap"], now=T0 + 8 * DAY); self.assertEqual(self.c.name("street-1"), "Unity Road"); self.assertEqual(len(self.ran("lynkmap", "map-names-follow")), 1)
        for bad in ("http://x.y", "Call 0788123456", ""):
            with self.assertRaises(ValueError): self.c.say_name("street-1", "en", bad, "person", "z", now=T0)
        with self.assertRaises(ValueError): self.c.say_name("street-1", "en", "Independence Avenue", "person", "a", now=T0 + 50)

    def test_the_sources_of_names_are_read_every_day(self):
        class Feed:
            def __init__(s, *days): s.days, s.asked = list(days), []
            def changes(s, after):
                s.asked.append(after); n = int(after or 0); x = s.days[n] if n < len(s.days) else []
                if x == "down": s.days[n] = []; raise OSError("no answer")
                return x, n + 1
        c, row = self.c, lambda p, n, d=None: {"place": p, "lang": "en", "name": n, "from_day": d}
        for p, k in (("s1", "street"), ("s2", "street"), ("s3", "street"), ("XX", "country")): c.know(p, k, now=T0)
        c.feeds = {"open_map": Feed([row("s1", "Joke Road"), row("s2", "Peace Road"), row("XX", "Jokeland")], [row("s1", "First Road")], [], [], []), "councils": Feed("down", [row("s3", "Market Street"), row("s3", "Unity Street", "2027-01-01"), row("nowhere", "X")]), "countries_official": Feed([row("XX", "New Land")])}
        a = c.read_names(T0); self.assertEqual((a["said"], a["left_out"], a["failed"]), (3, 1, ["councils"])); self.assertIsNone(c.name("s1"))      # the open map may not name a country
        self.assertEqual(c.name("XX"), None)                                                          # two people look at a country first
        b = c.read_names(T0 + DAY); self.assertEqual((b["dropped"], c.name("s1"), c.name("s3")), (1, None, None)); self.assertEqual(c.feeds["councils"].asked, [None, None])      # read again from the same point
        c.read_names(T0 + 2 * DAY); self.assertEqual(c.name("s3"), "Market Street"); c._walk(T0 + 3 * DAY + 1); self.assertEqual((c.name("s2"), c.name("s1")), ("Peace Road", None))      # three quiet days
        self.p.flow.tick("daily", ["lynkmap"], now=T0 + 9 * DAY); self.assertEqual((c.name("s1"), c.name("s3")), ("First Road", "Unity Street")); self.assertEqual(c.feeds["open_map"].asked[-1], "3")
        self.assertEqual(c.quiet_feeds(T0 + 9 * DAY), []); self.assertEqual(len(c.quiet_feeds(T0 + 13 * DAY)), 3)
        self.assertNotIn("feed:", json.dumps(c.changes()))

    def test_a_country_needs_an_official_source_and_two_people(self):
        self.c.know("XX", "country", now=T0)
        with self.assertRaises(PermissionError): self.c.say_name("XX", "en", "New", "person", "a", now=T0)
        x = self.c.say_name("XX", "en", "New", "official", "a", now=T0)["change_id"]
        with self.assertRaises(PermissionError): self.c.check_name(x, "a", now=T0)
        self.assertEqual([self.c.check_name(x, "b", now=T0), self.c.check_name(x, "b", now=T0), self.c.check_name(x, "c", now=T0)], ["checking", "checking", "live"])

    def test_old_names_and_old_areas_are_listed(self):
        self.c.know("XX", "country", now=T0); self.c.know("street-1", "street", now=T0); self.p.flow.tick("weekly", ["lynkmap"], now=T0 + 8 * DAY); self.assertEqual(self.ran("lynkmap", "map-names-due"), [{"places": ["XX"], "count": 1}])      # a country every 7 days, a street every 180
        self.c.saved_area(self.m, "centre", now=T0); self.assertEqual(self.c.due_areas(self.m, True, False, now=T0 + 40 * DAY), []); self.p.flow.tick("daily", [self.m], now=T0 + 29 * DAY); self.assertEqual(self.ran(self.m, "map-area-refresh"), [])
        self.p.flow.tick("daily", [self.m], now=T0 + 30 * DAY); self.assertEqual(self.ran(self.m, "map-area-refresh"), [{"areas": ["centre"], "only_on": ["wifi", "charging"]}])

    def test_no_record_carries_a_name_a_position_or_anyones_words(self):
        self.c.put("ama", "home", "Secret home", AT, "Blue gate", now=T0); s = self.c.share_me("ama", ["kofi"], 900, now=T0)["share_id"]; self.c.i_am("ama", s, AT, now=T0); self.c.correct("ama", "p", "hours", "my own words", now=T0)
        everything = " ".join(str(r) for (n,) in self.c.db.execute("select name from sqlite_master where type='table' and name!='pii_vault'").fetchall() for r in self.c.db.execute(f"select * from {n}").fetchall())
        for x in ("Secret home", "Blue gate", "36821900", "my own words"): self.assertNotIn(x, everything)


class ListsAndCards(unittest.TestCase):
    """A list opened to others, a person's own corrections, and what a business writes on its card (the leader's options, 29 December 2026)."""

    T = 1_798_600_000

    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"
        self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        self.p = Platform()
        self.m = self.p.map_cloud
        self.a = self.m.put("ama", "home", "Grace", [-1_283_300, 36_830_400], "Blue gate", now=self.T)["place_id"]
        self.m.in_list("ama", "Weekend", self.a)

    def test_a_list_is_seen_with_its_link_until_it_ends(self):
        url = self.m.list_link("ama", "Weekend", now=self.T)["url"]
        code = url.split("#")[1]
        seen = self.m.open_list(code, self.T + 5)
        self.assertEqual([p["name"] for p in seen["places"]], ["Grace"])
        self.assertNotIn("ama", str({k: v for k, v in seen.items()}))
        self.assertIsNone(self.m.open_list("wrong", self.T + 5))
        self.assertIsNone(self.m.open_list(code, self.T + 400 * 86_400))
        again = self.m.list_link("ama", "Weekend", now=self.T + 6)["url"].split("#")[1]
        self.assertIsNone(self.m.open_list(code, self.T + 7), "a new link ends the old one")
        self.m.list_off("ama", "Weekend")
        self.assertIsNone(self.m.open_list(again, self.T + 8))
        self.assertNotIn(code, str(self.p.c.store.db.execute("select * from map_list_link").fetchall()), "only its digest is kept")

    def test_votes_count_once_and_others_add_only_while_allowed(self):
        code = self.m.list_link("ama", "Weekend", now=self.T)["url"].split("#")[1]
        for _ in range(2):
            self.m.list_vote("kofi", code, self.a, now=self.T)
        self.m.list_vote("esi", code, self.a, now=self.T)
        self.assertEqual(self.m.open_list(code, self.T)["places"][0]["votes"], 2)
        self.m.list_vote("esi", code, self.a, False, self.T)
        self.assertEqual(self.m.open_list(code, self.T)["places"][0]["votes"], 1)
        with self.assertRaises(PermissionError):
            self.m.list_add("kofi", "Kofi", code, "Market", [-1_280_000, 36_820_000], now=self.T)
        self.m.list_may_add("ama", "Weekend", True)
        i = self.m.list_add("kofi", "Kofi", code, "Market", [-1_280_000, 36_820_000], now=self.T)
        got = self.m.open_list(code, self.T)["places"][-1]
        self.assertEqual((got["item"], got["name"], got["by"]), (i, "Market", "Kofi"))
        self.assertEqual(self.m.lists("ama")["Weekend"], [self.a], "the owner's own list is not changed by others")
        with self.assertRaises(LookupError):
            self.m.list_vote("kofi", code, "not-there", now=self.T)
        with self.assertRaises(ValueError):
            self.m.list_add("kofi", "Kofi", code, " ", [-1_280_000, 36_820_000], now=self.T)

    def test_the_door_and_the_card_of_a_business(self):
        c = self.p.map_door.call
        self.p.shared.set_role("m1", "ada", "owner", "x")
        s = self.m.put("m1", "shop", "Safi", [-1_283_300, 36_830_400], "Blue door", True, now=self.T)["place_id"]
        self.assertFalse(c("ada", "m1", "card", {"id": s, "card": {"has": ["cash"]}}, self.T)["ok"], "first it stands on the map")
        self.m.on_the_map("m1", s, ["Bread"])
        self.assertTrue(c("ada", "m1", "card", {"id": s, "card": {"phone": "+254 700 000 000", "books": True, "has": ["cash", "step_free"]}}, self.T)["ok"])
        for bad in ({"has": ["pool"]}, {"phone": "0700"}, {"books": 1}, {"price": 5}):
            self.assertFalse(c("ada", "m1", "card", {"id": s, "card": bad}, self.T)["ok"], bad)
        got = self.p.map_door.public("look", {"box": [-1_300_000, 36_800_000, -1_260_000, 36_840_000]}, self.T)["shops"][0]
        self.assertEqual((got["phone"], got["has"]), ("+254 700 000 000", ["cash", "step_free"]))
        self.assertFalse(c("eve", "m1", "card", {"id": s, "card": {}}, self.T)["ok"])

    def test_reviews_read_on_the_map_only_of_a_place_that_is_shown(self):
        s = self.m.put("m1", "shop", "Safi", [-1_283_300, 36_830_400], "Blue door", True, now=self.T)["place_id"]
        self.assertFalse(self.p.map_door.public("told", {"id": s}, self.T)["ok"], "it does not stand on the map yet")
        self.m.on_the_map("m1", s, ["Bread"])
        self.assertEqual(self.p.map_door.public("told", {"id": s}, self.T), {"ok": True, "told": []})
        self.assertFalse(self.p.map_door.call("eve", "eve", "report_review", {"review": "LOREV-none", "why": "insult"}, self.T)["ok"])
        from services.translation import TableTranslator
        self.p.market.reviews_of_shop = lambda m, most=50: [{"id": "a", "stars": 4, "text": "Pazuri", "lang": "sw", "at": 2}, {"id": "b", "stars": 5, "text": "Good", "lang": "en", "at": 1}]
        told = lambda lang: self.p.map_door.public("told", {"id": s, "lang": lang}, self.T)["told"]
        self.assertNotIn("read", str(told("en")), "without an engine everyone reads the original")
        self.p.chat_world.words = TableTranslator({"en": {"Pazuri": "Good place"}})
        self.assertEqual([x.get("read") for x in told("en")], ["Good place", None])

    def test_what_opens_behind_a_link(self):
        L = self.m.list_link("ama", "Weekend", may_add=True, now=self.T)
        code = L["url"].split("#")[1]
        c, one = self.p.map_door.call, lambda who: self.p.map_door.call(who, who, "open_any", {"code": code}, self.T)["thing"]
        got = self.p.map_door.public("open_any", {"code": code}, self.T)["thing"]
        self.assertEqual((got["kind"], got["name"], got["places"][0]["notes"]), ("list", "Weekend", []))
        self.assertNotIn("ama", str(got))
        note = lambda who, text: c(who, who, "list_note", {"code": code, "item": self.a, "shown": who.title(), "text": text}, self.T)
        self.assertTrue(note("bob", "Best in the  evening")["ok"])
        for bad in ("Call 0712 345 678", "me@example.com", "www.example.com", "x" * 121):
            self.assertFalse(note("eve", bad)["ok"], bad)
        self.assertTrue(note("bob", "Best at noon")["ok"], "one note for each person: the new one takes its place")
        self.assertTrue(c("bob", "bob", "list_vote", {"code": code, "item": self.a, "on": True}, self.T)["ok"])
        mine, theirs, own = one("bob")["places"][0], one("eve")["places"][0], one("ama")
        self.assertEqual([(n["by"], n["text"], n.get("mine")) for n in mine["notes"]], [("Bob", "Best at noon", True)])
        self.assertEqual((mine["voted"], theirs["voted"], theirs["votes"], "mine" in theirs["notes"][0]), (True, False, 1, False))
        self.assertTrue(own["own"]); self.assertNotIn("own", one("bob"))
        self.assertFalse(c("bob", "bob", "list_note_off", {"id": theirs["notes"][0]["id"]}, self.T)["ok"], "only the owner takes a note off")
        self.assertTrue(c("ama", "ama", "list_note_off", {"id": theirs["notes"][0]["id"]}, self.T)["ok"])
        self.assertEqual(one("bob")["places"][0]["notes"], [])
        note("bob", "Again"); self.m.list_off("ama", "Weekend")
        self.assertIsNone(self.p.map_door.public("open_any", {"code": code}, self.T)["thing"])
        self.assertEqual(self.p.c.store.db.execute("select count(*) from map_list_note").fetchone()[0], 0, "the notes end with the link")
        x = self.m.share_me("ama", ["bob"], 900, now=self.T)["share_id"]; self.m.i_am("ama", x, AT, now=self.T)
        self.p.account.shown_as = lambda who, now=None: {"name": who.title()}
        see = lambda who, t: c(who, who, "open_any", {"code": x}, t)["thing"]
        self.assertEqual({k: see("bob", self.T + 30)[k] for k in ("kind", "name", "at", "t", "ends")}, {"kind": "person", "name": "Ama", "at": AT, "t": self.T, "ends": self.T + 900})
        self.assertIsNone(see("eve", self.T + 30), "only the people chosen see it"); self.assertIsNone(self.p.map_door.public("open_any", {"code": x}, self.T + 30)["thing"])
        who = lambda w, t: c(w, w, "shows_me", {}, t)["people"]
        self.assertEqual([(p["name"], p["at"], p["ends"]) for p in who("bob", self.T + 30)], [("Ama", AT, self.T + 900)]); self.assertEqual((who("eve", self.T + 30), who("bob", self.T + 901)), ([], []))
        self.assertIsNone(see("bob", self.T + 901))
        door = self.m.link("ama", self.a, None, self.T); self.assertEqual(self.p.map_door.public("open_any", {"code": door["url"].split("#")[1]}, self.T)["thing"]["kind"], "place")

    def test_what_a_litre_costs(self):
        tell = lambda who, minor, t=0, at=AT: self.p.map_door.call(who, who, "fuel_tell", {"at": at, "fuel": "petrol", "minor": minor, "currency": "KES"}, self.T + t)["ok"]
        ask = lambda t=0, fuel="petrol": self.p.map_door.public("fuel_prices", {"at": [AT], "fuel": fuel, "currency": "KES"}, self.T + t)["prices"]
        self.assertTrue(tell("a", 1600) and tell("b", 1610)); self.assertEqual(ask(), [None], "two people are too few")
        self.assertTrue(tell("b", 1620, 5)); self.assertEqual(ask(5), [None], "one person counts once")
        self.assertTrue(tell("c", 1700, 9)); self.assertEqual(ask(10), [{"minor": 1620, "people": 3, "t": self.T + 9}])
        self.assertTrue(tell("d", 99, 9)); self.assertEqual(ask(10)[0]["people"], 3, "a slip is left out")
        self.assertEqual(ask(10, "diesel"), [None]); self.assertEqual(ask(8 * 86_400), [None], "gone after seven days")
        for bad in (0, -5, 1.5, 10**12): self.assertFalse(tell("e", bad))
        self.assertNotIn("'a'", str(self.p.c.store.db.execute("select * from map_fuel").fetchall()))

    def test_what_a_business_writes_travels_with_its_place(self):
        c = self.p.map_door.call
        self.p.shared.set_role("m1", "ada", "owner", "x")
        box = {"box": [-1_300_000, 36_800_000, -1_260_000, 36_840_000]}
        biz = {"offers": ["Bread", "Cakes"], "phone": "+254 712 123456", "books": True, "has": ["cash"], "off": {"from": "2026-12-28", "to": "2027-01-02"}}
        put = {"key": "k1", "kind": "shop", "name": "Safi", "at": [-1_283_300, 36_830_400], "landmark": "Blue door", "public": True, "more": {"note": "Key under the mat", "hours": [{"day": 1, "open": 480, "close": 1080}], "biz": biz}}
        r = c("ada", "m1", "put", put, self.T)
        self.assertTrue(r["ok"], r)
        got = self.p.map_door.public("look", box, self.T)["shops"][0]
        self.assertEqual((got["offers"], got["hours"], got["phone"], got["off"], got["books"]), (["Bread", "Cakes"], [{"day": 1, "open": 480, "close": 1080}], "+254 712 123456", biz["off"], True))
        self.assertNotIn("mat", str(got), "the business's own note stays with it")
        self.assertEqual(c("ada", "m1", "list", {}, self.T)["places"][0]["biz"], biz, "the next device has it too")
        for bad in ({**biz, "offers": []}, {**biz, "off": {"from": "2027-01-02", "to": "2027-01-01"}}, {**biz, "off": {"from": "soon", "to": "later"}}, {**biz, "price": 5}):
            self.assertFalse(c("ada", "m1", "put", {**put, "id": r["id"], "v": r["v"], "more": {"biz": bad}}, self.T)["ok"], bad)
        self.assertTrue(c("ada", "m1", "put", {**put, "id": r["id"], "v": r["v"], "public": False}, self.T)["ok"])
        self.assertEqual(self.p.map_door.public("look", box, self.T)["shops"], [], "hidden again")

    def test_a_person_sees_where_their_own_corrections_stand_and_nobody_elses(self):
        f = self.m.correct("ama", "s1", "hours", "Open from 7", self.T)["fix_id"]
        self.m.correct("kofi", "s1", "place_missing", "A clinic", self.T)
        self.assertEqual([(x["fix_id"], x["state"], x["words"]) for x in self.m.fixes("ama")], [(f, "sent", "Open from 7")])
        self.m.decide(f, True, "ben", "manager")
        self.assertEqual(self.p.map_door.call("ama", "ama", "fixes", {}, self.T)["fixes"][0]["state"], "accepted")


if __name__ == "__main__":
    unittest.main()
