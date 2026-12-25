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


if __name__ == "__main__": unittest.main()
