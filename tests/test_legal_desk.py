"""The desk for legal requests, and a legal name with the person's own yes (catalog/legal-desk.v1.json; build section 12, table 103.9)."""
import json, os, subprocess, sys, unittest

from core import legal_desk as L
from services.control import COMPANY
from services.platform import Platform
from tests.test_real_names import T0

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAY, LAW, PAPER = 86400, "legal_reviewer", "LODOC-4820-5137-3967"


class Desk(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform(); self.a, self.d = self.p.account, self.p.legal_desk; w = self.a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True, country="RW")["person"]
        self.a.set_legal_name(w, "Grace Uwase", self.p.vault.put(w, "legal_name", "Grace Uwase")); self.a.set_display_name(w, "Grace", now=T0); self.who = w

    def ask(self, fields=("username", "legal_name", "activity"), basis="court_order"):
        r, i = self.d.open(LAW, "lea", "The Commercial Court", "RW", PAPER, basis, self.who, list(fields), T0); self.assertEqual(r, ""); return i

    def log(self): return json.dumps([[e["type"], e["payload"]] for e in self.p.c.store.since(COMPANY)], ensure_ascii=False)

    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, os.path.join(ROOT, "tools", "legal_desk_vectors.py"), "--check"]).returncode, 0)

    def test_confirmed_first_then_two_people_and_only_what_was_approved(self):
        i = self.ask(); self.assertEqual(self.d.propose(LAW, "lea", i, ["username"], "", "Article 12"), "confirm"); self.assertEqual(self.d.confirm(LAW, "lea", i, "the letter"), "how"); self.assertEqual(self.d.confirm(LAW, "lea", i, "official_number"), "")
        self.assertEqual(self.d.propose(LAW, "lea", i, ["contact"], "", "Article 12"), "fields", "nothing beyond what the paper asks"); self.assertEqual(self.d.propose(LAW, "lea", i, ["username", "legal_name"], "", "Article 12"), "")
        self.assertEqual(self.d.approve(LAW, "lea", i, T0), "same_person"); self.assertEqual(self.d.answer(LAW, "lea", i, T0)[0], "request"); self.assertEqual(self.d.approve("owner", "ola", i, T0), "")
        self.assertEqual(self.d.answer(LAW, "lea", i, T0 + 60), ("", {"username": "grace.k", "legal_name": "Grace Uwase"})); self.assertEqual(self.d.answer(LAW, "max", i, T0)[0], "person"); self.assertEqual(self.d.answer(LAW, "lea", i, T0 + 7 * DAY)[0], "ended")
        self.assertEqual([w["use"] for w in self.a.legal_name_went(self.who)], ["legal_request"]); self.assertEqual(self.d.about_me(self.who)[0]["given"], ["username", "legal_name"])
        self.assertNotIn("Uwase", self.log()); self.assertNotIn("Article", self.log())
        year = self.p.check_trust._year(int(T0 // DAY))["authority"]["RW"]; self.assertEqual((year["received"], year["answered"], year["refused"]), (1, 1, 0))

    def test_a_ban_on_telling_ends_by_itself_and_then_everything_is_told(self):
        i = self.ask(("legal_name",)); self.d.confirm(LAW, "lea", i, "in_person"); self.d.propose(LAW, "lea", i, ["legal_name"], "", "The order forbids telling", 30); self.d.approve("owner", "ola", i, T0); self.assertEqual(self.d.answer("owner", "ola", i, T0 + 60)[1]["legal_name"], "Grace Uwase")
        self.assertEqual((self.a.legal_name_went(self.who), self.d.about_me(self.who)), ([], [])); self.assertFalse([e for e in self.p.c.store.since(self.who) if e["type"].startswith("LegalName")])
        self.d.tell(T0 + 29 * DAY); self.assertEqual(self.d.about_me(self.who), []); self.d.tell(T0 + 30 * DAY); self.assertEqual(len(self.d.about_me(self.who)), 1)
        self.assertEqual([(w["use"], w["at"]) for w in self.a.legal_name_went(self.who)], [("legal_request", T0 + 60)], "with the day it really went"); self.d.tell(T0 + 31 * DAY); self.assertEqual(len(self.a.legal_name_went(self.who)), 1)

    def test_a_request_that_is_not_real_or_asks_what_nobody_has(self):
        for f in L.R["never"]: self.assertEqual(self.d.open(LAW, "lea", "The Court", "RW", PAPER, "court_order", self.who, ["username", f], T0)[0], "never")
        i = self.ask(); self.assertEqual(self.d.propose(LAW, "lea", i, [], "too_wide", "Asks for everyone"), "confirm"); self.assertEqual(self.d.propose(LAW, "lea", i, [], "not_real", "The court never sent it"), ""); self.d.approve("owner", "ola", i, T0)
        self.assertEqual(self.d.answer(LAW, "lea", i, T0)[0], "request"); self.assertEqual(self.d.about_me(self.who)[0]["given"], []); self.assertEqual(self.d.requests.board(T0 // 60)["open"], 0)
        self.assertEqual(self.d.open("check_lead", "ada", "The Court", "RW", PAPER, "court_order", self.who, ["username"], T0)[0], "role")

    def test_a_life_in_danger_goes_first(self):
        i, j = self.ask(), self.ask(basis="life_in_danger"); q = self.d.requests.all; self.assertEqual((q[i]["due"] - q[i]["at"], q[j]["due"] - q[j]["at"]), (240 * 60, 4 * 60))

    def test_a_name_only_with_the_persons_yes_for_one_day_and_one_person(self):
        r, n = self.d.ask_name(LAW, "lea", "LOCASE-1", self.who, "papers_differ", T0); self.assertEqual(r, ""); self.assertEqual(self.d.see_name(LAW, "lea", n, T0), ("yes", "")); self.assertEqual(self.d.person_says(n, "someone", True, T0), "request")
        self.assertEqual(self.d.person_says(n, self.who, True, T0), ""); self.assertEqual(self.d.see_name(LAW, "ada", n, T0)[0], "person"); self.assertEqual(self.d.see_name(LAW, "lea", n, T0 + 60), ("", "Grace Uwase"))
        self.assertEqual([w["receiver"] for w in self.a.legal_name_went(self.who)], ["support"]); self.assertEqual(self.d.see_name(LAW, "lea", n, T0 + DAY)[0], "yes"); self.assertNotIn("Uwase", self.log())

    def test_a_yes_can_be_taken_back_here_or_on_the_consents_page(self):
        _, n = self.d.ask_name(LAW, "lea", "LOCASE-1", self.who, "payout_name", T0); self.d.person_says(n, self.who, True, T0); self.assertEqual(self.d.person_says(n, self.who, False, T0 + 60), ""); self.assertEqual(self.d.see_name(LAW, "lea", n, T0 + 61)[0], "yes"); self.assertEqual(self.a.consents(self.who, T0 + 61), [])
        _, n = self.d.ask_name(LAW, "lea", "LOCASE-2", self.who, "payout_name", T0); self.d.person_says(n, self.who, True, T0); self.a.withdraw_consent(self.who, self.a.consents(self.who, T0 + 1)[0]["locns"], now=T0 + 2); self.assertEqual(self.d.see_name(LAW, "lea", n, T0 + 120)[0], "yes")


if __name__ == "__main__":
    unittest.main()
