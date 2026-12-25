"""A business's own help desk in the cloud (SUPPORT): services/own_help.py on core/own_help.py, the same engine as the app's
(contract/vectors/own-help.v1.json, replayed by ts/test/ownhelp_vectors.test.ts). Used alone: no other LynkOmni service is needed."""
import json, unittest
from core.own_help import OwnHelp
from services.platform import Platform
from tools import own_help_vectors as V

MON = V.MON * 60                                        # Monday 4 January 2027, 09:00 UTC, in seconds


class OwnHelpTest(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.k = self.p.own_help; self.p.shared.set_role("kivu", "ama", "owner", "platform")
        self.k.start("kivu", "ama", "Ama", ["en"], "Help", "Shop", 0, MON)
    def do(self, by, step, *a, at=MON, ok=True):
        r = self.k.do("kivu", by, step, *a, now=at); self.assertEqual(r["ok"], ok, (step, r)); return r
    def ask(self, who="jean", text="My delivery is late", at=MON, **x): return self.k.ask("kivu", who, who.title(), text, "en", now=at, **x)
    def log(self): return json.dumps([e["payload"] for e in self.p.c.store.of("_own_help", "own_help.step")])

    def test_the_shared_examples_are_fresh_and_a_desk_kept_and_opened_again_goes_on_the_same(self):
        with open(V.OUT, encoding="utf-8") as f: self.assertEqual(f.read(), V.text(), "run python3 tools/own_help_vectors.py")
        v = json.loads(V.text())["desks"][7]; d = OwnHelp(v["tier"], {"id": "ama", "name": "Ama", "langs": ["en"]}, {"team": "Help", "hours": "Shop", "offset": v["offset"]}, new_ref=lambda: "REF")
        for op, args, want in v["steps"]: d = OwnHelp.opened(json.loads(json.dumps(d.state())), new_ref=lambda: "REF"); self.assertEqual(json.loads(json.dumps(V.run(d, op, args))), want)
        self.assertEqual(V.print_of(d.state()), v["end"])

    def test_from_the_question_to_the_rating_and_a_new_start_of_the_cloud_loses_nothing(self):
        r = self.ask(origin="phone-1"); self.assertEqual(r["promise"], MON + 4 * 3600)                       # four open hours after 09:00 is 13:00
        self.assertEqual(self.ask(origin="phone-1", at=MON + 600)["id"], r["id"]); t = r["id"]; self.k.desks.clear()
        self.assertEqual(self.k.mine("kivu", "ama", MON)["yours"], [t]); self.assertRegex(self.k.of("kivu").find(t)["ref"], r"^LOCASE-\d{4}-\d{4}-\d{4}$")
        self.assertTrue(self.k.say("kivu", "ama", t, "It leaves at five, card 4111 1111 1111 1111", 1, "p-1", MON + 60)["ok"]); self.assertTrue(self.k.say("kivu", "ama", t, "again", 1, "p-1", MON + 90)["ok"])
        self.do("ama", "note", t, "Driver was ill"); seen = self.k.seen_by_customer("kivu", "jean")[0]; self.assertEqual([m["from"] for m in seen["messages"]], ["customer", "helper"]); self.assertNotIn("4111 1111", seen["messages"][1]["text"])
        self.do("ama", "solve", t, at=MON + 120); self.assertTrue(self.k.rate("kivu", "jean", t, 5, "Fast", MON + 180)["ok"]); self.assertEqual(self.k.rate("kivu", "jean", t, 1)["why"], "step"); self.k.desks.clear()
        rep = self.k.report("kivu", "ama", MON - 86400, MON + 86400); self.assertEqual((rep["tickets"], rep["solved"], rep["inTime"], rep["stars"]), (1, 1, 1, {"count": 1, "sum": 5}))
        for w in ("jean", "Jean", "delivery", "five", "Fast", "ill"): self.assertNotIn(w, self.log())

    def test_nobody_else_opens_reads_or_writes(self):
        t = self.ask()["id"]
        with self.assertRaises(PermissionError): self.k.start("other", "kofi", "Kofi", ["en"], "Help", "Shop", 0, MON)
        with self.assertRaises(PermissionError): self.k.mine("kivu", "kofi", MON)
        with self.assertRaises(PermissionError): self.k.take_data("kivu", "kofi", MON)
        with self.assertRaises(ValueError): self.k.do("kivu", "ama", "take_data")
        with self.assertRaises(KeyError): self.k.ask("nowhere", "jean", "Jean", "Hello", "en")
        for r in (self.k.do("kivu", "kofi", "solve", t), self.k.say("kivu", "kofi", t, "x", 9), self.k.write("kivu", "kofi", t, "x"), self.k.rate("kivu", "kofi", t, 5)): self.assertEqual(r["why"], "not_found")
        self.assertEqual(self.k.do("kivu", "kofi", "add_team", {"name": "Mine"})["why"], "rights"); self.assertEqual(self.k.seen_by_customer("kivu", "kofi"), [])

    def test_a_plan_stops_what_the_business_adds_and_never_a_customer(self):
        self.do("ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}); self.do("ama", "add_person", {"id": "eve", "name": "Eve", "role": "helper", "teams": ["t1"], "langs": ["en"]}, ok=False); self.assertEqual(self.k.tier("kivu"), "free")
        for i in range(120): self.assertTrue(self.ask(f"c{i}", at=MON + i)["ok"])                             # Free holds 100 a month: all 120 are taken
        self.assertEqual(self.ask(how="kiosk")["why"], "plan"); self.k.tier = lambda b: "pro"; self.assertEqual(self.ask(how="text")["why"], "partner"); self.k.signed = ("text",); self.assertTrue(self.ask(how="text")["ok"])

    def test_the_minute_gives_waiting_tickets_and_tells_once_when_one_is_nearly_late(self):
        self.k.tier = lambda b: "plus"; self.do("ama", "add_person", {"id": "lea", "name": "Lea", "role": "lead", "teams": ["t1"], "langs": ["en"]}); self.k.on_shift("kivu", "ama", False, MON); t = self.ask()["id"]; self.assertEqual(self.k.mine("kivu", "ama", MON)["waiting"], [t])
        self.assertEqual(self.k.tick("kivu", MON + 60), []); ref = self.k.of("kivu").find(t)["ref"]
        self.assertEqual(self.k.tick("kivu", MON + 180 * 60), [ref]); self.assertEqual(self.k.tick("kivu", MON + 181 * 60), [])        # 180 of 240 open minutes is three quarters
        a = [e["payload"] for e in self.p.c.store.of("kivu", "AlertSent")]; self.assertEqual(len(a), 1); self.assertEqual((a[0]["ref"], a[0]["detail"]["to"]), (ref, ["ama", "lea"]))
        self.k.on_shift("kivu", "lea", True, MON + 182 * 60); self.assertEqual(self.k.mine("kivu", "lea", MON)["yours"], [t])

    def test_someone_leaves_the_desk_and_someone_asks_to_be_forgotten(self):
        self.k.tier = lambda b: "plus"; self.do("ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}); self.k.on_shift("kivu", "ama", False, MON); self.k.on_shift("kivu", "ben", True, MON); t = self.ask()["id"]; self.k.say("kivu", "ben", t, "Hello Jean", 1, now=MON)
        self.k.on_shift("kivu", "ama", True, MON); self.do("ama", "remove_person", "ben"); self.assertEqual(self.k.of("kivu").find(t)["helper"], "ama")
        self.assertEqual(self.k.forget("jean", MON), 1); self.assertEqual(self.k.forget("jean", MON), 0); self.k.desks.clear(); kept = json.dumps(self.k.of("kivu").state())
        for w in ("jean", "Jean", "delivery", "Hello"): self.assertNotIn(w, kept)
        self.assertEqual(self.k.report("kivu", "ama", MON - 60, MON + 86400)["tickets"], 1)

    def test_what_is_kept_is_always_the_whole_desk(self):
        """Two hundred mixed steps, and after each the desk opened from what was kept is the desk itself."""
        import random
        rnd = random.Random(4); self.k.tier = lambda b: "max"; d = self.k.of("kivu"); at = MON
        kind = self.do("ama", "add_kind", {"name": "Refund", "team": "t1", "words": ["refund"]})["id"]
        for i in range(200):
            at += 600; t = rnd.choice([x["id"] for x in d.tickets] or ["none"]); x = d.find(t) or {}
            rnd.choice([lambda: self.ask(f"c{i}", rnd.choice(["refund", "late"]), at), lambda: self.k.say("kivu", x.get("helper") or "ama", t, "Hello", 99, now=at), lambda: self.k.do("kivu", x.get("helper") or "ama", "solve", t, now=at), lambda: self.k.write("kivu", x.get("customer", ""), t, "still", now=at),
                        lambda: self.k.rate("kivu", x.get("customer", ""), t, 1, now=at), lambda: self.k.review("kivu", "ama", t, True, now=at), lambda: self.k.tick("kivu", at + 15 * 86400) if i == 150 else None, lambda: self.k.do("kivu", "ama", "remove_kind", kind, now=at) if i > 120 else None])()
            want = V.print_of({**d.state(), "seen": []}); self.k.desks.pop("kivu"); got = V.print_of({**self.k.of("kivu").state(), "seen": []}); self.assertEqual(got, want, i); self.k.desks["kivu"] = d
    def test_all_the_business_s_data_in_one_file(self):
        self.ask(); x = self.k.take_data("kivu", "ama", MON); self.assertEqual(len(x["tickets"]), 1); self.assertEqual(sorted(x), sorted(["made", "hours", "teams", "people", "kinds", "ready", "articles", "rules", "tickets"])); json.dumps(x)


if __name__ == "__main__":
    unittest.main()
