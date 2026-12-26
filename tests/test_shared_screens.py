"""One visit on a screen many people use (build section 13): the rules, the shared cases and what a device may keep."""
import json, os, unittest

from core import shared_screens as S, storage as ST
from tools import shared_screens_vectors as SV

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()


class SharedScreens(unittest.TestCase):
    def test_generated_files_are_fresh(self):
        self.assertEqual(read("ts/src/sharedscreens.generated.ts"), SV.register()); self.assertEqual(json.loads(read("contract/vectors/shared-screens.v1.json")), json.loads(json.dumps(SV.cases())))
    def test_a_visit_by_hand(self):
        self.assertEqual([S.what_now("visit", q) for q in (59, 60, 89, 90)], [["stay", 0], ["ask", 30], ["ask", 1], ["end", 0]]); self.assertEqual([S.what_now("visit", q, 300)[0] for q in (359, 360, 390)], ["stay", "ask", "end"])
        self.assertEqual(S.what_now("visit", 9999, 0, True), ["stay", 0], "never while a payment waits")
    def test_the_device_keeps_only_its_own(self):
        ids = {i["id"] for i in ST.R["items"]}; self.assertEqual(set(S.R["device_keeps"]) - ids, set(), "every kept item is in the storage register")
        self.assertTrue({"draft", "recent_searches", "names_first", "easy_reading", "map_mine", "saved_posts"} <= set(S.forgotten())); self.assertTrue({"signin", "queue", "app_files", "sounds"}.isdisjoint(S.forgotten()))


class Plan(unittest.TestCase):
    def test_by_hand(self):
        p = {"direction": "free", "view": "calls", "slots": [{"view": "board", "from": 480, "until": 720}], "rest": [1320, 360]}
        self.assertEqual([S.plan_now(p, m) for m in (359, 360, 480, 719, 720, 1319, 1320, 0)], ["rest", "calls", "board", "board", "calls", "calls", "rest", "rest"])
        self.assertEqual(S.plan_now(p, 0, busy=True), "calls", "a called ticket wakes the screen")
        self.assertEqual(S.plan_problems({**p, "slots": [{"view": "in", "from": 720, "until": 480}]}), ["end"])


class VehiclesOnAWall(unittest.TestCase):
    def test_only_where_no_customer_sees_the_screen(self):
        p = {"direction": "free", "view": "vehicles", "slots": [], "rest": None}
        self.assertEqual((S.plan_problems(p), S.plan_now(p, 600)), (["private"], "calls")); self.assertEqual((S.plan_problems({**p, "private": True}), S.plan_now({**p, "private": True}, 600)), ([], "vehicles"))
        self.assertEqual(S.plan_problems({**p, "view": "calls", "slots": [{"view": "vehicles", "from": 0, "until": 60}], "private": "yes"}), ["private"], "only a clear yes")
    def test_the_wall_rules_and_streets_are_fresh(self):
        from tools import map_wall_register as M
        self.assertEqual(read("ts/src/mapwall.generated.ts"), M.rules()); self.assertEqual(read("ts/src/mapwallsample.generated.ts"), M.streets())
        self.assertEqual(json.loads(read("catalog/map-wall.v1.json"))["vehicles"]["subjects"], ["asset"], "never a worker, a person or a child")


class EveryScreen(unittest.TestCase):
    def test_every_customer_screen_ends_its_visit_or_says_why_not(self):
        reg = json.loads(read("catalog/emulators.v1.json"))["emulators"]
        for e in reg:
            if e.get("built_in") and e.get("user") == "none": self.assertIn(e["built_in"], S.R["screens"], f"{e['id']}: a screen customers use needs its line in catalog/shared-screens.v1.json screens")
        for page, x in S.R["screens"].items():
            self.assertEqual("visitend.js" in read(f"web/emulators/{page}/app.ts"), x["visit"], page); self.assertTrue(x["visit"] or x.get("why"), page)


class Names(unittest.TestCase):
    """REAL NAME UPDATE, 103.9 section 13: display names or initials only."""

    def test_never_a_whole_name_from_a_record_and_never_a_contact_detail(self):
        for name in ("Ama Mensah", "Jean-Pierre Habimana", "王小明", "김 민수", "محمد علي"):
            for how in S.R["names"]["how"]: self.assertNotEqual(S.screen_name(name, "", how).replace(" ", ""), name.replace(" ", ""), (name, how))
        self.assertEqual(S.screen_name("Ama Mensah", "Queen Ama"), "Queen Ama")
        self.assertEqual(S.screen_name("Ama Mensah", "ama@shop.com"), "Ama")
        self.assertEqual(S.screen_name("+250 788 123 456"), "")

    def test_two_people_never_read_the_same(self):
        for how in S.R["names"]["how"]:
            out = S.screen_names([["Ama Mensah", ""], ["Ama Mugisha", ""], ["Ama Owusu", ""], ["Ama", ""]], how)
            self.assertEqual(len(set(out)), 4, out)

    def test_every_shared_people_screen_uses_the_one_rule(self):
        for f, n in (("ts/src/attenddesk.ts", "screenName(m, d.names)"), ("ts/src/attenddesk.ts", "screenNames(l, d.names)"), ("ts/src/visitorlive.ts", "screenName(people.find"), ("web/emulators/lynk-kiosk/app.ts", "screenName(PH.att.people[1]")):
            self.assertIn(n, read(f), f)


if __name__ == "__main__": unittest.main()
