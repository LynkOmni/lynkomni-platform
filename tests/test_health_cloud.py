"""LynkMedix in the cloud (services/health.py, core/health_cloud.py; MED, blueprint section 121). The day of
contract/vectors/health-cloud.v1.json was written by the real TypeScript engines on five devices (tools/health_day.mjs). Every expected
figure is worked by hand beside it (TST-001). Invented places and people only."""
import copy
import glob
import json
import os
import re
import unittest

from core import health_cloud as H
from services.health import DAY, HealthCloud
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "contract", "vectors", "health-cloud.v1.json"), encoding="utf-8") as f:
    DAYS = json.load(f)
T = DAYS["minutes"]["to"] * 60 + 3600           # an hour after the day's last entry
ALMA, JEAN = DAYS["people"]["alma"], DAYS["people"]["jean"]


class Case(unittest.TestCase):
    def setUp(self):
        self.p = Platform()
        self.h = self.p.health = HealthCloud(self.p, key=b"k" * 32, now=lambda: T)
        self.place = self.h.open_place("m-clinic", "RW")
        self.h.add_staff(self.place, "own", "owner", "own", now=0)
        for x in DAYS["team"]:
            self.h.add_staff(self.place, x["id"], x["role"], "own", now=0)
        for d in DAYS["devices"]:
            self.assertEqual(self.h.add_device(self.place, f"dev-{d['code']}", d["kind"], "own", now=0), d["code"])

    def day(self, order=(0, 1, 2, 3, 4)):
        return [self.h.take(f"dev-d{i + 1}", DAYS["devices"][i]["entries"]) for i in order]

    def all(self, device="dev-d1"):
        out, at = [], 0
        while True:
            g = self.h.give(device, at)
            out, at = out + g["entries"], g["at"]
            if not g["more"]:
                return out


class OneRecord(Case):
    def test_the_whole_day_is_taken_in_and_only_the_persons_own_step_is_refused(self):
        r = self.day()
        self.assertEqual([a for x in r for a in x["aside"]], [{"id": DAYS["devices"][0]["entries"][-1]["id"], "why": "not_the_person"}])
        want = {H.text(e) for d in DAYS["devices"] for e in d["entries"] if e["kind"] != "share"}
        self.assertEqual({H.text(e) for e in self.all()}, want)
        self.assertEqual(len(want), DAYS["agree"]["entries"])
        self.assertTrue(self.h.verify(self.place))

    def test_devices_that_arrive_in_any_order_and_twice_give_the_same_record(self):
        first = self.day((1, 2, 0, 4, 3))                       # the pharmacy and the ward come before anybody was registered
        self.assertIn("person_unknown", {a["why"] for a in first[0]["aside"]})
        again = self.day((1, 2, 0, 4, 3))
        self.assertEqual({a["why"] for x in again for a in x["aside"]}, {"not_the_person"})
        self.assertEqual(len(self.all()), DAYS["agree"]["entries"])
        self.assertEqual([x["why"] for x in self.h.set_aside(self.place, "cl")], ["not_the_person"])

    def test_a_long_log_comes_in_parts_and_nothing_is_missed(self):
        self.day()
        most, H.ENTRY["most_in_an_answer"] = H.ENTRY["most_in_an_answer"], 7
        try:
            self.assertEqual(len(self.all()), DAYS["agree"]["entries"])
        finally:
            H.ENTRY["most_in_an_answer"] = most

    def test_kiosks_get_nothing_and_a_lost_device_gets_nothing_more(self):
        self.day()
        self.assertEqual(self.h.give("dev-d5")["entries"], [])
        self.h.end_device(self.place, "dev-d3", "cl")
        for f in (self.h.give, lambda d: self.h.take(d, [])):
            with self.assertRaises(PermissionError):
                f("dev-d3")
        self.assertEqual(len(self.all()), DAYS["agree"]["entries"], "what it wrote before stays")

    def test_the_table_shows_nobody_and_a_change_is_found(self):
        self.day()
        raw = "".join(str(r) for t in ("hc_rows", "hc_aside", "hc_letters") for r in self.h.db.execute(f"select * from {t}"))
        for w in ("penicillin", "Cough", "vault-1", "para", "potassium"):
            self.assertNotIn(w, raw)
        self.h.db.execute("delete from hc_rows where n=5")
        self.assertFalse(self.h.verify(self.place))

    def test_no_event_says_who_or_what(self):
        self.day()
        said = json.dumps([e for e in self.p.c.store.since("m-clinic", 0)], default=str)
        self.assertIn("health.entries_taken", said)
        for w in ("penicillin", "Cough", "vault-", "para", ALMA, "pia"):
            self.assertNotIn(w, said)


class WhoWrites(Case):
    def one(self, **k):
        return dict({"id": "d1:900", "at": DAYS["minutes"]["to"], "by": "rex", "p": ALMA, "kind": "arrived", "d": {}}, **k)

    def why(self, op, device="dev-d1"):
        a = self.h.take(device, [op])["aside"]
        return a[0]["why"] if a else None

    def test_every_reason(self):
        self.day()
        self.assertIsNone(self.why(self.one()))
        self.assertEqual(self.why(self.one(by="nia")), "changed")                                       # the same number with another writer
        for w, k in {"role": {"by": "rex", "kind": "rx", "d": {"item": "para"}}, "device": {"id": "d77:1"}, "kind": {"kind": "diagnosed"}, "not_whole": {"d": {"x": 1.5}},
                     "shape": {"id": "d1"}, "person_unknown": {"p": "d1-P99"}, "too_big": {"d": {"x": "y" * 20_000}}, "not_the_person": {"kind": "share", "by": f"person:{ALMA}"}}.items():
            self.assertEqual(self.why(self.one(**dict({"id": "d1:901"}, **k))), w, k)
        self.assertEqual(self.why(self.one(id="d5:900", by="kio", kind="note", d={"text": "x"}), "dev-d5"), "role", "a kiosk never writes a note")
        self.assertEqual(self.why(self.one(id="d5:901", by="kio", kind="field", d={"field": "born", "value": "1", "on": []}), "dev-d5"), "role", "nor a fact about somebody it did not register")
        self.assertTrue(self.h.verify(self.place))

    def test_a_right_counts_on_the_day_it_was_used(self):
        self.day()
        self.h.end_staff(self.place, "ama", "own", now=T)
        late = self.one(id="d1:910", by="ama", kind="note", d={"text": "Written before, sent after", "topic": None, "fixes": None, "why": None})
        self.assertIsNone(self.why(late))
        self.assertEqual(self.why(dict(late, id="d1:911", at=T // 60 + 5)), "role")

    def test_the_owner_gives_roles_and_never_to_themself(self):
        for a in (("ama", "owner", "nia"), ("own", "doctor", "own")):
            with self.assertRaises(PermissionError):
                self.h.add_staff(self.place, *a)
        with self.assertRaises(PermissionError):
            self.h.end_staff(self.place, "own", "own")

    def test_what_was_set_aside_waits_for_a_named_clinical_lead(self):
        self.day()
        self.h.take("dev-d1", [self.one(by="rex", kind="note", d={"text": "x"})])
        x = [a for a in self.h.set_aside(self.place, "cl") if a["why"] == "role"][0]
        with self.assertRaises(PermissionError):
            self.h.settle_aside(self.place, "ama", x["ref"], True)
        self.h.settle_aside(self.place, "cl", x["ref"], True)
        self.assertEqual(len(self.all()), DAYS["agree"]["entries"] + 1)
        bad = [a for a in self.h.set_aside(self.place, "cl")][0]
        with self.assertRaises(ValueError):
            self.h.settle_aside(self.place, "cl", bad["ref"], True)                                     # what only the person may say

    def test_a_clock_far_ahead_is_said_and_the_entry_is_kept(self):
        self.day()
        r = self.h.take("dev-d1", [self.one(at=T // 60 + 60)])
        self.assertTrue(r["clock_ahead"])
        self.assertEqual(r["got"], ["d1:900"])

    def test_every_kind_the_devices_write_is_in_the_register(self):
        kinds = set()
        for f in glob.glob(os.path.join(ROOT, "ts", "src", "med*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "health-*", "app.ts")):
            with open(f, encoding="utf-8") as x:
                kinds |= set(re.findall(r"\bM\.put\([^,]+, [^,]+, \"([a-z_]+)\"", x.read()))
        with open(os.path.join(ROOT, "ts", "src", "medcare.ts"), encoding="utf-8") as x:
            kinds |= set(re.findall(r"this\.put\([^,]+(?:\([^)]*\))?, [^,]+, \"([a-z_]+)\"", x.read()))
        self.assertGreater(len(kinds), 60)
        self.assertEqual(kinds - set(H.KINDS), set())
        self.assertEqual(H.problems(), [])


class ThePerson(Case):
    def setUp(self):
        super().setUp()
        self.day()
        self.h.link("acc-alma", self.h.person_code(self.place, "rex", ALMA).lower())

    def test_a_code_works_once_and_not_for_long(self):
        c = self.h.person_code(self.place, "rex", JEAN)
        self.h.link("acc-jean", c)
        for bad, at in ((c, T), ("NOPE", T), (self.h.person_code(self.place, "rex", JEAN), T + 31 * 60)):
            with self.assertRaises(PermissionError):
                self.h.link("acc-x", bad, now=at)
        with self.assertRaises(PermissionError):
            self.h.person_code(self.place, "pia", ALMA)

    def test_a_dangerous_result_waits_for_a_person_and_then_shows(self):
        mine = self.h.mine("acc-alma")[0]["entries"]
        self.assertEqual([e["d"]["value"] for e in mine if e["kind"] == "result"], [65], "a doctor called and wrote what was done")
        self.assertFalse({"answered", "call", "look"} & {e["kind"] for e in mine})
        self.h.take("dev-d2", [{"id": "d2:950", "at": DAYS["minutes"]["to"], "by": "lab", "p": ALMA, "kind": "result", "d": {"order": DAYS["order"], "value": 70, "critical": True}}])
        shown = [e["d"] for e in self.h.mine("acc-alma")[0]["entries"] if e["kind"] == "result"]
        self.assertEqual(shown, [{"order": DAYS["order"], "a_person_will_call": True}] * 2)

    def test_another_place_reads_only_while_the_person_lets_it(self):
        h = self.h
        lake = h.open_place("m-lake", "RW")
        h.add_staff(lake, "lown", "owner", "lown", now=0)
        for who, role in (("eve", "doctor"), ("ron", "reception"), ("pip", "pharmacist")):
            h.add_staff(lake, who, role, "lown", now=0)
        code = h.add_device(lake, "dev-lake", "staff", "lown", now=0)
        q = f"{code}-P1"
        h.take("dev-lake", [{"id": f"{code}:1", "at": T // 60, "by": "ron", "p": q, "kind": "patient", "d": {"ref": "vault-9", "tag": None}}])
        h.link("acc-alma", h.person_code(lake, "ron", q))
        with self.assertRaises(PermissionError):
            h.from_elsewhere(lake, "eve", q)
        with self.assertRaises(ValueError):
            h.share("acc-alma", lake, T + 400 * DAY)
        h.share("acc-alma", lake, T + 10 * DAY)
        got = h.from_elsewhere(lake, "eve", q)[0]["entries"]
        self.assertEqual([e["d"]["text"] for e in got if e["kind"] == "note"], ["Cough for three days"])       # the extra-locked note stays
        self.assertFalse({"bill", "cash", "look"} & {e["kind"] for e in got})
        self.assertEqual({H.KINDS[e["kind"]]["part"] for e in h.from_elsewhere(lake, "pip", q)[0]["entries"]}, {"identity", "allergies", "medicines"})
        self.assertEqual(h.give("dev-lake")["entries"][-1]["kind"], "patient", "nothing of another place goes onto its devices")
        h.share("acc-alma", lake, T + 10 * DAY, topics=["hiv"])
        self.assertEqual(len([e for e in h.from_elsewhere(lake, "eve", q)[0]["entries"] if e["kind"] == "note"]), 2)
        self.assertEqual([x["by"] for x in h.looks("acc-alma")], ["eve", "pip", "eve"])
        self.assertIn("share", [e["kind"] for e in self.all()], "the clinic's own devices know that it is shared")
        h.stop("acc-alma", lake)
        for w in ("eve", "ron"):
            with self.assertRaises(PermissionError):
                h.from_elsewhere(lake, w, q)
        h.share("acc-alma", lake, T + DAY)
        with self.assertRaises(PermissionError):
            h.from_elsewhere(lake, "eve", q, now=T + 2 * DAY)

    def test_in_an_emergency_only_what_saves_a_life_with_a_reason_and_the_person_sees_it(self):
        code = self.h.emergency_code("acc-alma")
        for bad, e in ((("rex", code, "x"), PermissionError), (("nia", code, " "), ValueError), (("nia", "ZZZ", "x"), KeyError)):
            with self.assertRaises(e):
                self.h.emergency(self.place, *bad)
        self.assertEqual(self.h.emergency(self.place, "nia", code, "Unconscious after a fall"), {"allergies": ["penicillin"], "medicines": ["para"], "blood_group": ["O+"]})
        x = self.h.looks("acc-alma")[0]
        self.assertEqual((x["by"], x["what"], x["why"]), ("nia", "emergency", "Unconscious after a fall"))
        self.h.emergency_code("acc-alma")
        with self.assertRaises(KeyError):
            self.h.emergency(self.place, "nia", code, "the old card")

    def test_the_person_hears_at_once_that_the_card_was_opened_and_nothing_more(self):
        """One message for each time, on free ways only, without who, where or why. A message that fails never stops the help."""
        code = self.h.emergency_code("acc-alma")
        self.h.emergency(self.place, "nia", code, "Unconscious after a fall")
        mine = [x for x in self.p.notifier.lines.values() if x["kind"] == "health_card_opened"]
        self.assertEqual([x["person"] for x in mine], ["acc-alma"])
        said = json.dumps(mine, default=str)
        for secret in ("nia", "Unconscious", self.place, "penicillin"):
            self.assertNotIn(secret, said)
        def broken(*_a, **_k):
            raise RuntimeError("down")
        self.p.notifier.notify = broken
        self.assertEqual(self.h.emergency(self.place, "nia", code, "Again")["blood_group"], ["O+"])

    def test_a_name_at_the_check_in_screen_is_matched_for_the_desk_only(self):
        """Alma has a record. The kiosk hears the same for her, for a stranger and for a second try, and nothing is joined by itself."""
        h, n = self.h, len(self.all())
        born = "1996-03-14"
        self.assertEqual(h.take("dev-d1", [{"id": "d1:969", "at": T // 60, "by": "rex", "p": ALMA, "kind": "field", "d": {"field": "born", "value": born, "on": []}}])["aside"], [])
        self.assertEqual(h.hand_name("dev-d1", ALMA, "Alma Uwase"), {"ok": True})
        def arrive(i, name, year):
            p = f"d5-P{i}"
            for k, (kind, d) in enumerate((("patient", {"ref": f"v{i}", "tag": None}), ("field", {"field": "born", "value": year, "on": []}))):
                self.assertEqual(h.take("dev-d5", [{"id": f"d5:{i}{k}", "at": T // 60, "by": "kio", "p": p, "kind": kind, "d": d}])["aside"], [])
            return p, h.hand_name("dev-d5", p, name)
        twin, a = arrive(970, "  UWASE álma ", born[:4])                     # the parts turned round, a mark, only the year
        other, b = arrive(971, "Alma Uwase", "1950")
        self.assertEqual((a, b, h.hand_name("dev-d5", twin, "Somebody Else")), ({"ok": True},) * 3)
        maybe = [e for e in self.all() if e["kind"] == "maybe_same"]
        self.assertEqual([(e["p"], e["d"]) for e in maybe], [(twin, {"with": [ALMA]})])
        self.assertEqual(h.names("dev-d1"), {ALMA: "Alma Uwase", twin: "UWASE álma", other: "Alma Uwase"}, "a kiosk never changes a name it wrote")
        with self.assertRaises(PermissionError):
            h.names("dev-d5")
        with self.assertRaises(PermissionError):
            h.hand_name("dev-d5", ALMA, "Alma Uwase")
        with self.assertRaises(KeyError):
            h.hand_name("dev-d5", "d5-P999", "Nobody")
        self.assertNotIn("Uwase", json.dumps(self.all()) + json.dumps(self.p.c.store.since("m-clinic", 0), default=str), "a name is in no entry and no event")
        self.assertNotIn(b"Uwase", b"".join(r[0] for r in h.db.execute("select box from hc_names")))
        h.take("dev-d1", [{"id": "d1:972", "at": T // 60, "by": "rex", "p": ALMA, "kind": "joined", "d": {"gone": twin, "why": "check_in"}}])
        self.assertEqual(h.names("dev-d1"), {ALMA: "Alma Uwase", other: "Alma Uwase"})
        self.assertFalse({"maybe_same", "not_same"} & {e["kind"] for m in h.mine("acc-alma") for e in m["entries"]}, "whom they were compared with is never shown to anybody")
        self.assertGreater(len(self.all()), n)
        self.assertEqual(h.erase(self.place, ALMA, "cl", "own"), 2)
        self.assertEqual(h.names("dev-d1"), {other: "Alma Uwase"})

    def test_two_people_joined_by_mistake_become_two_again(self):
        """The devices and the cloud agree on whose every entry is, in whatever order they arrive; erasing one leaves the other whole."""
        A = DAYS["apart"]
        for order in ((0, 1), (1, 0)):
            p = Platform()
            h = p.health = HealthCloud(p, key=b"k" * 32, now=lambda: T)
            place = h.open_place("m-clinic", "RW")
            h.add_staff(place, "own", "owner", "own", now=0)
            for x in DAYS["team"]:
                h.add_staff(place, x["id"], x["role"], "own", now=0)
            for n in range(1, 8):
                self.assertEqual(h.add_device(place, f"dev-d{n}", "staff", "own", now=0), f"d{n}")
            for i in order:
                h.take(f"dev-{A['devices'][i]['code']}", A["devices"][i]["entries"])
            self.assertEqual(h.set_aside(place, "cl"), [], "what came before its person was taken in by itself")
            for who in ("one", "two"):
                self.assertEqual(sorted(e["id"] for e in h._record(place, A[who])), sorted(A["of"][who]), (order, who))
            two = h._record(place, A["two"])
            self.assertEqual({e["d"]["to"] for e in two if e["kind"] == "allergy"}, {"latex"})
            self.assertEqual(sorted(e["d"]["value"] for e in two if e["kind"] == "result"), [41, 42], "a result goes with its test, also from a tablet that knew nothing")
            self.assertTrue(h.verify(place))
            given = h.give("dev-d1")["entries"]
            self.assertEqual(sorted(map(H.text, given)), sorted(H.text(e) for d in A["devices"] for e in d["entries"]), "the devices get every entry exactly as it was written")
            self.assertEqual(h.take("dev-d6", A["devices"][0]["entries"])["aside"], [], "brought twice")
            h.link("acc-one", h.person_code(place, "rex", A["one"]))
            seen = json.dumps(h.mine("acc-one"))
            for secret in ("latex", "Of the second", A["two"], "Another birth day"):
                self.assertNotIn(secret, seen)
            self.assertIn("Of the first", seen)
            moved = h.db.execute("select * from hc_moved where place=? limit 1", (place,)).fetchone()
            h.db.execute("delete from hc_moved where place=? and oid=?", (place, moved[1]))
            self.assertFalse(h.verify(place), "a moved entry that disappears is found")
            h.db.execute("insert into hc_moved values(?,?,?,?)", moved)
            h.erase(place, A["one"], "cl", "own")
            self.assertEqual(sorted(e["id"] for e in h._record(place, A["two"])), sorted(A["of"]["two"]), "erasing one person never touches the other")
            self.assertEqual(h._record(place, A["one"]), [])
            self.assertTrue(h.verify(place))

    def test_details_stand_beside_the_record_under_the_persons_own_key(self):
        x = {"phone": {"v": "+250 720 123 456", "at": 5}, "call_name": {"v": "Bea  Uwase", "at": 5}, "call_phone": {"v": "+250 720 000 111", "at": 5}}
        for who, d, e in (("pia", x, PermissionError), ("rex", {"diagnosis": {"v": "x", "at": 1}}, ValueError), ("rex", {"phone": "x"}, ValueError), ("rex", {"phone": {"v": "x" * 201, "at": 1}}, ValueError)):
            with self.assertRaises(e):
                self.h.hand_details("dev-d1", who, ALMA, d, now=T)
        with self.assertRaises(KeyError):
            self.h.hand_details("dev-d1", "rex", "nobody", x, now=T)
        self.h.hand_details("dev-d1", "rex", ALMA, x, now=T)
        self.h.hand_details("dev-d1", "nia", ALMA, {"phone": {"v": "+250 720 999 999", "at": 4}, "address": {"v": "12 Market Street", "at": 9}}, now=T)
        d = self.h.details("dev-d1", "rex", now=T)[ALMA]
        self.assertEqual({k: v["v"] for k, v in d.items()}, {"phone": "+250 720 123 456", "call_name": "Bea Uwase", "call_phone": "+250 720 000 111", "address": "12 Market Street"})
        with self.assertRaises(PermissionError):
            self.h.details("dev-d1", "pia", now=T)             # the pharmacy never gets them
        raw = b"".join(bytes(r[0]) for r in self.h.db.execute("select box from hc_details").fetchall())
        self.assertNotIn(b"Market", raw)
        self.assertNotIn("Market", json.dumps([o["d"] for o in self.h._record(self.place, ALMA)]))
        self.h.hand_details("dev-d1", "rex", ALMA, {"phone": {"v": "", "at": 10 ** 15}}, now=T)       # a clock years ahead
        self.h.hand_details("dev-d1", "rex", ALMA, {"phone": {"v": "+1", "at": (T + 700) * 1000}}, now=T + 700)
        self.assertEqual(self.h.details("dev-d1", "rex", now=T)[ALMA]["phone"]["v"], "+1")
        self.assertEqual(self.h.emergency(self.place, "nia", self.h.emergency_code("acc-alma"), "Unconscious")["contact"], ["Bea Uwase · +250 720 000 111"])
        self.h.erase(self.place, ALMA, "own", "cl")
        self.assertEqual(self.h.db.execute("select count(*) from hc_details").fetchone()[0], 0)

    def test_the_same_name_is_only_ever_a_question(self):
        for a, b, same in ((("Jean Paul", "1961-02-03"), ("PAUL, Jéan", "1961-02-03"), True), (("Ama", "1961"), ("Ama", "1961-05-05"), True), (("Ama", "1961-05-06"), ("Ama", "1961-05-05"), False),
                           (("Ama", ""), ("Ama", "1961"), False), (("Ama", "1961"), ("Amy", "1961"), False), (("...", "1961"), ("!", "1961"), False)):
            self.assertEqual(H.may_be_same(a, b), same, (a, b))

    def test_two_records_of_one_person_become_one_only_by_a_named_person(self):
        self.h.take("dev-d1", [{"id": "d1:960", "at": T // 60, "by": "cl", "p": ALMA, "kind": "joined", "d": {"gone": JEAN, "why": "One person"}}])
        self.assertIn("ward_flag", {e["kind"] for e in self.h.mine("acc-alma")[0]["entries"]})

    def test_erasing_needs_two_and_a_real_record_is_kept_by_law(self):
        with self.assertRaises(PermissionError):
            self.h.erase(self.place, ALMA, "cl", "cl")
        self.assertEqual(self.h.erase(self.place, ALMA, "cl", "own"), 1)
        self.assertNotIn(ALMA, {e["p"] for e in self.all()})
        self.assertEqual(self.h.mine("acc-alma"), [])
        self.assertTrue(self.h.verify(self.place))
        self.assertEqual(self.h.take("dev-d1", DAYS["devices"][0]["entries"][:1])["aside"], [], "an old device does not bring it back")
        with self.assertRaisesRegex(PermissionError, "Coming to your country soon."):
            self.h.open_place("m", "RW", practice=False)
        h = HealthCloud(self.p, key=b"k" * 32, now=lambda: T, countries={"RW": {"record_keep_years": 10, "child_keep_age": 21}}, first_patient=True)
        h.db.execute("update hc_places set practice=0")                                                   # no birth day: kept as for a child born on the last day
        with self.assertRaisesRegex(PermissionError, "kept_by_law"):
            h.erase(self.place, JEAN, "cl", "own")
        self.assertEqual(h.erase(self.place, JEAN, "cl", "own", now=T + 22 * 366 * DAY), 1)


class Letters(Case):
    def setUp(self):
        super().setUp()
        for org, kind in (("ins", "insurer"), ("sup", "supplier")):
            self.h.org_asks(org, kind, "RW", T + 100 * DAY)
            self.assertFalse(self.h.org_yes(org, "ann"))
            self.assertFalse(self.h.org_yes(org, "ann"))                                                # one person twice is one
            self.assertTrue(self.h.org_yes(org, "ben"))

    def claim(self, i, cents=5000, **k):
        return self.h.send(self.place, "claim", "ins", dict({"id": i, "member": "M-1", "code": "C1", "day": 20000, "cents": cents}, **k))

    def test_a_bill_is_paid_by_cash_the_insurer_and_the_payment_partner_and_never_twice(self):
        """300 + 2 x 1 500 = 3 300 is billed; the insurer pays 240 of the first line; 1 000 is paid in cash: 2 060 is left for the card."""
        os.environ["LYNK_MODE"] = "sandbox"
        self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        h, co, tab = self.h, self.p.checkout, "dev-d1"
        shop = "7d1f3f4e-0c55-4a3e-9a55-0d6a2b3c4d5e"
        self.h.db.execute("update hc_places set merchant=?", (shop,))
        self.p.business.create(shop, "North", "no_till", "XX", "USD", now=T)
        self.day()
        op = lambda n, kind, d, by="rex": {"id": f"d1:{900 + n}", "at": T // 60, "by": by, "p": ALMA, "kind": kind, "d": d}
        take = lambda *l: h.take(tab, list(l), now=T)
        self.assertEqual(take(op(1, "bill", {"cents": 3300, "lines": [{"code": "C1", "what": "Visit", "n": 1, "cents": 300}, {"code": "T1", "what": "Test", "n": 2, "cents": 3000}]}))["aside"], [])
        self.assertEqual(take(op(2, "paid", {"bill": "d1:901", "cents": 3300}))["aside"][0]["why"], "role", "a tablet never says that the partner was paid")
        self.assertEqual((H.claim_of("d1:901"), H.claim_of("d1:901", 1)), ("K-D1-901", "K-D1-901-2"))
        self.claim("K-D1-901", 300)
        h.answer("ins", "claim", "K-D1-901", self.place, "part_approved", {"pays": 240, "by": "ines", "why": "Above the plan"})
        with self.assertRaises(PermissionError):
            h.desk_pay(tab, "ama", ALMA, "d1:901", now=T)      # a doctor writes no bills
        first = h.desk_pay(tab, "rex", ALMA, "d1:901", now=T)
        self.assertEqual((first["cents"], first["ready"]), (3060, True))
        take(op(3, "cash", {"bill": "d1:901", "cents": 1000}))
        self.assertEqual(co.open(first["url"].split("#")[1], T)["state"], "stopped", "the old amount is never asked for again")
        h.link("acc-alma", h.person_code(self.place, "rex", ALMA, now=T), now=T)
        with self.assertRaises(KeyError):
            h.my_pay("acc-jean", self.place, "d1:901", now=T)
        mine = h.my_pay("acc-alma", self.place, "d1:901", now=T)
        self.assertEqual(mine["cents"], 2060)
        said = json.dumps(co.links, default=str)
        for word in ("Visit", "Test", "Alma", ALMA, "901"):
            self.assertNotIn(word, said)
        pid = co.ask(mine["url"].split("#")[1], now=T)
        with self.assertRaisesRegex(ValueError, "wait"):
            h.desk_pay(tab, "rex", ALMA, "d1:901", now=T)
        co.provider_answer(pid, True, now=T)
        co.provider_answer(pid, True, now=T)
        paid = [o for o in self.all(tab) if o["kind"] == "paid"]
        self.assertEqual([(o["by"], o["p"], o["d"]["cents"]) for o in paid], [("cloud", ALMA, 2060)])
        self.assertEqual(H.bill_left(h._record(self.place, ALMA), "d1:901"), 0)
        with self.assertRaisesRegex(ValueError, "nothing"):
            h.desk_pay(tab, "rex", ALMA, "d1:901", now=T)

    def test_nothing_goes_to_an_organisation_nobody_checked_or_whose_licence_ended(self):
        with self.assertRaises(PermissionError):
            self.h.send(self.place, "claim", "someone", {"id": "1", "member": "M", "code": "C", "day": 1, "cents": 1})
        with self.assertRaisesRegex(PermissionError, "licence"):
            self.h.send(self.place, "supply", "sup", {"id": "O1", "lines": [{"item": "para", "qty": 1}]}, now=T + 101 * DAY)
        for bad in ({"name": "x"}, {"lines": [{"item": "a", "qty": 1, "patient": "x"}]}):
            with self.assertRaisesRegex(ValueError, "private"):
                self.h.send(self.place, "supply", "sup", dict({"id": "O1", "lines": [{"item": "a", "qty": 1}]}, **bad))

    def test_a_claim_is_decided_by_the_insurer_appealed_to_another_and_paid_only_by_the_partner(self):
        h = self.h
        self.assertFalse(self.claim("K1")["again"])
        self.assertTrue(self.claim("K1")["again"])
        with self.assertRaisesRegex(ValueError, "changed"):
            self.claim("K1", 9000)
        self.claim("K2", 8000)
        for args, w in ((("sup", "refused", {"why": "x", "by": "a"}), None), (("ins", "refused", {"by": "ines"}), "reason"), (("ins", "refused", {"why": "No"}), "person"), (("ins", "approved", {"pays": 5001}), "amount"),
                        (("ins", "paid", {}), "state"), ((self.place, "approved", {"pays": 1}), "not_theirs")):
            org, to, d = args
            other = self.place if org != self.place else "ins"
            with self.assertRaises(KeyError if w is None else ValueError, msg=str(args)) as e:
                h.answer(org, "claim", "K1", other, to, d)
            if w:
                self.assertEqual(str(e.exception), w)
        h.answer("ins", "claim", "K1", self.place, "refused", {"why": "Not in this plan", "by": "ines"})
        h.answer(self.place, "claim", "K1", "ins", "appealed", {"why": "It is in the plan"})
        with self.assertRaisesRegex(ValueError, "another_person"):
            h.answer("ins", "claim", "K1", self.place, "approved", {"pays": 4000, "by": "ines"})
        h.answer("ins", "claim", "K1", self.place, "approved", {"pays": 4000, "by": "kofi"})
        self.assertTrue(h.answer("ins", "claim", "K1", self.place, "approved", {"pays": 4000, "by": "kofi"})["again"])
        h.answer("ins", "claim", "K2", self.place, "part_approved", {"pays": 6000, "by": "ines", "why": "Above the plan"})
        run = h.prepare_pay("ins", self.place, "paul")
        self.assertEqual((run["claims"], run["cents"]), (["K1", "K2"], 10_000))                           # 4 000 + 6 000
        with self.assertRaisesRegex(ValueError, "nothing"):
            h.prepare_pay("ins", self.place, "paul")                                                     # never in two payments
        with self.assertRaises(PermissionError):
            h.release_pay("ins", run["ref"], "paul")
        with self.assertRaises(KeyError):
            h.partner_paid(run["ref"], True)                                                              # not released yet
        h.release_pay("ins", run["ref"], "kofi")
        self.assertEqual({x["state"] for x in h.inbox(self.place)["letters"]}, {"approved", "part_approved"})
        self.assertEqual(h.partner_paid(run["ref"], False), "failed")
        run = h.prepare_pay("ins", self.place, "paul")
        h.release_pay("ins", run["ref"], "kofi")
        self.assertEqual(h.partner_paid(run["ref"], True), "paid")
        self.assertEqual(h.partner_paid(run["ref"], False), "paid", "the first answer stays")
        self.assertEqual({x["state"] for x in h.inbox(self.place)["letters"]}, {"paid"})

    def test_an_order_moves_step_by_step_and_a_recall_finds_every_place(self):
        h, order = self.h, {"id": "O1", "lines": [{"item": "para", "qty": 100}]}
        h.send(self.place, "supply", "sup", order)
        for to, d, w in (("accepted", {"lines": [{"item": "para", "qty": 60}], "promised": 20001, "by": "tom"}, "reason"), ("accepted", {"lines": [{"item": "para", "qty": 101}], "by": "tom"}, "lines"), ("sent", {}, "state")):
            with self.assertRaisesRegex(ValueError, w):
                h.answer("sup", "supply", "O1", self.place, to, d)
        h.answer("sup", "supply", "O1", self.place, "accepted", {"lines": [{"item": "para", "qty": 60}], "promised": 20001, "by": "tom", "why": "The rest in June"})
        self.assertEqual(h.recall("sup", "B7", "para", "Wrong label"), [], "nothing was sent yet")
        h.answer("sup", "supply", "O1", self.place, "sent", {"parcel": "P-O1", "batches": [{"batch": "B7", "item": "para", "qty": 60, "expiry": 20500}]})
        self.assertEqual(h.recall("sup", "B7", "para", "Wrong label"), [self.place])
        self.assertEqual(h.recall("sup", "B7", "para", "Wrong label"), [self.place])
        self.assertEqual(h.recall_open("sup", "B7"), [self.place])
        h.answer(self.place, "recall", "B7", "sup", "kept", {"qty": 55, "by": "pia"})
        self.assertEqual(h.recall_open("sup", "B7"), [])
        h.answer(self.place, "supply", "O1", "sup", "short", {"counts": {"B7": 58}})
        x = h.inbox("sup")
        self.assertEqual(sorted((y["kind"], y["state"]) for y in x["letters"]), [("recall", "kept"), ("supply", "short")])
        self.assertEqual(h.inbox("sup", x["at"])["letters"], [])
        self.assertNotIn("penicillin", json.dumps(copy.deepcopy(x)))


if __name__ == "__main__":
    unittest.main()
