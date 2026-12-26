"""What was still open in LynkAds (ADS piece 13), worked by hand first; practice platforms only."""
import unittest

from tests import test_ad_better as T

D0, RW = T.D0, T.RW


class Base(T.Better):
    """The same practice world, without its tests a second time."""
for _n in [n for n in dir(T.Better) if n.startswith("test_")]: setattr(Base, _n, None)


class Stops(Base):
    def two(self): a, _ = self.one(["meta_feed"]); b, _ = self.one(["meta_feed"], who={"countries": ["KE"]}); return a, b
    def test_a_country_stops_only_with_two_people_and_opens_the_same_way(self):
        self.p.ad_sales.team("ian", "staff"); a, b = self.two(); s = self.x.stops
        with self.assertRaises(PermissionError): s.ask("una", "country", "RW", True, "a law")
        with self.assertRaises(ValueError): s.ask("lea", "country", "RW", True, " ")
        n = s.ask("lea", "country", "RW", True, "The court said so"); self.assertEqual((s.ask("ian", "country", "RW", True, "same"), self.x.camps[a]["why"]), (n, []))      # asked once, and nothing rests yet
        self.assertEqual((s.answer("lea", n, True), s.answer("ian", n, True), s.answer("ian", n, True)), ("second", "", "gone")); self.assertEqual((self.x.camps[a]["why"], self.x.camps[b]["why"]), (["stopped"], []))
        self.assertEqual(self.x.run_anyway("una", a, "stopped"), "stopped"); c, _ = self.one(["meta_feed"]); self.assertEqual(self.x.camps[c]["why"], ["stopped"])       # neither its owner nor a new ad gets round it
        n = s.ask("lea", "country", "RW", False, "The court took it back"); self.assertEqual(self.x.camps[a]["why"], ["stopped"]); self.assertEqual(s.answer("ian", n, True), ""); self.assertEqual((self.x.camps[a]["why"], self.x.camps[c]["why"]), ([], []))
    def test_a_business_is_stopped_by_one_person_everywhere(self):
        a, b = self.two(); org = self.x._org("una"); self.assertIsNone(self.x.stops.ask("lea", "business", org, True, "A scam")); self.assertEqual([self.x.camps[i]["why"] for i in (a, b)], [["stopped"]] * 2); self.assertTrue(self.x.stops.shuts("RW", org))
        self.x.stops.ask("lea", "business", org, False, "It was another shop"); self.assertEqual([self.x.camps[i]["why"] for i in (a, b)], [[], []]); self.assertFalse(self.x.stops.shuts("RW", org))


if __name__ == "__main__": unittest.main()
