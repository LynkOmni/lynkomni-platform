"""Health rules per country (MED-02; core/health_rules.py, catalog/health-countries.v1.json, each pack's "health"). The answers used here are
invented for the test, never a real country's law. Every expected day is worked by hand beside it (TST-001)."""
import json
import os
import subprocess
import sys
import unittest

from core import health_rules as HR
from services.health import DAY, HealthCloud
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = os.path.join(ROOT, "contract", "country-packs")
YES = {"record_keep_years": 10, "child_keep_age": 25, "child_decides_age": 16, "stays_in_country": False, "electronic_only": True,
       "electronic_signature": True, "copy_days": 14, "breach_hours": 48}
T = 1_798_200_000                                                       # 25 December 2026


class Rules(unittest.TestCase):
    def test_every_pack_has_every_question_and_no_answer_is_invented(self):
        for tool in ("country_health.py", "country_packs.py"):
            r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", tool), "--check"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        for n in os.listdir(PACKS):
            with open(os.path.join(PACKS, n), encoding="utf-8") as f:
                h = json.load(f)["health"]
            self.assertTrue(h["confirmed"] or set(h["answers"].values()) == {None}, n)
        with open(os.path.join(ROOT, "providers", "registry.v1.json"), encoding="utf-8") as f:
            self.assertIn("health_country_rules", [x["id"] for x in json.load(f)["later"]])

    def test_only_an_answer_two_people_wrote_and_read_with_the_lawyers_paper_counts(self):
        h = json.loads(json.dumps(HR.EMPTY))
        h["answers"].update(YES)
        self.assertEqual(HR.law(h), {}, "not confirmed")
        h.update(confirmed=True, paper="DOC-1", written_by="ann", read_by="ann", day="2026-12-25")
        self.assertEqual(HR.law(h), {}, "one person twice is one")
        h["read_by"] = "ben"
        self.assertEqual(HR.law(h), YES)
        for k, bad in (("record_keep_years", 0), ("record_keep_years", True), ("copy_days", 91), ("video_visit", "yes")):
            x = json.loads(json.dumps(h))
            x["answers"][k] = bad
            self.assertEqual(HR.law(x), {}, k)
        self.assertFalse(HR.look_again(h, "2027-12-24"))                # 364 days
        self.assertTrue(HR.look_again(h, "2027-12-25"))                 # 365 days
        self.assertEqual(HR.law(h), YES, "an old paper switches nothing off")

    def test_no_answer_is_never_a_yes(self):
        for w in HR.ALLOW:
            self.assertTrue(HR.allows(None, w), "practice")
            self.assertFalse(HR.allows({}, w))
            self.assertFalse(HR.allows({w: False}, w))
            self.assertTrue(HR.allows({w: True}, w))
        with self.assertRaises(KeyError):
            HR.allows({}, "record_keep_years")
        self.assertEqual((HR.number({}, "copy_days"), HR.number(YES, "copy_days"), HR.number({}, "breach_hours"), HR.number({}, "record_keep_years")), (30, 14, 72, None))

    def test_a_country_opens_only_with_every_must_answer(self):
        self.assertIsNone(HR.may_open(YES, False))
        for k in HR.MUST:
            self.assertEqual(HR.may_open({a: b for a, b in YES.items() if a != k}, True), "not_confirmed", k)
        self.assertEqual(HR.may_open({**YES, "electronic_only": False}, True), "paper_needed")
        self.assertEqual(HR.may_open({**YES, "stays_in_country": True}, False), "store_needed")
        self.assertIsNone(HR.may_open({**YES, "stays_in_country": True}, True))

    def test_how_long_a_record_is_kept(self):
        self.assertIsNone(HR.keep_until({}, "2026-12-25", "1984-05-30"))
        self.assertEqual(HR.keep_until(YES, "2026-12-25", "1984-05-30"), "2036-12-25")      # an adult: 2026 + 10
        self.assertEqual(HR.keep_until(YES, "2026-12-25", "2019-03-01"), "2044-03-01")      # a child: 2019 + 25, later than 2036
        self.assertEqual(HR.keep_until(YES, "2026-12-25", "2019"), "2044-12-31")            # only the year: its last day
        self.assertEqual(HR.keep_until(YES, "2026-12-25", None), "2051-12-25")              # no birth day: as if born that day, 2026 + 25
        self.assertEqual(HR.keep_until(YES, "2024-02-29", "1984"), "2034-03-01")            # no 29 February in 2034

    def test_from_when_a_young_person_decides_alone(self):
        self.assertFalse(HR.decides_alone(YES, "2010-12-26", "2026-12-25"))                 # 16 tomorrow
        self.assertTrue(HR.decides_alone(YES, "2010-12-25", "2026-12-25"))                  # 16 today
        self.assertFalse(HR.decides_alone({}, "2010-12-25", "2026-12-25"))                  # no answer: 18
        self.assertTrue(HR.decides_alone(YES, None, "2026-12-25"), "without a birth day nobody else takes their place")
        self.assertGreaterEqual(HR.adult_age("RW"), 18)


class Cloud(unittest.TestCase):
    """Real places in four countries, each with its own answers (invented)."""
    def setUp(self):
        self.p = Platform()
        self.now = T
        self.laws = {"RW": {**YES, "insurer_link": True}, "KE": {**YES, "records_abroad": True}, "GH": {**YES, "stays_in_country": True}, "ML": {}}
        self.h = HealthCloud(self.p, key=b"k" * 32, now=lambda: self.now, countries=self.laws, first_patient=True)

    def place(self, country, practice=False):
        a = self.h.open_place(f"m-{country}", country, practice=practice)
        self.h.add_staff(a, "own", "owner", "own", now=0)
        for who, role in (("rex", "reception"), ("ama", "doctor")):
            self.h.add_staff(a, who, role, "own", now=0)
        self.h.add_device(a, f"dev-{a}", "staff", "own", now=0)
        return a

    def person(self, a, born=None):
        c, m = self.h._place(a)["code"], self.now // 60
        code = self.h.db.execute("select code from hc_devices where device=?", (f"dev-{a}",)).fetchone()[0]
        p = f"{code}-P1"
        ops = [{"id": f"{code}:1", "at": m, "by": "rex", "p": p, "kind": "patient", "d": {"ref": "v-1"}}]
        if born:
            ops.append({"id": f"{code}:2", "at": m, "by": "rex", "p": p, "kind": "field", "d": {"field": "born", "value": born, "on": []}})
        self.assertEqual(self.h.take(f"dev-{a}", ops)["aside"], [], c)
        return p

    def test_a_real_place_opens_only_where_the_lawyer_and_the_store_allow_it(self):
        self.place("RW")
        for c in ("GH", "ML"):
            with self.assertRaisesRegex(PermissionError, "Coming to your country soon."):
                self.place(c)
            self.place(c, practice=True)
        self.h.stores = frozenset({"GH"})
        self.place("GH")
        real = HealthCloud(self.p, key=b"k" * 32, first_patient=True)       # the real packs: no country has an answer yet
        self.assertEqual([c[:2] for c in sorted(os.listdir(PACKS)) if real.real_ok(c[:2])], [])

    def test_a_record_crosses_a_border_only_where_its_own_country_says_yes(self):
        rw, ke = self.place("RW"), self.place("KE")
        for a, acc in ((rw, "acc-1"), (ke, "acc-2")):
            self.h.link(acc, self.h.person_code(a, "rex", self.person(a)))
        with self.assertRaisesRegex(PermissionError, "Coming to your country soon."):
            self.h.share("acc-1", ke, T + 5 * DAY)
        self.h.share("acc-2", rw, T + 5 * DAY)
        self.h.share("acc-1", self.place("RW"), T + 5 * DAY)                # the same country

    def test_claims_and_orders_wait_for_the_country_and_a_recall_never_does(self):
        rw, ke = self.place("RW"), self.place("KE")
        for org, kind in (("ins", "insurer"), ("sup", "supplier")):
            self.h.org_asks(org, kind, "RW", T + 100 * DAY)
            self.h.org_yes(org, "ann"); self.h.org_yes(org, "ben")
        claim = {"id": "1", "member": "M-1", "code": "C1", "day": 20000, "cents": 5000}
        self.assertEqual(self.h.send(rw, "claim", "ins", claim)["state"], "sent")
        with self.assertRaisesRegex(PermissionError, "Coming to your country soon."):
            self.h.send(ke, "claim", "ins", claim)
        with self.assertRaisesRegex(PermissionError, "Coming to your country soon."):
            self.h.send(rw, "supply", "sup", {"id": "O1", "lines": [{"item": "para", "qty": 1}]})
        self.h.send("sup", "recall", ke, {"id": "B1", "batch": "B1", "item": "para", "why": "Damaged"})
        self.h.send(self.place("ML", practice=True), "claim", "ins", claim)  # practice has every part

    def test_a_guardian_holds_a_childs_record_until_the_child_decides_alone(self):
        a = self.place("RW")
        p = self.person(a, "2011-01-10")                                    # 16 on 10 January 2027, 16 days later
        self.h.link("acc-mum", self.h.person_code(a, "rex", p), guardian=True)
        code = p.split("-")[0]
        self.h.take(f"dev-{a}", [{"id": f"{code}:3", "at": T // 60, "by": "rex", "p": p, "kind": "field", "d": {"field": "blood_group", "value": "O+", "on": []}}])
        self.assertEqual(self.h.mine("acc-mum"), [], "a child's record is never mixed with the parent's own")
        child = self.h.holder("acc-mum", self.h.family("acc-mum")[0]["who"])
        card = self.h.emergency_code(child)
        self.assertEqual(len(self.h.mine(child)), 1)
        self.now = T + 17 * DAY
        self.assertEqual((self.h.mine(child), self.h.family("acc-mum")), ([], []))
        with self.assertRaisesRegex(PermissionError, "decides_alone"):
            self.h.link("acc-mum", self.h.person_code(a, "rex", p), guardian=True)
        self.h.link("acc-own", self.h.person_code(a, "rex", p))
        self.assertEqual(len(self.h.mine("acc-own")), 1)
        self.assertEqual(self.h.emergency(a, "ama", card, "Unconscious")["blood_group"], ["O+"], "the card still works when a life is at risk")

    def test_a_childs_record_outlives_the_adult_years(self):
        a = self.place("RW")
        p = self.person(a, "2019-03-01")
        self.h.add_staff(a, "cl", "clinical_lead", "own", now=0)
        for days in (11 * 366, 17 * 365):                                   # past the ten years; and 2043, still before 1 March 2044
            with self.assertRaisesRegex(PermissionError, "kept_by_law"):
                self.h.erase(a, p, "cl", "own", now=T + days * DAY)
        self.assertEqual(self.h.erase(a, p, "cl", "own", now=T + 18 * 366 * DAY), 1)

    def test_a_device_gets_its_countrys_answers_for_its_work_with_no_internet(self):
        a, b = self.place("RW"), self.place("ML", practice=True)
        self.assertEqual(self.h.rules_for(f"dev-{a}"), self.laws["RW"])
        self.assertIsNone(self.h.rules_for(f"dev-{b}"))


if __name__ == "__main__":
    unittest.main()
