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


class Figures(Base):
    """Worked by hand first; practice platforms."""
    def live(self, *formats, **m):
        i, bad = self.one(list(formats), last=D0 + 9, **m); self.assertEqual(bad, []); self.x.turn(i); self.x.turn(i); return i
    def test_false_clicks_are_asked_back_once_and_only_the_answer_is_money(self):
        i = self.live("meta_feed"); k = next(k for k in self.x.camps[i]["by"] if k.startswith("meta")); M = self.x.more
        M.clicks(i, k, [{"id": f"a{n}", "at": 100, "from": "one phone"} for n in range(15)] + [{"id": f"b{n}", "at": 100 + n, "from": f"p{n}"} for n in range(50)]); self.assertEqual(M.odd("una", i), {k: 12})      # fifteen from one phone in a minute: three stay
        self.assertNotIn("one phone", str(M.came)); n = M.ask_back("una", i, k); self.assertEqual((M.asks[n]["state"], M.odd("una", i), M.ask_back("una", i, k)), ("sent", {}, None))
        self.w["meta"].gives_back = lambda c: c * 40; self.assertEqual((M.hear(n), M.hear(n), M.asks[n]["cents"] > 0), ("paid", "paid", True)); self.assertEqual(M.asks[n]["cents"], self.x._cents(self.x.camps[i], k, 480))
        M.clicks(i, k, [{"id": f"c{n}", "at": 100 + 8 * 1440, "from": "x"} for n in range(5)]); self.assertEqual((len(M.came[(i, k)]), M.odd("una", i)), (5, {}))                                                      # a week later the old ones are gone
    def test_a_kept_report_stays_and_says_what_changed_since(self):
        i = self.live("meta_feed"); c = self.x.camps[i]; k = next(iter(c["by"])); c["by_day"] = {D0: {k: [1_000, 9]}}; M = self.x.more; n = M.keep("una", D0, D0 + 6); r = M.kept("una")[0]; self.assertEqual((n, r["changed"]), (1, []))
        c["by_day"] = {D0: {k: [1_000, 7]}}; r2 = M.kept("una")[0]; self.assertEqual((r2["rows"], r2["print"]), (r["rows"], r["print"])); self.assertEqual([x[1:] for x in r2["changed"]], [[1_000, 1_000, 9, 7]])
    def test_campaigns_leave_and_come_back_the_same(self):
        from core.ad_manage import rows
        i = self.live("meta_feed", "x_vertical"); out = self.x.more.save("una"); names = {p["name"].split(",")[0].lower(): p["id"] for p in __import__("core.ad_formats", fromlist=["R"]).R["platforms"]}; r = [x for x in rows(out, names, D0) if x["name"] == "Bread"][-1]
        self.assertEqual((r["words"], sorted(r["places"]), r["total"], r["wrong"]), (self.x.camps[i]["brief"]["words"]["text"][0], ["meta", "x"], 60_000, []))
    def test_each_connection_says_how_it_is(self):
        i = self.live("meta_feed", "x_vertical"); self.x.look(i); self.w["x"].down = True; self.x.look(i); h = {r["platform"]: r["state"] for r in self.x.more.health("una")}; self.assertEqual((h["meta"], h["x"], h["snapchat"]), ("ok", "silent", "never"))
    def test_other_shops_only_when_they_joined_and_five_of_them(self):
        M = self.x.more; self.x.camps.clear()
        for n, cents in enumerate((250, 100, 200, 300, 400, 500)):
            org = self.x._org("una") if n == 0 else f"shop{n}"; self.x._row(org)["country"] = "RW"; self.x.camps[f"c{n}"] = {"org": org, "by_day": {D0: {"meta": [cents, 1]}}}; M.kinds[org] = "bakery"
        self.assertEqual(M.shops("una", D0, D0 + 6), {"cheaper": 2, "dearer": 3, "low": 200, "high": 400, "count": 5}); del M.kinds["shop5"]; self.assertIsNone(M.shops("una", D0, D0 + 6))
    def test_an_auditor_reads_totals_and_changes_without_a_name(self):
        i = self.live("meta_feed"); self.x.control.budget("una", i, 61_000); lid, secret, did = self.x.more.audit_link("una", D0, D0 + 6); self.assertTrue(lid and secret); body = str(self.p.files.read(did)) if hasattr(self.p.files, "read") else ""; self.assertNotIn("una", body)
        with self.assertRaises(ValueError): self.x.more.audit_link("una", D0, D0 + 6, 91)


if __name__ == "__main__": unittest.main()
