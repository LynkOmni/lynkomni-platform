"""The staff review of display names and pictures (catalog/look-review.v1.json; build section 12, tables 103.9 and 106.9), step by step."""
import json, os, subprocess, sys, unittest

from core import look_review as L
from services.control import COMPANY
from services.platform import Platform
from tests.test_branding import I
from tests.test_picture_scan import PSM, png
from tests.test_real_names import T0

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T, H = 29_900_000, 60
STAFF = {"ada": "check_lead", "sami": "check_reviewer", "eva": "check_reviewer", "ola": "owner"}


class TheDesk(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "look_review_vectors.py"), "--check"]).returncode, 0)

    def test_the_register_agrees_with_what_it_names(self):
        for w in L.R["why"].values(): self.assertTrue(set(w["for"]) <= set(L.R["kinds"]))
        with open(os.path.join(ROOT, "catalog", "safety.v1.json"), encoding="utf-8") as f: s = json.load(f)
        self.assertEqual(L.R["again_days"], s["appeal"]["days"]); self.assertTrue(set(L.R["danger"]) <= set(s["reasons"]))

    def test_what_is_hidden_before_a_person_looks(self):
        d = L.Desk(STAFF)
        for i, why in (("a", "harmful"), ("b", "copies"), ("c", "asked")): d.tell(i, "picture", why, T, "x", "o"); self.assertTrue(d.cases[i]["hidden"])
        for n in range(2): d.tell("e", "picture", "not_theirs", T, f"p{n}", "o"); d.tell("e", "picture", "not_theirs", T, "p0", "o")
        self.assertFalse(d.cases["e"]["hidden"], "one person counts once"); d.tell("e", "picture", "other", T, "p9", "o"); self.assertTrue(d.cases["e"]["hidden"])
        for n in range(4): d.tell("n", "name", "harmful", T, f"p{n}", "o")
        self.assertFalse(d.cases["n"]["hidden"], "an account always needs a name"); self.assertEqual(d.tell("a", "picture", "other", T, "o", "o"), "own")

    def test_nobody_looks_twice_at_the_same_or_at_their_own(self):
        d = L.Desk(STAFF); d.tell("a", "picture", "harmful", T, "x", "sami"); self.assertEqual(d.next("sami", T), ("", "none")); self.assertEqual(d.next("eva", T), ("a", ""))
        self.assertEqual(d.decide("eva", "a", "not_fine", "harmful", "An insult", T + 5), ""); self.assertEqual(d.again("a", "zoe", T + 6), "case"); self.assertEqual(d.again("a", "sami", T + 6), "")
        self.assertTrue(d.cases["a"]["hidden"]); self.assertEqual(d.next("eva", T + 7), ("", "none")); self.assertEqual(d.next("ada", T + 7), ("a", ""))
        d.decide("ada", "a", "fine", "allowed", "A joke about himself", T + 9); self.assertEqual((d.cases["a"]["again"], d.cases["a"]["hidden"]), ("restored", False))
        self.assertEqual(d.next("zed", T), ("", "role"))

    def test_an_answered_report_is_not_opened_again_by_the_same_few(self):
        d = L.Desk(STAFF); d.tell("a", "picture", "copies", T, "x", "o"); d.next("eva", T); d.decide("eva", "a", "fine", "own", "It is their own brand", T)
        for n in range(4): self.assertEqual(d.tell("a", "picture", "copies", T, f"p{n}", "o"), "settled"); d.tell("a", "picture", "copies", T, f"p{n}", "o")
        self.assertFalse(d.cases["a"]["hidden"]); self.assertEqual(d.tell("a", "picture", "copies", T, "p4", "o"), ""); self.assertEqual(d.cases["a"]["state"], "waiting"); self.assertEqual(len(d.cases["a"]["by"]), 5)

    def test_another_look_once_and_in_time(self):
        d = L.Desk(STAFF)
        for i in "ab": d.tell(i, "picture", "adult", T, "x", "o"); d.next("eva", T); d.decide("eva", i, "not_fine", "adult", "Not for everyone", T)
        self.assertEqual(d.over(T + 183 * 1440), []); self.assertEqual(d.again("a", "o", T + 183 * 1440 + 1), "late"); self.assertEqual(d.over(T + 183 * 1440 + 1), ["a", "b"])
        self.assertEqual(d.again("b", "o", T + 10), ""); d.next("ada", T + 11); d.decide("ada", "b", "not_fine", "adult", "Still so", T + 12); self.assertEqual(d.again("b", "o", T + 13), "once"); self.assertEqual(d.over(T + 13), ["b"])


class InTheCloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.r = self.p.look_review
        for k, v in STAFF.items(): self.r.staff(k, v)

    def person(self, u="grace.u", name="Grace"):
        a = self.p.account; x = a.begin_sign_up(u, adult_confirmed=True, now=T0); a.set_legal_name(x["person"], "Grace Uwase", "vault:1"); a.set_display_name(x["person"], name, now=T0); return x["person"]

    def look(self, **kw):
        got, why = self.r.next("eva", kw.get("now")); self.assertEqual(why, ""); return got

    def picture(self, owner="m1", seed=1):
        im = PSM.Image.effect_noise((900, 900), 90).convert("RGB"); return self.p.images.add(owner, "product_photo", png(im), for_id="i1")["picture_id"]

    def told(self): return [k["kind"] if "kind" in k else k for k in self.p.notifier.lines.values()]

    def test_a_reported_picture_goes_and_comes_back(self):
        im = self.p.images; a = self.picture(); self.assertEqual(im.shown("m1", "product_photo", "i1"), [a])
        self.assertFalse(im.report(a, "not_theirs", "v1")["held"]); self.assertFalse(im.report(a, "not_theirs", "v1")["held"]); self.assertFalse(im.report(a, "other", "v1")["held"]); self.assertTrue(im.report(a, "harmful", "v2")["held"])
        self.assertEqual(im.shown("m1", "product_photo", "i1"), []); got = self.look(); s = self.r.seen("eva", got); self.assertEqual((s["people"], s["of"], s["why"]), (2, "product_photo", ["not_theirs", "other", "harmful"]))
        self.assertNotIn("v1", json.dumps(s)); self.assertNotIn("owner", s)
        with self.assertRaises(PermissionError): self.r.seen("ada", got)
        self.assertEqual(self.r.decide("eva", a, "not_fine", "harmful", ""), "words"); self.assertEqual(self.r.decide("eva", a, "not_fine", "harmful", "An insult"), "")
        self.assertTrue(im.store.get(f"{a}/256"), "kept while another look may be asked"); self.assertEqual(self.r.again(a, "m1"), ""); self.assertEqual(self.r.next("ada")[0], a); self.r.decide("ada", a, "fine", "allowed", "It is a sauce name")
        self.assertEqual(im.shown("m1", "product_photo", "i1"), [a]); self.assertFalse(im.report(a, "harmful", "v3")["held"], "already answered")
        log = json.dumps([e["payload"] for e in self.p.c.store.since(COMPANY) if e["type"].startswith("look.")]); self.assertNotIn("insult", log); self.assertNotIn('"v2"', log)

    def test_a_refused_picture_is_deleted_when_nobody_can_ask_any_more(self):
        im = self.p.images; a = self.picture(); now = 1_800_000_000; im.review(a, "m1", "adult", "v1", now); self.r.next("eva", now); self.r.decide("eva", a, "not_fine", "adult", "Not for everyone", now)
        self.r.tidy(now + 183 * 86400); self.assertTrue(im.store.get(f"{a}/256")); self.r.tidy(now + 184 * 86400); self.assertFalse(im.store.get(f"{a}/256"))
        with self.assertRaises(KeyError): im.report(a, "other")

    def test_danger_goes_to_lynksafety_and_the_files_are_kept(self):
        im = self.p.images; a = self.picture(); im.report(a, "adult", "v1"); self.look(); r, rid = self.r.danger("eva", a, "child"); self.assertEqual(r, ""); self.assertTrue(rid.startswith("LORPT-"))
        im.remove("m1", a); self.assertEqual(im.shown("m1", "product_photo", "i1"), []); self.assertTrue(im.store.get(f"{a}/256")); self.assertEqual(self.r.again(a, "m1"), "case")

    def test_a_name_gives_way_to_the_earlier_one_and_the_next_is_free(self):
        a, who = self.p.account, self.person(); DAY = 86400
        for n, x in enumerate(("Kivu Bank Help", "Kivu Bank Team", "Kivu Bank")): a.set_display_name(who, x, now=T0 + (n + 1) * DAY)
        self.r.report_name(who, "copies", "v1", T0 + 4 * DAY); self.r.next("eva", T0 + 4 * DAY); s = self.r.seen("eva", f"name:{who}", T0 + 4 * DAY)
        self.assertEqual((s["name"], s["earlier"]), ("Kivu Bank", ["Grace", "Kivu Bank Help", "Kivu Bank Team"])); self.assertNotIn("Uwase", json.dumps(s))
        self.assertEqual(self.r.decide("eva", f"name:{who}", "not_fine", "adult", "x", T0 + 4 * DAY), "reason"); self.r.decide("eva", f"name:{who}", "not_fine", "copies", "It is a bank", T0 + 4 * DAY)
        self.assertEqual(a.display_name(who, T0 + 4 * DAY)["name"], "Kivu Bank Team")
        with self.assertRaises(ValueError): a.set_display_name(who, "kivu bank", now=T0 + 5 * DAY)
        a.set_display_name(who, "Grace U", now=T0 + 5 * DAY); self.assertEqual(a.display_name(who, T0 + 5 * DAY)["name"], "Grace U")
        with self.assertRaises(PermissionError): a.set_display_name(who, "Grace V", now=T0 + 6 * DAY)

    def test_a_first_name_refused_shows_the_username_and_may_come_back(self):
        a, who = self.p.account, self.person(name="Stupid Fool"); case = f"name:{who}"; self.assertEqual(self.r.desk.cases[case]["why"], ["doubtful"]); self.assertEqual(a.display_name(who, T0)["name"], "Stupid Fool", "a word list never decides")
        self.r.next("eva", T0); self.r.decide("eva", case, "not_fine", "harmful", "An insult", T0); self.assertEqual(a.display_name(who, T0)["name"], "@grace.u")
        self.assertEqual(self.r.again(case, who, T0 + 60), ""); self.r.next("ada", T0 + 60); self.r.decide("ada", case, "fine", "own", "It is his stage name", T0 + 60); self.assertEqual(a.display_name(who, T0 + 60)["name"], "Stupid Fool")

    def test_asking_for_a_check_reaches_the_desk(self):
        im = PSM.with_text(PSM.scene(700, 700), "SALE 50% OFF", (80, 300), 60); r = self.p.images.add("m1", "product_photo", png(im), for_id="i1", ask_for_check=True); self.assertEqual(r["state"], "accepted")
        self.assertEqual(self.r.board("check_lead")["picture"], 1); self.assertEqual(self.look(), r["picture_id"]); s = self.r.seen("eva", r["picture_id"]); self.assertEqual((s["why"], s["found"], s["people"]), (["asked"], ["text"], 0))
        self.r.decide("eva", r["picture_id"], "fine", "allowed", "The writing is on the shirt"); self.assertEqual(self.p.images.shown("m1", "product_photo", "i1"), [r["picture_id"]])
        with self.assertRaises(PermissionError): self.r.board("check_reviewer")


if __name__ == "__main__":
    unittest.main()
