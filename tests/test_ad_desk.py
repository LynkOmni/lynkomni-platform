"""The Report this ad desk and the advertiser support desk (ADS UPDATE, master blueprint 79.10; build section 6), worked by hand."""
import json, unittest

from core.ad_desk import AdDesk
from services.platform import Platform

H, D = 60, 1440


class Desk(unittest.TestCase):
    def setUp(s):
        s.d = AdDesk(); s.d.add("a", "acme", "nia")

    def test_one_rival_cannot_switch_an_advert_off(s):
        for i in range(5): s.d.report("a", "s1", "scam", i)
        s.assertTrue(s.d.shows("a")); s.d.report("a", "s2", "untrue", 9); s.assertTrue(s.d.shows("a")); s.d.report("a", "s3", "untrue", 10); s.assertFalse(s.d.shows("a"))

    def test_the_time_to_look_is_one_day_for_a_scam_and_three_for_the_rest(s):
        s.d.report("a", "s1", "untrue", 0); s.assertEqual(s.d.ads["a"]["due"], 72 * H)
        s.d.report("a", "s2", "scam", 10 * H); s.assertEqual(s.d.ads["a"]["due"], 34 * H)
        s.d.add("b", "x", "nia"); s.d.report("b", "s1", "untrue", 0); s.d.report("b", "s2", "scam", 60 * H); s.assertEqual(s.d.ads["b"]["due"], 72 * H)      # never later than first said
        s.assertEqual(s.d.waiting(), ["a", "b"])

    def test_whoever_approved_it_or_stopped_it_never_judges_it(s):
        s.d.report("a", "s1", "scam", 0); s.assertEqual(s.d.decide("nia", "a", "back", "", "Fine", 1), "own")
        s.assertEqual(s.d.decide("ana", "a", "stop", "scam", "Promises money", 1), ""); s.assertEqual(s.d.appeal("a", 2), "")
        s.assertEqual(s.d.answer("ana", "a", "kept", "x", 3), "own"); s.assertEqual(s.d.answer("nia", "a", "restored", "x", 3), "own"); s.assertEqual(s.d.answer("lea", "a", "kept", "Same promise", 3), "")
        s.assertEqual(s.d.appeal("a", 4), "twice")

    def test_after_a_decision_the_count_starts_again(s):
        for i in "123": s.d.report("a", "s" + i, "untrue", 0)
        s.d.decide("ana", "a", "back", "", "It is true", 5); s.assertTrue(s.d.shows("a")); s.assertEqual(s.d.told_shop("a", "s1"), "showing")
        s.d.report("a", "s1", "untrue", 6); s.assertTrue(s.d.shows("a"))

    def test_nobody_reads_who_reported(s):
        s.d.report("a", "shop-secret", "scam", 0); s.d.decide("ana", "a", "stop", "scam", "Promises money", 1)
        s.assertEqual(s.d.told_advertiser("a"), {"state": "stopped", "rule": "scam", "why": "Promises money", "may_appeal": True})

    def test_three_stops_in_a_year_ask_for_a_person_and_a_restored_one_does_not_count(s):
        for i, x in enumerate("bcd"):
            s.d.add(x, "acme", "nia"); s.d.report(x, "s1", "scam", i); s.d.decide("ana", x, "stop", "scam", "Bad", i * D)
        s.assertTrue(s.d.look_at("acme", 3 * D)); s.assertFalse(s.d.look_at("acme", 365 * D)); s.assertTrue(s.d.shows("a"))      # its other adverts go on
        s.d.appeal("b", 3 * D); s.d.answer("lea", "b", "restored", "Licensed", 3 * D); s.assertFalse(s.d.look_at("acme", 3 * D))


class InTheCloud(unittest.TestCase):
    def setUp(s):
        s.p = Platform(); s.a = s.p.ads
        for m in ("m1", "m2", "m3", "m4"): s.p.register(m, "RW")
        s.c = s.a.create_campaign("acme", "food", {"en": "Bread"}, ["RW"], "cpm", 100, 10_000, "USD"); s.a.review(s.c)

    def test_the_whole_way_from_report_to_restored(s):
        a = s.a
        for m in ("m1", "m2"): s.assertFalse(a.report_ad(m, s.c, "untrue", 0)["paused"])
        s.assertFalse(a.report_ad("m1", s.c, "scam", 1)["counted"]); s.assertIn(s.c, a._active())
        s.assertTrue(a.report_ad("m3", s.c, "untrue", 2)["paused"]); s.assertNotIn(s.c, a._active())
        with s.assertRaises(ValueError): a.decide_ad("ana", s.c, "stop", "", "x", 3)
        a.decide_ad("ana", s.c, "change", "untrue", "Say the real price", 3); s.assertEqual(a.for_advertiser("acme")[s.c]["why"], "Say the real price")
        with s.assertRaises(PermissionError): a.resend_ad("other", s.c, {"en": "Bread 1"}, 4)
        a.resend_ad("acme", s.c, {"en": "Bread, 1 dollar"}, 4); s.assertNotIn(s.c, a._active())
        a.decide_ad("ana", s.c, "stop", "untrue", "Still not the price", 5); a.appeal_ad("acme", s.c, 6)
        with s.assertRaises(PermissionError): a.answer_appeal("ana", s.c, "restored", "x", 7)
        a.answer_appeal("lea", s.c, "restored", "The price is right", 7); s.assertIn(s.c, a._active()); s.assertEqual(a._active()[s.c]["creative"], {"en": "Bread, 1 dollar"})
        s.assertNotIn("m1", json.dumps(a.for_advertiser("acme"))); s.assertEqual(a.for_advertiser("other"), {})


if __name__ == "__main__":
    unittest.main()
