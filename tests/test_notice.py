"""NOTICE (owner 2026-12-25): the one controller of everything that pops up, rings or asks (core/notice.py, ts/src/notice.ts)."""
import glob, json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import notice as N, permissions as P  # noqa: E402
from services.messages import Notifier  # noqa: E402

DRAWS = re.compile(r"role=\\?\"(?:dialog|alertdialog)|setAttribute\(\"role\", \"(?:dialog|alertdialog)|showModal\(|<dialog")


class Register(unittest.TestCase):
    def test_whole_and_up_to_date(self):
        self.assertEqual(N.problems(), [])
        r = subprocess.run([sys.executable, "tools/notice_vectors.py", "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertEqual(N.REG["protected"], P.REG["never_on"], "one list of protected steps")

    def test_every_message_answers_the_nine_questions(self):
        for k in N.KINDS:
            a = N.answers(k)
            self.assertEqual(list(a), N.REG["questions"], k)
            self.assertTrue(all(a.values()), f"{k}: a question has no answer")

    def test_no_part_draws_a_pop_up_that_is_not_listed(self):
        listed = {p["file"] for p in N.REG["popups"]}
        for f in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")):
            if DRAWS.search(open(f, encoding="utf-8").read()):
                self.assertIn(os.path.relpath(f, ROOT), listed, "add it to catalog/notice.v1.json popups")
        own = {os.path.basename(os.path.dirname(f)) for f in glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts")) if DRAWS.search(open(f, encoding="utf-8").read())}
        self.assertEqual(own - set(N.REG["screens"]), set(), "a screen uses the shared parts, never a sheet of its own")
        for p in N.REG["popups"]:
            self.assertTrue(os.path.exists(os.path.join(ROOT, p["file"])), p["file"])


class EveryFunction(unittest.TestCase):
    """Points 89 and 97 to 100: made from the registers, so nothing new can stay without an answer."""
    def test_every_function_answers_the_nine_questions_and_every_link_says_something(self):
        from core import notice_functions as F
        self.assertEqual(F.problems(), [])
        c = F.counts()
        self.assertEqual(sum(c["links"].values()), len(F.LINKS)); self.assertGreater(c["links"]["tells"], 0)

    def test_what_is_new_starts_private_quiet_and_without_buttons(self):
        from core import notice_functions as F
        for w, i, a in F.every():
            if w in ("automation", "skill"):
                self.assertIn("no sound", a["level_and_sound"], i); self.assertEqual(a["locked_screen"], "neutral", i)
                self.assertTrue(isinstance(a["actions"], str) or all(x.split(":")[1] in ("unlock", "open") for x in a["actions"]), i)

    def test_no_part_of_notice_costs_lynkomni_anything(self):
        import json as J
        led = J.load(open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8"))
        names = [e["id"] for e in led["entries"]] if "entries" in led else []
        for f in ("services/web_push.py", "services/notice_care.py", "core/notice.py", "core/notice_functions.py", "core/sounds.py"):
            src = open(os.path.join(ROOT, f), encoding="utf-8").read()
            self.assertNotIn("providers", src, f"{f} uses no partner, so nobody can send LynkOmni a bill for it")
            self.assertFalse([n for n in names if f'"{n}"' in src], f)


class Rules(unittest.TestCase):
    def test_nothing_during_a_protected_step_but_danger_and_security(self):
        for s in N.REG["protected"]:
            for f in N.ORDER:
                self.assertEqual(N.may_show(f, s, asked=True), "show" if f in ("danger", "security") else "wait", (s, f))

    def test_sensitive_messages_never_show_in_full_on_a_locked_phone(self):
        for k in ("payslip_ready", "vote_results", "new_sign_in", "report_card_ready", "check_not_passed", "payout_failed", "learner_absent"):
            self.assertNotEqual(N.locked(k, "full"), "full", k)
        self.assertEqual(N.locked("order_step", "full"), "full")
        self.assertEqual(N.locked("booking_confirmed", "full", private=True), "neutral")
        self.assertEqual(N.locked("order_step", "full", shared=True), "none")
        self.assertEqual(N.locked("protection_alert", "full"), "level")

    def test_only_harmless_actions_work_without_unlocking(self):
        for k, x in N.KINDS.items():
            for a in N.present(k, "locked")["actions"]:
                if a["way"] == "here":
                    self.assertIn(a["id"], (*N.REG["actions"]["here"], "confirm"), k)
        self.assertEqual(N.action_way("assist_needs_confirm", "confirm"), "unlock")
        self.assertEqual(N.action_way("booking_reminder", "confirm"), "here")

    def test_the_whole_screen_is_only_for_sos(self):
        self.assertEqual([k for k in N.KINDS if N.present(k)["shape"] == "full_screen"], ["duress_alert"])


class Engine(unittest.TestCase):
    def test_after_a_day_offline_what_is_over_does_not_ring_and_danger_comes_first(self):
        n = Notifier()
        n.notify("queue_your_turn", "p", "e1", 1000, online=False)
        n.notify("order_step", "p", "e2", 1000, record="LOORD-1", online=False)
        n.notify("booking_reminder", "p", "e3", 1000, online=False, until=5000)
        n.notify("protection_alert", "p", "e4", 1000, online=False)
        got = n.reconnect("p", 1000 + 86400)
        self.assertEqual([(l["kind"], l["rings"]) for l in got], [("protection_alert", True), ("queue_your_turn", False), ("order_step", True), ("booking_reminder", False)])

    def test_what_is_no_longer_true_leaves_everyone_and_an_alert_does_not(self):
        n = Notifier()
        a = n.notify("approval_waiting", "a", "e1", 1000)["nid"]
        n.notify("approval_waiting", "b", "e1", 1000)
        self.assertEqual(n.take_back(a, 1100), {"state": "taken_back", "lines": 2})
        self.assertEqual(n.bell("b", now=1200), {"new": [], "earlier": []})
        self.assertTrue(n.changes("b", 1050)[0]["cleared"])
        d = n.notify("protection_alert", "a", "e2", 1000)["nid"]
        self.assertEqual(n.take_back(d)["state"], "refused")

    def test_a_private_record_stays_neutral_on_the_locked_screen(self):
        n = Notifier()
        kw = {"prefs": {"lock_screen": {"booking_confirmed": "full"}}}
        self.assertEqual(n.lines[n.notify("booking_confirmed", "p", "e1", 1000, **kw)["nid"]]["show"]["words"], "full")
        self.assertEqual(n.lines[n.notify("booking_confirmed", "p", "e2", 1000, private=True, **kw)["nid"]]["show"]["words"], "neutral")


if __name__ == "__main__":
    unittest.main()
