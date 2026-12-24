"""Search measurement: search engines' own reports and the website's own totals (LynkReach, blueprint 97 and 71.7)."""
import datetime as dt
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services import search_measure as S

A, B, C = "https://lynkomni.com/a", "https://lynkomni.com/b", "https://lynkomni.com/c"
END = "2027-03-28"


def row(page, query, shown, clicks, pos):
    return {"page": page, "query": query, "shown": shown, "clicks": clicks, "position_tenths": pos}


def made(rows, prev=()):
    """28 days, then 28 days: the figures all fall on each period's last day, the other days are read and empty."""
    e = dt.date.fromisoformat(END)
    days = {(e - dt.timedelta(i)).isoformat(): [] for i in range(56)}
    days[END], days[(e - dt.timedelta(28)).isoformat()] = list(rows), list(prev)
    m = S.SearchMeasure({"google": S.SandboxSearchReports(days, {B: "left_out"})}, {A, B, C})
    for d in days:
        assert m.read("google", d, "2027-04-01") == "read"
    return m


class Measure(unittest.TestCase):
    def test_figures_worked_by_hand(self):
        # A: 100 shown at 2.0 and 300 at 4.0 -> 400 shown; (100*20 + 300*40)/400 = 35 tenths; 10 + 6 = 16 clicks -> 4.00%.
        m = made([row(A, "Till App", 100, 10, 20), row(A, "pos  app", 300, 6, 40)])
        self.assertEqual(m.by_page(END, END), {A: {"shown": 400, "clicks": 16, "click_share_bp": 400, "position_tenths": 35}})
        self.assertEqual(list(m.by_query(END, END)), ["till app", "pos app"])

    def test_reading_a_day_again_never_counts_twice(self):
        m = made([row(A, "till app", 100, 10, 20)])
        m.read("google", END, "2027-04-01")
        self.assertEqual(m.by_page(END, END)[A]["shown"], 100)
        self.assertEqual(m.read("google", "2027-03-31", "2027-04-01"), "too_early")
        self.assertEqual(m.read("bing", END, "2027-04-01"), "not_connected")

    def test_small_groups_are_hidden(self):
        m = made([row(A, "rare words", 4, 1, 20), row(B, "till app", 50, 3, 20)])
        self.assertEqual(list(m.by_query(END, END)), ["till app"])
        self.assertIsNone(m.by_page(END, END)[B]["clicks"])
        self.assertIsNone(m.by_page(END, END)[B]["click_share_bp"])
        self.assertEqual(S.split({"a": 100, "b": 3, "c": 8, "d": 0}), {"a": 100, "b": None, "c": None, "d": 0})
        self.assertEqual(S.split({"a": 100, "b": 3, "c": 2}), {"a": 100, "b": None, "c": None})

    def test_nothing_private_or_made_up_comes_in(self):
        bad = [row(A, "ann@example.com", 50, 5, 10), row(A, "call 078 812 3456", 50, 5, 10), row("https://lynkomni.com/x?u=1", "till", 50, 5, 10),
               row(A, "till", 5, 9, 10), row(A, "till", 5.5, 1, 10), row(A, "", 50, 5, 10)]
        self.assertEqual(made(bad).by_page(END, END), {})
        m = S.SearchMeasure({}, {A})
        self.assertEqual(m.receive(END, [{"page": A, "lang": "fr", "came_from": "search", "views": 9, "ip": "1.2.3.4"},
                                         {"page": A + "?id=7", "lang": "fr", "came_from": "search", "views": 9},
                                         {"page": A, "lang": "fr", "came_from": "advert", "views": 9}]), 9)
        self.assertNotIn("1.2.3.4", str(m.visits))
        self.assertEqual(m.came_from(END, END)["total"], 9)

    def test_what_to_look_at(self):
        # A fell from 100 to 60 clicks (40%, the limit is 30%). B: 2,000 shown, 10 clicks = 0.5% at place 5. C: never shown in 60 days.
        m = made([row(A, "till app", 500, 60, 20), row(B, "till app", 2000, 10, 50)], [row(A, "till app", 500, 100, 20), row(B, "till app", 2000, 10, 50)])
        m.check_states("google", END)
        got = m.to_look_at(END, {C: "2027-01-10", A: "2027-01-10"})
        self.assertEqual([(x["why"], x.get("page") or x["pages"]) for x in got],
                         [("fall", A), ("few_clicks", B), ("not_seen", C), ("same_search", [A, B]), ("state_left_out", B)])
        self.assertEqual((got[0]["before"], got[0]["now"]), (100, 60))

    def test_a_missing_day_is_never_called_a_fall(self):
        m = made([], [row(A, "till app", 500, 100, 20)])
        self.assertEqual([x["why"] for x in m.to_look_at(END)], ["fall"])
        del m.reports[("google", "2027-03-20")]
        self.assertEqual(m.to_look_at(END, {C: "2027-01-10"}), [])

    def test_old_days_are_forgotten(self):
        m = made([row(A, "till app", 100, 10, 20)])
        m.tick("2028-07-31")                 # 16 months back is March 2027
        self.assertIn(("google", END), m.reports)
        m.tick("2028-08-01")
        self.assertEqual(m.reports, {})

    def test_only_built_public_pages_are_measured(self):
        self.assertGreater(len(S.PAGES), 50)
        self.assertFalse([p for p in S.PAGES if "account." in p or "app." in p])


if __name__ == "__main__":
    unittest.main()
