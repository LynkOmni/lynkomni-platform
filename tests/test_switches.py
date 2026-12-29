"""SWITCHES (owner, 29 December 2026): each expected answer is worked by hand from the rule beside it."""
import json, re, subprocess, sys, unittest
from pathlib import Path
from core.switches import RULES, Switches, look_again_s, problems

ROOT = Path(__file__).resolve().parents[1]
STAFF = {"ama": "status_lead", "ben": "engineer_on_call", "sam": "support_lead"}


def status_services():
    s = (ROOT / "ts" / "src" / "status.generated.ts").read_text(encoding="utf-8")
    return [x["id"] for x in json.loads(re.search(r"STATUS_SERVICES[^=]*= (\[.*?\]);\n", s, re.S).group(1))]


def ask(**more):
    return {"by": "ama", "what": "pos", "to": "off", "why": "Repair", "minutes": 60, "second": "ben", **more}


class Asking(unittest.TestCase):
    def setUp(self):
        self.votes = 0
        self.s = Switches(STAFF, status_services(), lambda what: self.votes)

    def test_every_service_has_its_switch_and_the_register_agrees(self):
        self.assertEqual(problems(status_services()), [])
        for x in status_services():
            self.assertTrue(self.s.switch(ask(what=x), 0)["ok"], x)
            self.assertEqual(self.s.position(x, "RW"), "off")

    def test_everything_missing_is_said_at_once(self):
        self.assertEqual(self.s.switch({"by": "ama", "what": "pos", "to": "off"}, 0), {"ok": False, "why": ["why", "until", "second"]})
        self.assertEqual(self.s.switch(ask(minutes=481, second="ama"), 0)["why"], ["too_long", "second_same"])
        self.assertEqual(self.s.switch(ask(second="sam"), 0)["why"], ["second_right"])
        self.assertEqual(self.s.switch(ask(by="sam"), 0)["why"], ["right"])
        self.assertEqual((self.s.now, self.s.log), ({}, []))

    def test_an_open_vote_is_never_cut_off_alone_or_by_the_master(self):
        self.votes = 1
        for what in ("vote", "everything"):
            self.assertEqual(self.s.switch(ask(what=what), 0)["why"], ["open_votes"])
        self.assertTrue(self.s.switch(ask(what="website"), 0)["ok"])
        self.assertEqual(self.s.position("vote", "RW"), "on")

    def test_an_emergency_counts_at_once_and_the_owner_hears_after_fifteen_minutes(self):
        self.assertTrue(self.s.switch(ask(emergency=True, second=None), 100)["ok"])
        self.assertEqual(self.s.position("pos", "RW"), "off")
        self.assertEqual((self.s.owner_to_tell(114), self.s.owner_to_tell(115)), ([], ["pos"]))
        self.assertEqual(self.s.position("pos", "RW"), "off", "the clock switches nothing on")
        self.assertEqual(self.s.confirm("pos", "ama", 116)["why"], ["second_same"])
        self.assertTrue(self.s.confirm("pos", "ben", 116)["ok"])
        self.assertEqual(self.s.owner_to_tell(999), [])


class Working(unittest.TestCase):
    def setUp(self):
        self.s = Switches(STAFF, status_services())

    def test_the_master_stops_everything_but_what_stays_on(self):
        self.s.switch(ask(what="everything"), 0)
        for x in [*status_services(), "website"]:
            self.assertFalse(self.s.may(x, "RW", "see"))
            for thing in RULES["stays_on"]:
                self.assertTrue(self.s.may(x, "RW", "change", thing))

    def test_look_only_and_the_strictest_counts(self):
        self.s.switch(ask(to="look"), 0)
        self.assertTrue(self.s.may("pos", "RW", "see")); self.assertFalse(self.s.may("pos", "RW", "change")); self.assertTrue(self.s.may("acc", "RW", "change"))
        self.s.switch(ask(what="everything", countries=["KE"]), 0)
        self.assertEqual([self.s.position("pos", c) for c in ("RW", "KE")], ["look", "off"])

    def test_it_opens_step_by_step_and_only_after_its_checks(self):
        self.s.switch(ask(), 0)
        self.assertEqual(self.s.open("pos", "ama", "everyone", 5, True)["why"], ["step"])
        self.assertEqual(self.s.open("pos", "ama", "staff", 5, False)["why"], ["checks"])
        self.assertTrue(self.s.open("pos", "ama", "staff", 5, True)["ok"])
        self.assertEqual((self.s.position("pos", "RW"), self.s.position("pos", "RW", True)), ("off", "on"))
        self.assertTrue(self.s.open("pos", "ama", "country", 6, True, "RW")["ok"])
        self.assertEqual((self.s.position("pos", "RW"), self.s.position("pos", "KE")), ("on", "off"))
        self.assertTrue(self.s.open("pos", "ben", "everyone", 7, True)["ok"])
        self.assertEqual(self.s.position("pos", "KE"), "on")
        self.assertEqual([x["act"] for x in self.s.log], ["switched", "open_staff", "open_country", "open_everyone"])

    def test_the_page_is_honest_when_it_takes_longer(self):
        self.s.switch(ask(), 1000)                                            # 60 minutes: back at 1060
        p = self.s.page("pos", "RW", 1050)
        self.assertEqual((p["back_at"], p["late"], p["try_again_s"]), (1060, False, 600))   # 10 minutes = 600 seconds
        p = self.s.page("pos", "RW", 1061)
        self.assertEqual((p["back_at"], p["late"], p["try_again_s"]), (None, True, 60))
        self.assertIsNone(self.s.page("acc", "RW", 1050))
        self.assertEqual([look_again_s(c) for c in (0, 500, 999)], [60, 75, 89])

    def test_the_generated_files_are_current(self):
        files = [ROOT / "ts/src/switches.generated.ts", ROOT / "contract/vectors/switches.v1.json"]; was = [f.read_bytes() for f in files]
        subprocess.run([sys.executable, str(ROOT / "tools/switches_vectors.py")], check=True)
        self.assertEqual(was, [f.read_bytes() for f in files])


if __name__ == "__main__":
    unittest.main()
