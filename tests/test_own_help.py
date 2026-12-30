"""A business's own help desk in the cloud (SUPPORT): services/own_help.py on core/own_help.py, the same engine as the app's
(contract/vectors/own-help.v1.json, replayed by ts/test/ownhelp_vectors.test.ts). Used alone: no other LynkOmni service is needed."""
import json, os, unittest
from core.own_help import OwnHelp
from services.platform import Platform
from tools import own_help_vectors as V, own_move_vectors as MV

MON = V.MON * 60                                        # Tuesday 5 January 2027, 09:00 UTC, in seconds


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
        self.do("ama", "solve", t, at=MON + 120); self.assertTrue(self.k.rate("kivu", "jean", t, 5, "Fast", MON + 180)["ok"]); self.assertEqual(self.k.rate("kivu", "jean", t, 9)["why"], "stars"); self.k.desks.clear()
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
    def test_a_file_is_seen_only_after_its_check_and_only_by_the_people_of_the_ticket(self):
        import hashlib
        A = self.p.attachments; pdf, exe = b"%PDF-1.7 a bill", b"MZ\x90\x00 a program"; sha = lambda b: hashlib.sha256(b).hexdigest(); self.k.tier = lambda b: "plus"; self.do("ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]})
        t = self.ask()["id"]; ref = self.k.of("kivu").find(t)["ref"]; F = lambda i: next(m["file"] for m in self.k.of("kivu").find(t)["messages"] if m.get("file", {}).get("id") == i)
        r = self.k.send_file("kivu", "ama", t, "f1", "bill.pdf", len(pdf), sha(pdf), MON + 60); self.assertEqual((r["ok"], r["state"], F("f1")["state"]), (True, "uploading", "checking")); self.assertEqual(len(self.k.seen_by_customer("kivu", "jean")[0]["messages"]), 1); self.assertIsNone(self.k.of("kivu").find(t)["answered"])
        A.piece("f1", {"id": "ama"}, 0, pdf); self.assertEqual(F("f1")["state"], "safe"); self.assertEqual(self.k.seen_by_customer("kivu", "jean")[0]["messages"][1]["file"]["name"], "bill.pdf"); self.assertIsNotNone(self.k.of("kivu").find(t)["answered"])
        self.assertEqual(A.open("f1", {"id": "jean", "side": "person"})["data"], pdf); self.assertEqual(A.open("f1", {"id": "ben", "side": "staff"})["data"], pdf)
        for who in ({"id": "kofi", "side": "person"}, {"id": "stranger", "side": "staff", "role": "owner", "business": "kivu"}):
            with self.assertRaises(PermissionError): A.open("f1", who)
        # a program that calls itself a picture is refused by its bytes; a file whose bytes say another kind is held, and only a lead who did not send it decides
        self.k.send_file("kivu", "jean", t, "f2", "photo.jpg", len(exe), sha(exe), MON + 120); A.piece("f2", {"id": "jean"}, 0, exe); self.assertEqual(F("f2")["state"], "refused")
        self.k.send_file("kivu", "jean", t, "f3", "photo.jpg", len(pdf), sha(pdf), MON + 180); A.piece("f3", {"id": "jean"}, 0, pdf); self.assertEqual(F("f3")["state"], "held")
        for who in ("ben", "jean"):
            with self.assertRaises(PermissionError): A.decide("f3", {"id": who, "side": "staff"}, True)
        A.decide("f3", {"id": "ama", "side": "staff"}, True); self.assertEqual(F("f3")["state"], "warned"); self.k.desks.clear(); self.assertEqual(F("f3")["state"], "warned")
        for w in ("bill", "photo", "jean"): self.assertNotIn(w, self.log())
        self.k.forget("jean"); self.assertNotIn("photo", json.dumps(self.k.of("kivu").state()))
        with self.assertRaises(PermissionError): A.open("f3", {"id": "ama", "side": "staff"})
    def test_a_planned_report_goes_once_a_week_to_people_who_may_read_it_and_never_says_what_is_in_it(self):
        own = {"name": "By team", "split": "team", "figures": ["tickets"], "every": "week", "to": ["ama"]}; self.assertEqual(self.do("ama", "set_report", "", own, ok=False)["why"], "plan")
        self.k.tier = lambda business: "max"; self.do("ama", "set_report", "", own); told = []; self.p.notifier.notify = lambda kid, person, event, now, **x: kid == "own_help_given" or told.append((kid, person, event, x)); self.ask(text="Secret words")
        mon = MON + 6 * 86400; self.assertEqual(self.k.send_reports("kivu", mon - 60), []); self.k.desks.clear(); self.assertEqual(len(self.k.send_reports("kivu", mon)), 1); self.k.desks.clear(); self.assertEqual(self.k.send_reports("kivu", mon + 60), [])
        self.assertEqual([x[:2] for x in told], [("own_help_received", "jean"), ("own_help_report", "ama")]); self.assertNotIn("Secret", json.dumps(told)); self.assertNotIn("By team", self.log()); self.assertEqual(self.k.send_reports("kivu", mon + 7 * 86400), [])        # nobody asked anything the week after
        self.assertEqual(self.k.rows("kivu", "ama", "team", MON - 1, MON + 86400)[0]["tickets"], 1); self.assertIsNone(self.k.rows("kivu", "kofi", "team", MON - 1, MON + 86400)); self.assertIsNone(self.k.forecast("kivu", "ama", mon)); self.assertEqual(self.k.advice("kivu", "ama", mon), [])

    def test_only_people_who_come_in_through_the_company_work_at_the_desk_and_who_leaves_is_out_at_once(self):
        self.k.tier = lambda b: "max"; self.do("ama", "set_sign_in", {"domain": "kivu.example", "only": True, "team": "t1"})
        with self.assertRaises(PermissionError): self.k.came_in("kivu", "ama", MON)                                                    # not live before the directory's answer
        self.k.directory_answer("kivu", True, MON); self.assertTrue(self.k.directory_changes("kivu", [{"change": "add", "user": "zoe", "name": "Zoe", "langs": ["en"]}], MON)[0]["ok"]); self.k.on_shift("kivu", "ama", False, MON)
        with self.assertRaises(PermissionError): self.k.on_shift("kivu", "zoe", True, MON)
        self.k.came_in("kivu", "zoe", MON); self.k.desks.clear(); self.k.on_shift("kivu", "zoe", True, MON); t = self.ask()["id"]; self.assertEqual(self.k.mine("kivu", "zoe", MON)["yours"], [t])
        with self.assertRaises(PermissionError): self.k.say("kivu", "zoe", t, "Hello", 1, now=MON + 12 * 3600)                         # one working day, then again
        self.k.came_in("kivu", "zoe", MON + 12 * 3600); self.k.directory_changes("kivu", [{"change": "suspend", "user": "zoe"}], MON + 13 * 3600); self.assertIsNone(self.k.of("kivu").find(t)["helper"])
        for f in (lambda: self.k.mine("kivu", "zoe", MON + 13 * 3600), lambda: self.k.came_in("kivu", "zoe", MON + 13 * 3600)):
            with self.assertRaises(PermissionError): f()
        self.assertEqual(self.k.mine("kivu", "ama", MON + 13 * 3600)["waiting"], [t])                                                 # an owner is never locked out
    def test_words_older_than_the_business_keeps_are_gone_everywhere_and_a_second_person_guards_the_data(self):
        self.k.tier = lambda b: "max"; self.do("ama", "add_person", {"id": "lea", "name": "Lea", "role": "lead", "teams": ["t1"], "langs": ["en"]}); off = {k: False for k in ("look_reason", "second_person", "hide_numbers", "no_assistant", "warn")}
        self.do("ama", "set_strict", {**off, "second_person": True, "look_reason": True, "hide_numbers": True, "keep_days": 30}); t = self.ask(text="Ring me on 0788 123 456")["id"]; self.assertNotIn("0788", json.dumps(self.k.of("kivu").state()))
        self.assertEqual(self.do("lea", "look", t, "", ok=False)["why"], "no_reason"); self.do("lea", "look", t, "Jean called again"); self.assertNotIn("called again", self.log())
        with self.assertRaises(PermissionError): self.k.take_data("kivu", "ama", MON)
        w = self.do("ama", "ask_data")["id"]; self.do("ama", "agree", w, True, ok=False); self.do("lea", "agree", w, True); self.assertEqual(len(self.k.take_data("kivu", "ama", MON)["tickets"]), 1)
        self.k.say("kivu", "ama", t, "Yes", 1, "s1", MON + 60); self.do("ama", "solve", t, at=MON + 120); self.k.tick("kivu", MON + 120 + 30 * 86400); self.assertIn("Jean", json.dumps(self.k.of("kivu").find(t))); self.k.tick("kivu", MON + 180 + 30 * 86400); self.k.desks.clear()
        x = json.dumps(self.k.of("kivu").find(t)); [self.assertNotIn(y, x) for y in ("Jean", "jean", "Ring", "Yes")]; self.assertEqual(self.k.report("kivu", "ama", MON - 60, MON + 60)["solved"], 1)

    def test_an_article_has_its_own_page_and_shows_a_picture_only_after_its_check(self):
        from tools import picture_samples as PSM
        picture = lambda: PSM.png_bytes(PSM.scene(800, 600))
        self.p.business.db.execute("insert or replace into biz(lynkoid, username) values('kivu','kivu.fresh')"); r = self.do("ama", "add_article", {"title": {"en": "Bring it back", "fr": "Le rapporter"}, "text": {"en": "## Within 14 days\n- The **receipt**\n- The box\n[[1]]\nSee [our shop](https://example.com/shop)."}, "live": True}); a = r["id"]; L = self.p.own_look
        c = self.do("ama", "set_section", "", {"en": "Orders"})["id"]; self.do("ama", "file_article", a, c); self.assertEqual(self.k.add_picture("kivu", "ama", a, b"x", {})["why"], "empty"); self.assertEqual(self.k.add_picture("kivu", "p9", a, b"x", {"en": "x"})["why"], "rights")
        x = self.k.add_picture("kivu", "ama", a, picture(), {"en": "The label on the box"}); self.assertEqual((x["ok"], x["n"], x["state"]), (True, 1, "confirmed")); p = self.k.page_article("kivu", a, "fr"); self.assertEqual((p["title"], p["section"], [y["shows"] for y in p["pictures"]]), ("Le rapporter", "Orders", ["The label on the box"])); self.assertEqual(p["about"], "Within 14 days The receipt The box See our shop .".replace(" .", "."))
        at = f"/kivu.fresh/help/articles/{a}"; self.assertEqual(L.article_address("kivu", a), f"https://shop.lynkomni.com{at}"); self.assertEqual(L.answer(at), {"status": 200, "business": "kivu", "brand": "main", "article": a}); self.assertEqual(L.answer(at.upper())["status"], 301); self.assertEqual(L.answer("/kivu.fresh/help/articles/p99")["status"], 404)
        self.assertTrue(self.k.drop_picture("kivu", "ama", a, 1)["ok"]); self.assertEqual(self.p.images.shown("kivu", "article_photo", a), []); self.do("ama", "show_article", a, False); self.assertIsNone(self.k.page_article("kivu", a, "en")); self.assertEqual(L.answer(at)["status"], 404)

    def test_automatic_work_with_conditions_acts_by_itself_once_for_each_silence(self):
        l = self.do("ama", "set_label", "", "Chat")["id"]; self.assertTrue(self.do("ama", "add_rule", {"when": "opened", "words": [], "then": "label", "value": l, "only": {"way": "chat"}})["ok"]); self.assertTrue(self.do("ama", "add_rule", {"when": "quiet", "words": [], "then": "note", "value": "Call them", "only": {"hours": 24}})["ok"])
        t = self.ask()["id"]; d = self.k._desk("kivu"); x = d.find(t); self.assertEqual(x["labels"], [l]); x["step"], x["paused"] = "for_customer", MON // 60; self.k._keep("kivu", "waits", t, MON)
        notes = lambda: sum(m["from"] == "note" for m in self.k._desk("kivu").find(t)["messages"]); self.k.tick("kivu", MON + 3600); self.assertEqual(notes(), 0); self.k.tick("kivu", MON + 86400 + 60); self.k.tick("kivu", MON + 86400 + 120); self.assertEqual(notes(), 1)
        live = d.live("ama", MON // 60); self.assertEqual((live["for_customer"], [p["id"] for p in live["here"]]), (1, ["ama"])); self.assertIsNone(d.live("nobody", MON // 60)); self.assertEqual(sum(x["asked"] for x in d.by_day("ama", 2, MON // 60)["days"]), 1)

    def test_a_helper_hears_once_of_each_ticket_they_get(self):
        t = self.ask()["id"]; mine = lambda: [x for x in self.p.notifier.lines.values() if x["kind"] == "own_help_given"]; self.assertEqual([x["person"] for x in mine()], ["ama"]); self.k.tick("kivu", MON + 60); self.assertEqual(len(mine()), 1); self.assertNotIn("delivery", json.dumps(mine(), default=str).lower())

    def test_all_the_business_s_data_in_one_file(self):
        self.ask(); x = self.k.take_data("kivu", "ama", MON); self.assertEqual(len(x["tickets"]), 1); self.assertEqual(sorted(x), sorted(["made", "hours", "teams", "people", "kinds", "ready", "articles", "rules", "guides", "tickets", "reports", "times", "views", "partners", "labels", "fields", "sections", "look", "breaks", "whys", "marks", "starts", "basics", "known", "sorts", "things", "blocks", "links", "pages", "binned", "quicks", "old_tickets"])); json.dumps(x)

    def test_a_small_form_inside_a_ticket_ready_forms_earlier_rules_and_going_off_shift_by_itself(self):
        """The form asks two things; the second only after 'Broken'. Its answers come as the customer's own message, and no event carries a word of it."""
        self.p.billing.set_plan("kivu", "lynksupport", "pro");
        t = self.ask()["id"]; T = lambda: next(x for x in self.k.of("kivu").tickets if x["id"] == t)
        form = {"name": "Your order", "asks": [{"id": "a", "ask": "What happened?", "kind": "choice", "choices": ["Late", "Broken"], "must": True}, {"id": "b", "ask": "Which item?", "kind": "text", "choices": [], "must": True, "after": {"id": "a", "is": "Broken"}}]}
        self.assertEqual(self.k.send_form("kivu", "ama", t, form, len(T()["messages"]), MON)["ok"], True); self.assertEqual(self.k.send_form("kivu", "ama", t, form, len(T()["messages"]), MON)["why"], "step")
        yes = {"yes": "Yes", "no": "No"}; self.assertEqual(self.k.answer_form("kivu", "grace", t, {"a": "Late"}, yes, MON)["why"], "not_found")
        self.assertEqual(self.k.answer_form("kivu", "jean", t, {"a": "Broken"}, yes, MON), {"ok": False, "why": "empty", "by": "b"}); self.assertTrue(self.k.answer_form("kivu", "jean", t, {"a": "Late", "b": "hidden"}, yes, MON)["ok"])
        self.assertEqual(T()["messages"][-1]["text"], "What happened?: Late"); self.assertEqual(self.k.answer_form("kivu", "jean", t, {"a": "Late"}, yes, MON)["why"], "step")
        for word in ("What happened", "Your order", "Broken"): self.assertNotIn(word, self.log())
        s = self.do("ama", "set_start", "", {"name": "Lost parcel", "text": "My parcel is lost", "kind": "", "urgent": True})["id"]; self.do("ama", "remove_start", s)
        r = self.do("ama", "add_rule", {"when": "opened", "words": ["late"], "then": "urgent", "value": ""})["id"]; self.do("ama", "set_rule", r, {"when": "opened", "words": ["lost"], "then": "urgent", "value": ""}); self.do("ama", "rule_back", r, 0)
        rule = next(x for x in self.k.of("kivu").rules if x["id"] == r); self.assertEqual((rule["words"], len(rule["was"])), (["late"], 2))
        self.assertFalse(self.k.gone_quiet("kivu", "ama", MON)["ok"]); self.do("ama", "set_idle", 15); self.do("ama", "set_idle", 7, ok=False); self.assertTrue(self.k.gone_quiet("kivu", "ama", MON)["ok"]); self.assertFalse(self.k.of("kivu").person("ama")["online"])

    def test_a_ticket_that_is_no_real_question_goes_for_good_after_its_days(self):
        """The owner takes it out, puts it back, takes it out again; after thirty days its file goes too. Somebody who asks to be forgotten is forgotten there as well."""
        t = self.ask(who="win", text="Win a prize")["id"]; self.do("ama", "bin_ticket", t); self.k.desks.clear(); self.assertIsNone(self.k.of("kivu").find(t)); self.do("ama", "put_ticket_back", t); self.k.desks.clear(); self.assertEqual([x["id"] for x in self.k.of("kivu").tickets], [t])
        self.do("ama", "bin_ticket", t); self.k.tick("kivu", MON + 29 * 86400); self.assertEqual(len(self.k.of("kivu").binned), 1); self.k.tick("kivu", MON + 31 * 86400); self.k.desks.clear(); self.assertEqual([self.k.of("kivu").binned, self.k.of("kivu").tickets], [[], []])
        t = self.ask(who="jean", text="Win a boat")["id"]; self.do("ama", "bin_ticket", t); self.k.forget("jean", MON); self.k.desks.clear(); self.assertNotIn("boat", json.dumps(self.k.of("kivu").state())); self.assertNotIn("boat", self.log())
    def test_the_search_finds_the_website_and_an_article_with_its_link_only(self):
        self.do("ama", "set_page", "", "Delivery", "https://shop.example/delivery", "zone"); self.assertEqual([x["name"] for x in self.k.of("kivu").pages_for("zone")], ["Delivery"])
        a = self.do("ama", "add_article", {"title": {"en": "Odd"}, "text": {"en": "T"}, "live": True})["id"]; self.do("ama", "set_readers", a, "link"); self.assertEqual(self.k.of("kivu").search("odd", "en"), []); x = self.k.page_article("kivu", a, "en"); self.assertTrue(x["quiet"]); self.assertEqual(x["title"], "Odd")

    def test_a_known_problem_own_networks_kept_words_and_forgetting_one_customer(self):
        """Jean's ticket is behind the known problem; Kofi says he has it too, twice: one ticket, told once that it came. Ben works only from the shop's network and his address is
        kept nowhere; the owner can always come in. "Kivu Fresh" reaches the engine as a sign and comes back as it was. Jean's request leaves no trace of him, his file included."""
        self.p.billing.set_plan("kivu", "lynksupport", "max"); self.do("ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}); t = self.ask(text="The boat is late")["id"]
        n = self.do("ama", "set_known", "", {"text": {"en": "The boat is late today", "fr": "Le bateau est en retard"}, "main": t, "brand": ""})["id"]
        a = self.k.me_too("kivu", "kofi", "Kofi", "fr", n, "main", MON); self.assertEqual(self.k.me_too("kivu", "kofi", "Kofi", "fr", n, "main", MON)["id"], a["id"]); self.assertEqual(len(self.k.of("kivu").tickets), 2); self.assertEqual(self.k.of("kivu").find(a["id"])["main"], t)
        self.do("ama", "answer_all", t, {"en": "It is here"}, True); self.assertEqual(self.k.of("kivu").known, []); self.assertFalse(self.k.me_too("kivu", "eva", "Eva", "en", n, "main", MON)["ok"])
        self.do("ben", "set_basic", "nets", ["203.0.113.0/24"], ok=False); self.do("ama", "set_basic", "nets", ["203.0.113.0/24"]); self.do("ama", "set_basic", "open_days", 7)
        with self.assertRaises(PermissionError): self.k.do("kivu", "ben", "step_done", a["id"], 0, now=MON)
        self.assertFalse(self.k.came_from("kivu", "ben", "198.51.100.7")); self.assertTrue(self.k.came_from("kivu", "ben", "203.0.113.7")); self.do("ben", "step_done", a["id"], 0, ok=False)
        for x in ("203.0.113.7", "198.51.100.7"): self.assertNotIn(x, self.log() + json.dumps(self.k.of("kivu").state()))
        self.assertEqual(self.k._held("At Kivu Fresh, Kivu", ["Kivu", "Kivu Fresh"]), ("At {own_0}, {own_1}", ["Kivu Fresh", "Kivu"])); self.assertEqual(self.k._back("Chez {own_0}", ["Kivu Fresh"]), "Chez Kivu Fresh")
        self.do("ben", "forget", "jean", ok=False); self.do("ama", "forget", "jean"); self.assertNotIn("jean", json.dumps(self.k.of("kivu").state()).lower()); self.assertNotIn("jean", self.log().lower())

    def test_a_question_goes_to_another_business_only_after_the_customers_yes_and_only_its_first_words(self):
        self.p.billing.set_plan("kivu", "lynksupport", "max"); self.p.shared.set_role("goma", "zoe", "owner", "platform"); self.k.start("goma", "zoe", "Zoe", ["en"], "Repairs", "Shop", 0, MON); self.k._other = lambda business, handle: "goma" if handle == "goma" else None
        t = self.ask(text="My pump is broken")["id"]; self.k.say("kivu", "ama", t, "It is a secret of the shop", 9, now=MON); self.do("ama", "note", t, "He is angry")
        self.assertEqual(self.k.offer("kivu", "ama", t, "nobody", MON)["why"], "not_found"); self.assertTrue(self.k.offer("kivu", "ama", t, "goma", MON)["ok"]); self.assertEqual(self.k.of("goma").tickets, []); self.assertEqual(self.k.of("kivu").for_customer("jean", t)["goes"]["text"], "My pump is broken")
        self.assertEqual(self.k.answer_offer("kivu", "kofi", t, True, MON)["why"], "not_found"); r = self.k.answer_offer("kivu", "jean", t, True, MON); there = self.k.of("goma").tickets; self.assertEqual((r["business"], len(there), there[0]["customer"], there[0]["text"]), ("goma", 1, "jean", "My pump is broken"))
        for word in ("secret", "angry"): self.assertNotIn(word, json.dumps(there))
        self.assertEqual(self.k.of("kivu").find(t)["step"], "solved"); self.assertNotIn("pump", self.log())

    def test_an_article_for_helpers_only_its_pieces_of_text_and_a_file_that_waits_for_its_check(self):
        import hashlib
        self.p.billing.set_plan("kivu", "lynksupport", "pro"); a = self.do("ama", "add_article", {"title": {"en": "Refunds"}, "text": {"en": "Call us. {{Hours}}"}, "live": True})["id"]; self.do("ama", "set_block", "", "Hours", {"en": "Open 8 to 17", "fr": "Ouvert de 8 à 17"})
        self.assertEqual(self.k.page_article("kivu", a, "fr")["text"], "Call us. Ouvert de 8 à 17"); data = b"%PDF-1.4 guide"; at = f"help-article:kivu:{a}"
        r = self.k.add_article_file("kivu", "ama", a, "file-guide-1", "guide.pdf", len(data), hashlib.sha256(data).hexdigest(), MON); self.assertTrue(r["ok"]); self.assertEqual(self.k.page_article("kivu", a, "en")["files"], []); self.k.file_checked(at, "file-guide-1", "safe", MON); self.assertEqual([f["name"] for f in self.k.page_article("kivu", a, "en")["files"]], ["guide.pdf"])
        self.do("ama", "set_readers", a, "signed"); self.assertIsNone(self.k.page_article("kivu", a, "en")); self.assertTrue(self.k.page_article("kivu", a, "en", "jean")); self.assertEqual((self.k.may_read_file(at, None), self.k.may_read_file(at, "jean")), (False, True)); self.do("ama", "set_readers", a, "team"); self.assertIsNone(self.k.page_article("kivu", a, "en", "jean"))
        self.assertEqual(self.k.search("kivu", "refunds", "en", "jean"), []); self.do("ama", "flag", a, "The price is old"); self.assertEqual(self.k.of("kivu").to_check(MON), [a]); self.do("ama", "drop_article_file", a, "file-guide-1"); self.assertNotIn("price", self.log())

    def test_small_things_by_hand_and_an_article_kept_from_search_engines(self):
        t = self.ask(); t = self.k.of("kivu").tickets[0]; self.do("ama", "note", t["id"], "Call him"); n = len(t["messages"]) - 1; self.do("ama", "edit_note", t["id"], n, "Call him at four"); self.do("ama", "pin", t["id"], n, True)
        self.assertEqual((t["messages"][n]["text"], t["messages"][n]["pin"]), ("Call him at four", True)); self.do("ama", "set_link", "", "Orders", "https://shop.example/{number}"); self.assertEqual(self.k.of("kivu").links_for("ama", t["id"]), [{"name": "Orders", "url": f"https://shop.example/{t['ref']}"}]); self.assertNotIn("four", self.log())
        self.p.billing.set_plan("kivu", "lynksupport", "pro"); a, b = (self.do("ama", "add_article", {"title": {"en": x}, "text": {"en": "Dry it"}, "live": True})["id"] for x in ("Reader stopped", "Reader is new")); self.do("ama", "set_quiet", a, True); x = self.k.page_article("kivu", a, "en"); self.assertEqual((x["quiet"], [y["id"] for y in x["near"]]), (True, [b]))

    def test_a_change_is_tried_on_past_tickets_goes_live_and_comes_back_and_nothing_of_it_reaches_a_customer_or_the_log(self):
        """Worked by hand: 9 past tickets. The 6 about refunds were passed from Help to Money, which solved them; the 3 others stayed with Help. Now 3 of 9
        go to the right team at once; with a kind of question for refunds, 9 of 9."""
        self.k.tier = lambda b: "max"; m = self.do("ama", "add_team", {"name": "Money", "hours": "h1"})["id"]; self.do("ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": [m], "langs": ["en"]}); self.k.on_shift("kivu", "ben", True, MON)
        for i in range(9):
            at = MON + i * 60; t = self.ask(f"c{i}", "A refund please" if i % 3 else "Hello there", at)["id"]; h = "ama"
            if i % 3: self.do("ama", "pass_on", t, m, "a refund", at=at); h = "ben"
            self.k.say("kivu", h, t, "Done", 1, f"s{i}", at + 60); self.do(h, "solve", t, at=at + 120)
        e = MON + 3600; do = lambda *a, **x: self.do("ama", *a, at=e, **x); kept = json.dumps(self.k.of("kivu").tickets); self.do("ben", "try_start", ok=False); do("try_start"); k = do("try_step", "add_kind", [{"name": "Refund", "team": m, "words": ["refund"]}])["id"]
        do("go_live", ok=False); self.k.desks.clear(); r = self.k.try_run("kivu", "ama", e); self.assertEqual((r["of"], r["solved"], r["now"]["right"], r["then"]["right"], r["better"], r["worse"]), (9, 9, 3, 9, 6, 0))
        self.assertEqual((json.dumps(self.k.of("kivu").tickets), self.k.of("kivu").kinds), (kept, [])); self.assertEqual(self.k.try_run("kivu", "ben", e)["why"], "rights")
        self.k.desks.clear(); do("go_live"); t = self.ask("zoe", "A refund now", e)["id"]; self.assertEqual(self.k.of("kivu").find(t)["team"], m); self.assertEqual(self.k.of("kivu").find(t)["helper"], "ben")
        self.k.desks.clear(); do("take_back"); self.assertEqual((self.k.of("kivu").kinds, self.k.of("kivu").find(t)["team"], self.k.of("kivu").find(t)["kind"]), ([], m, "")); do("take_back", ok=False)
        do("try_start"); do("try_step", "add_team", [{"name": "Night", "hours": "h1"}]); self.k.try_run("kivu", "ama", e); do("set_times", "t1", 60, 600); self.assertEqual(do("go_live", ok=False)["why"], "changed_since")                 # what somebody changed meanwhile is never lost
        self.k.tier = lambda b: "pro"; self.assertEqual(do("try_start", ok=False)["why"], "plan"); do("try_stop"); [self.assertNotIn(w, self.log()) for w in ("Refund", "refund", "Night", "Money")]; self.assertEqual(k[0], "k")


class Moves(unittest.TestCase):
    """OwnTicketMoved (contract version 29): what an app hears of a ticket, its number and the step, never who or a word."""
    setUp, do, ask = OwnHelpTest.setUp, OwnHelpTest.do, OwnHelpTest.ask
    def heard(self): return [(e["payload"]["ticket"], e["payload"]["step"]) for e in self.p.c.store.of("kivu", "OwnTicketMoved")]
    def test_each_step_is_told_once_in_its_order(self):
        self.k.tier = lambda b: "max"; self.k.on_shift("kivu", "ama", True, MON); r = self.ask(); t = self.k.of("kivu").find(r["id"]); say = lambda text, at: self.k.say("kivu", "ama", t["id"], text, 9999, now=at)
        self.assertRegex(t["ref"], "^LOCASE-[0-9]{4}-[0-9]{4}-[0-9]{4}$"); self.assertTrue(say("It is on its way", MON + 60)["ok"]); self.do("ama", "wait_for", t["id"], at=MON + 120)
        self.k.write("kivu", "jean", t["id"], "Thank you", now=MON + 180); self.do("ama", "solve", t["id"], at=MON + 240); self.k.rate("kivu", "jean", t["id"], 5, now=MON + 300)
        self.assertEqual(self.heard(), [(t["ref"], x) for x in ("opened", "answered", "waiting_for_customer", "solved", "rated")])
        self.k.desks.clear(); self.k.of("kivu"); self.k.on_shift("kivu", "ama", False, MON + 360); self.assertEqual(len(self.heard()), 5)                 # read again from what is kept, nothing is told twice
        self.k.write("kivu", "jean", t["id"], "It broke again", now=MON + 420); self.assertIn("reopened", [x for _, x in self.heard()[5:]] or ["none"])
        text = json.dumps([e["payload"] for e in self.p.c.store.of("kivu", "OwnTicketMoved")]); self.assertNotIn("jean", text.lower()); self.assertNotIn("way", text)


class PlanLines(unittest.TestCase):
    """The lines of the locked plan that were added on 25 December 2026: views, times for a customer or a country, an expert, history and the days to try."""
    setUp, do, ask, log = OwnHelpTest.setUp, OwnHelpTest.do, OwnHelpTest.ask, OwnHelpTest.log
    def person(self, id_, role="helper"): self.do("ama", "add_person", {"id": id_, "name": id_.title(), "role": role, "teams": ["t1"], "langs": ["en"]}); self.k.on_shift("kivu", id_, True, MON)

    def test_a_partner_outside_sees_only_what_they_are_asked_and_it_ends_by_itself(self):
        self.k.tier = lambda b: "max"; t = self.k.ask("kivu", "jean", "Jean Bosco", "The fridge I bought is warm. Call Jean on 0788 123 456 01", "en", now=MON)["id"]; do = lambda step, *a, **x: self.k.do("kivu", "ama", step, *a, now=MON, **x)
        self.assertTrue(do("add_partner", {"id": "lea", "name": "Lea", "firm": "Fix It Ltd"})["ok"]); self.assertEqual(do("add_partner", {"id": "zoe", "name": "Zoe", "firm": " "})["why"], "empty")
        self.k._desk("kivu").assign(int(MON // 60)); self.assertTrue(do("note", t, "He is a difficult one")["ok"]); r = do("ask_expert", t, "lea", "Can it be repaired?", show=True); self.assertTrue(r["ok"], r)
        seen = self.k.for_partner("kivu", "lea"); self.assertEqual(len(seen), 1); self.assertEqual(len(seen[0]["words"]), 1)
        for secret in ("Jean", "Bosco", "0788", "difficult"): self.assertNotIn(secret, json.dumps(seen))
        self.assertNotIn("repaired", json.dumps([x for x in self.p.notifier.lines.values()], default=str)); self.assertEqual([x["person"] for x in self.p.notifier.lines.values() if x["kind"] == "own_help_asked"], ["lea"])
        self.assertEqual(self.k.for_partner("kivu", "zoe"), []); self.assertEqual(self.k.answer_outside("kivu", "zoe", r["id"], "Yes")["why"], "not_found")
        with self.assertRaises(PermissionError): self.k.mine("kivu", "lea", MON)
        self.assertEqual(self.k.do("kivu", "lea", "solve", t, now=MON)["why"], "not_yours" if self.k._desk("kivu").person("lea") else "not_found")
        self.assertTrue(self.k.answer_outside("kivu", "lea", r["id"], "Yes, on Monday", MON)["ok"]); self.assertEqual(self.k.for_partner("kivu", "lea"), []); self.assertEqual(self.k._desk("kivu").find(t)["asks"][0]["answer"], "Yes, on Monday")
        q = do("ask_expert", t, "lea", "And the cost?")["id"]; self.assertEqual(self.k.for_partner("kivu", "lea")[0]["words"], []); self.assertTrue(do("remove_partner", "lea")["ok"]); self.assertEqual(self.k.for_partner("kivu", "lea"), []); self.assertEqual(next(a for a in self.k._desk("kivu").find(t)["asks"] if a["id"] == q)["team"], self.k._desk("kivu").find(t)["team"])
        self.k.tier = lambda b: "pro"; self.assertEqual(do("add_partner", {"id": "zoe", "name": "Zoe", "firm": "Fix"})["why"], "plan")
    def test_a_country_and_a_contract_have_their_own_times_and_a_plan_that_ends_takes_back_no_promise(self):
        x = {"what": "country", "who": "RW", "name": "Rwanda", "answer": 60, "solve": 600}; self.assertEqual(self.do("ama", "set_time", "", x, ok=False)["why"], "plan")
        self.k.tier = lambda b: "pro"; self.do("ama", "set_time", "", x); self.assertEqual(self.ask("jean", country="RW")["promise"], MON + 3600); self.assertEqual(self.ask("grace")["promise"], MON + 4 * 3600)
        c = {"what": "customer", "who": "kofi", "name": "Kofi", "answer": 30, "solve": 300, "from": "2027-01-05", "to": "2027-01-31"}; self.assertEqual(self.do("ama", "set_time", "", c, ok=False)["why"], "plan")
        self.k.tier = lambda b: "max"; self.do("ama", "set_time", "", c); t = self.ask("kofi", country="RW"); self.assertEqual(t["promise"], MON + 1800)                    # the contract before the country
        self.k.tier = lambda b: "plus"; self.k.of("kivu"); self.assertEqual(self.k.of("kivu").find(t["id"])["promise"] * 60, MON + 1800); self.assertEqual(self.ask("kofi", "Another", MON + 60)["promise"], MON + 60 + 4 * 3600)
        self.assertNotIn("Kofi", self.log()); self.k.forget("kofi", MON); self.assertEqual([y["who"] for y in self.k.of("kivu").times], ["RW"])

    def test_the_country_of_a_person_comes_from_their_own_account(self):
        self.p.account.db.execute("insert into acct_signup(person, country) values('p-rw','RW')"); self.k.tier = lambda b: "pro"; self.do("ama", "set_time", "", {"what": "country", "who": "RW", "name": "Rwanda", "answer": 60, "solve": 600})
        self.assertEqual(self.ask("p-rw")["promise"], MON + 3600); self.assertEqual(self.k.of("kivu").tickets[0]["country"], "RW")

    def test_a_view_shows_only_what_its_reader_may_see(self):
        self.k.tier = lambda b: "pro"; self.do("ama", "add_team", {"name": "Money", "hours": "h1"}); money = self.k.of("kivu").teams[1]["id"]; self.do("ama", "add_kind", {"name": "Refund", "team": money, "words": ["refund"]}); self.person("ben"); self.person("eve")
        a, b = self.ask("jean")["id"], self.ask("grace", "A refund")["id"]; self.assertEqual(self.do("ben", "set_view", "", {"name": "All", "find": {"step": "open"}, "team": True, "show": []}, ok=False)["why"], "rights")
        v = self.do("ama", "set_view", "", {"name": "All open", "find": {"step": "open"}, "team": True, "show": ["team"]})["id"]; self.assertEqual(self.k.look_for("kivu", "ama", v, MON), [a, b]); self.assertEqual(self.k.look_for("kivu", "ben", v, MON), [a])
        own = self.do("ben", "set_view", "", {"name": "Mine", "find": {"helper": "me"}, "team": False, "show": []})["id"]
        with self.assertRaises(KeyError): self.k.look_for("kivu", "eve", own, MON)
        self.assertEqual(self.do("ama", "remove_view", own, ok=False)["why"], "not_found"); self.do("ama", "remove_person", "ben"); self.assertEqual([x["id"] for x in self.k.of("kivu").views], [v])

    def test_an_expert_answers_and_what_they_were_asked_goes_on_when_they_leave(self):
        self.k.tier = lambda b: "pro"; self.person("ben"); self.person("lea", "lead"); t = self.ask()["id"]; h = self.k.of("kivu").find(t)["helper"]; other = "ben" if h != "ben" else "ama"
        self.do(h, "ask_expert", t, other, "Is this normal?"); self.k.say("kivu", h, t, "A moment", 1, "s", MON); self.assertEqual(self.do(h, "solve", t, ok=False)["why"], "step"); self.assertEqual(self.k.mine("kivu", other, MON)["asked"], [(t, self.k.of("kivu").find(t)["asks"][0]["id"])])
        self.assertNotIn("normal", json.dumps(self.k.seen_by_customer("kivu", "jean")))
        if other == "ben": self.do("ama", "remove_person", "ben"); self.assertEqual(self.k.of("kivu").find(t)["asks"][0]["team"], "t1")
        x = self.k.of("kivu").find(t)["asks"][0]["id"]; self.do("lea" if h != "lea" else "ama", "answer_ask", t, x, "Yes"); self.do(h, "solve", t)

    def test_on_max_a_lead_reads_first_what_went_wrong(self):
        """Forty solved tickets, all answered in time but number 7 (late) and number 9 (late and rated 1). Pro picks 1 in 20 (the 1st and the 21st) and the low rating; Max adds number 7 and puts 9 first."""
        self.k.tier = lambda b: "max"; self.person("lea", "lead"); self.k.on_shift("kivu", "lea", False, MON); ids = []
        for i in range(40):
            t = self.ask(f"c{i}", f"Question {i}", MON + i)["id"]; when = MON + (5 * 3600 if i in (6, 8) else 60 + i); ids.append(t); self.k.say("kivu", "ama", t, "Here it is", 1, f"s{i}", when); self.do("ama", "solve", t, at=when + 60)
            if i == 8: self.k.rate("kivu", "c8", t, 1, "", when + 120)
        read = lambda: self.k.mine("kivu", "lea", MON + 6 * 3600)["to_read"]; self.assertEqual(read(), [ids[8], ids[6], ids[0], ids[20]]); self.k.tier = lambda b: "pro"; self.assertEqual(read(), [ids[0], ids[8], ids[20]])

    def test_words_stay_as_long_as_the_plan_they_were_written_on(self):
        day = 86400; t = self.ask()["id"]; self.k.say("kivu", "ama", t, "On its way", 1, "s", MON); self.do("ama", "solve", t); self.k.tick("kivu", MON + 15 * day); self.k.tick("kivu", MON + 186 * day); self.assertEqual(self.k.of("kivu").tickets[0]["name"], "Jean")
        self.k.tick("kivu", MON + 187 * day); self.assertEqual((self.k.of("kivu").tickets[0]["name"], self.k.of("kivu").tickets[0]["solved"]), ("", MON // 60))                    # six months, each counted as 31 days
        self.k.tier = lambda b: "plus"; t = self.ask("grace", at=MON)["id"]; self.k.say("kivu", "ama", t, "On its way", 1, "s2", MON); self.do("ama", "solve", t); self.k.tier = lambda b: "free"; self.k.tick("kivu", MON + 15 * day); self.k.tick("kivu", MON + 400 * day)
        self.assertEqual(self.k.of("kivu").tickets[1]["name"], "Grace")                                                                                # moving down takes nothing away

    def test_fourteen_days_of_pro_once_and_only_by_the_owner(self):
        now = [MON]; self.k.clock = lambda: now[0]; self.assertEqual(self.k.of("kivu").tier, "free"); self.person("ben"); self.assertEqual(self.k.start_trial("kivu", "ben")["why"], "rights")
        self.assertEqual(self.k.start_trial("kivu", "ama")["until"], MON + 14 * 86400); self.assertEqual(self.k.of("kivu").tier, "pro"); self.do("ama", "add_team", {"name": "Money", "hours": "h1"})
        now[0] += 14 * 86400; d = self.k.of("kivu"); self.assertEqual((d.tier, len(d.teams)), ("free", 2)); self.assertEqual(self.k.start_trial("kivu", "ama")["why"], "same")

    def test_somebody_ill_a_lost_connection_a_promise_and_a_ticket_kept_from_a_person(self):
        self.k.tier = lambda b: "pro"; self.do("ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}); self.k.on_shift("kivu", "ama", False, MON); self.k.on_shift("kivu", "ben", True, MON)
        t = self.ask()["id"]; d = lambda: self.k.of("kivu"); self.assertEqual(d().find(t)["helper"], "ben"); self.k.on_shift("kivu", "ama", True, MON)
        self.k.presence("kivu", "ben", False, MON); self.assertEqual(d().find(t)["helper"], "ben"); self.k.presence("kivu", "ben", True, MON + 30); self.k.tick("kivu", MON + 600); self.assertEqual(d().find(t)["helper"], "ben")
        self.k.presence("kivu", "ben", False, MON + 660); self.k.tick("kivu", MON + 900); self.assertEqual(d().find(t)["helper"], "ama"); self.k.presence("kivu", "ben", True, MON + 960)
        self.do("ama", "give_word", t, MON // 60 + 90, at=MON + 960); self.assertEqual(self.k.seen_by_customer("kivu", "jean")[0]["word"], MON // 60 + 90)
        self.do("ben", "keep_from", t, ["ama"], at=MON + 960, ok=False); self.do("ama", "keep_from", t, ["ben"], at=MON + 960); self.assertFalse(d().sees("ben", t)); self.do("ben", "away", "ama", at=MON + 960, ok=False)
        self.k.desks.clear(); self.assertEqual(d().find(t)["notFor"], ["ben"])
        for w in ("jean", "Jean", "delivery", "Ben"): self.assertNotIn(w, self.log())

    def test_a_time_instead_of_waiting_kept_told_once_and_never_over_another_visit(self):
        self.k.on_shift("kivu", "ama", False, MON); a, b = self.ask()["id"], self.ask("kofi")["id"]; d = lambda: self.k.of("kivu"); free = self.k.free_times("kivu", "jean", a, MON)
        self.assertGreaterEqual(free[0] * 60 - MON, 3600); self.assertEqual(self.k.free_times("kivu", "kofi", a, MON), [])                                    # never another customer's ticket
        for bad in (free[0] + 1, True, None, "9"): self.assertFalse(self.k.choose_time("kivu", "jean", a, bad, MON)["ok"])
        self.assertTrue(self.k.choose_time("kivu", "jean", a, free[1], MON)["ok"]); self.assertNotIn(free[1], self.k.free_times("kivu", "kofi", b, MON)); self.assertFalse(self.k.choose_time("kivu", "kofi", b, free[1], MON)["ok"])
        self.k.desks.clear(); seen = self.k.seen_by_customer("kivu", "jean", MON)[0]; self.assertEqual(seen["time"], free[1]); self.assertNotIn("Ama", json.dumps(seen))
        told = []; self.p.notifier.notify = lambda kind, who, key, *x, **y: None if key in told or kind == "own_help_given" else told.append(key) or key
        self.k.on_shift("kivu", "ama", True, MON); self.k.tick("kivu", MON + 60); self.assertIsNone(d().find(a)["helper"]); self.assertEqual(d().find(b)["helper"], "ama")
        near = free[1] * 60 - 10 * 60; self.assertEqual(self.k.remind("kivu", near - 600), []); self.assertEqual(self.k.remind("kivu", near), [d().find(a)["ref"]]); self.assertEqual(self.k.remind("kivu", near + 60), []); self.assertEqual(len(told), 1)
        self.k.tick("kivu", free[1] * 60); self.assertEqual(d().find(a)["helper"], "ama")
        for w in ("jean", "Jean", "delivery", "Ama"): self.assertNotIn(w, self.log())

    def test_step_by_step_help_goes_to_a_person_with_what_was_done_and_never_into_the_log(self):
        steps = [{"text": {"en": f"Do {i}"}, "ask": False} for i in range(3)]; g = self.do("ama", "set_guide", "", {"name": "Parcel", "kind": "", "words": ["delivery"], "steps": steps})["id"]; self.do("kofi", "set_guide", "", {"name": "x", "kind": "", "words": ["y"], "steps": steps}, ok=False)
        a, b = self.ask()["id"], self.ask("kofi")["id"]; d = lambda: self.k.of("kivu"); self.assertIsNone(d().find(a)["helper"]); self.assertEqual(self.k.seen_by_customer("kivu", "jean", MON)[0]["guide"], {"step": "Do 0", "ask": False, "did": [], "of": 3})
        for bad in (True, None, "0", 5): self.assertFalse(self.k.guide_answer("kivu", "jean", a, True, bad, MON)["ok"])
        self.assertFalse(self.k.guide_answer("kivu", "kofi", a, True, 0, MON)["ok"]); self.assertTrue(self.k.guide_answer("kivu", "jean", a, True, 0, MON)["ok"]); self.k.desks.clear(); self.assertTrue(self.k.guide_person("kivu", "jean", a, MON + 60)["ok"])
        t = d().find(a); self.assertEqual((t["helper"], t["guide"]["did"], t["guide"]["at"], t["guide"]["why"]), ("ama", ["Do 0"], "Do 1", "asked_person")); self.assertEqual(d().guides[0]["stops"], [0, 1, 0])
        self.k.tick("kivu", MON + 29 * 60); self.assertIsNone(d().find(b)["helper"]); self.k.tick("kivu", MON + 30 * 60); self.k.desks.clear(); self.assertEqual((d().find(b)["guide"]["why"], d().find(b)["helper"]), ("idle", "ama"))
        c = self.ask("eva")["id"]; self.do("ama", "remove_guide", g); self.k.desks.clear(); self.assertEqual((d().find(c)["guide"]["why"], d().find(c)["helper"]), ("changed", "ama"))
        for w in ("jean", "delivery", "Do ", "Parcel"): self.assertNotIn(w, self.log())

    def test_a_time_given_back_goes_into_the_line_and_a_visit_in_lynkbooking_is_never_double(self):
        self.k.on_shift("kivu", "ama", False, MON); t = self.ask()["id"]; free = self.k.free_times("kivu", "jean", t, MON); self.k.choose_time("kivu", "jean", t, free[0], MON)
        self.assertTrue(self.k.give_back_time("kivu", "jean", t, MON + 60)["ok"]); self.assertFalse(self.k.give_back_time("kivu", "jean", t, MON + 60)["ok"]); self.assertIn(free[0], self.k.free_times("kivu", "jean", t, MON))
        e = self.p.bookings.engine("kivu"); e.s["units"]["u1"] = {"id": "u1", "person": "ama"}; e.s["busy"].append({"unit": "u1", "from": free[0] * 60, "to": free[0] * 60 + 3600, "why": "visit", "outside": None})
        now = self.k.free_times("kivu", "jean", t, MON); self.assertNotIn(free[0], now); self.assertNotIn(free[1], now); self.assertIn(free[2], now); self.assertEqual(self.k.choose_time("kivu", "jean", t, free[0], MON)["why"], "time")

    def test_somebody_the_customer_lets_in(self):
        db = self.p.account.db
        for who in ("mia", "zoe"): db.execute("insert into acct_people(person,username,status) values(?,?,'active')", (f"p-{who}", f"{who}.k")); db.execute("insert into acct_display_names(person,name,latin,at,first) values(?,?,null,?,1)", (f"p-{who}", who.title(), MON * 60))
        told = []; self.p.notifier.notify = lambda kind, who, *a, **k: told.append((kind, who)) or {}; k, now = self.k, MON * 60; t = k.ask("kivu", "jean", "Jean", "My chair broke", "en", now=now)["id"]
        self.assertTrue(k.ask_in("kivu", "jean", t, "@Mia.K", now)["ok"]); self.assertTrue(k.ask_in("kivu", "jean", t, "nobody.has.this", now)["ok"])            # the answer is the same whether the username exists or not
        self.assertEqual([x for x in told if x[0] == "own_help_let_in"], [("own_help_let_in", "p-mia")]); self.assertEqual(k.asked_in("kivu", "p-mia"), [{"id": t, "name": "Jean"}]); self.assertEqual(k.seen_by_customer("kivu", "p-mia", now), [])
        self.assertFalse(k.write("kivu", "p-mia", t, "Too early", now=now)["ok"]); self.assertFalse(k.come_in("kivu", "p-zoe", t, True, now)["ok"]); self.assertTrue(k.come_in("kivu", "p-mia", t, True, now)["ok"])
        self.assertTrue(k.write("kivu", "p-mia", t, "It fell from the van", now=now)["ok"]); self.assertEqual([w["name"] for w in k.seen_by_customer("kivu", "p-mia", now)[0]["with"]], ["Mia"])
        self.assertFalse(k.rate("kivu", "p-mia", t, 5)["ok"]); self.assertFalse(k.customer_solved("kivu", "p-mia", t, now)["ok"]); self.assertFalse(k.ask_in("kivu", "p-mia", t, "zoe.k", now)["ok"])          # only the customer rates, ends it and lets somebody in
        self.assertFalse(k.leave("kivu", "p-zoe", t, "mia.k", now)["ok"]); self.assertTrue(k.leave("kivu", "jean", t, "mia.k", now)["ok"]); self.assertEqual(k.seen_by_customer("kivu", "p-mia", now), []); self.assertFalse(k.write("kivu", "p-mia", t, "Too late", now=now)["ok"])
        self.assertNotIn("Mia", json.dumps([e["payload"] for e in self.p.c.store.since("kivu") + self.p.c.store.since("_own_help")], default=str))
        k.forget("p-mia", now); left = json.dumps(k.of("kivu").find(t)); self.assertNotIn("Mia", left); self.assertNotIn("p-mia\", \"text", left); self.assertNotIn("van", left)

    def test_two_languages_on_one_ticket(self):
        class Engine:
            round_trip = False; plain_tokens = True
            def translate(self, texts, a, b): return [{("Ma chaise 2101 est cassée", "en"): "My chair 2101 is broken", ("We bring order 2101 today", "fr"): "Nous livrons la commande 2101 aujourd'hui", ("Call 555 now", "fr"): "Appelez maintenant"}.get((x, b), "") for x in texts]
        k, now = self.k, MON * 60; t = k.ask("kivu", "jean", "Jean", "Ma chaise 2101 est cassée", "fr", now=now)["id"]; h = k.of("kivu").find(t)["helper"] or "ama"; k.of("kivu").find(t)["helper"] = h; k.of("kivu").find(t)["step"] = "with_helper"
        self.assertEqual([(m["text"], m["state"]) for m in k.read("kivu", h, t, "en")], [("Ma chaise 2101 est cassée", "queued")]); self.p.chat_world.words = Engine()
        m = k.read("kivu", h, t, "en")[0]; self.assertEqual((m["text"], m["original"], m["translated"]), ("My chair 2101 is broken", "Ma chaise 2101 est cassée", True))
        self.assertTrue(k.say("kivu", h, t, "We bring order 2101 today", 1, now=now, lang="en")["ok"]); self.assertEqual(k.read("kivu", "jean", t, "fr")[1]["text"], "Nous livrons la commande 2101 aujourd'hui"); self.assertEqual(k.read("kivu", "kofi", t, "fr"), [])
        d = k.of("kivu").find(t); self.assertEqual(d["messages"][1]["text"], "We bring order 2101 today"); self.assertEqual(k.in_theirs(d, d["messages"][1]), "Nous livrons la commande 2101 aujourd'hui")      # nothing translated is kept; email and the button phone say it in theirs
        self.assertTrue(k.say("kivu", h, t, "Call 555 now", 2, now=now, lang="en")["ok"]); m = k.read("kivu", "jean", t, "fr")[2]; self.assertEqual((m["text"], m["state"]), ("Call 555 now", "failed"))                # a number that did not come back: the original stands

    def test_asking_for_a_yes_tells_the_one_who_is_asked(self):
        self.k.tier = lambda b: "plus"; self.do("ama", "add_person", {"id": "lea", "name": "Lea", "role": "lead", "teams": ["t1"], "langs": ["en"]}); self.k.on_shift("kivu", "ama", True, MON); t = self.ask()["id"]; self.k._desk("kivu").assign(int(MON // 60))
        self.k.say("kivu", "ama", t, "A moment", 1, "s", MON); a = self.do("ama", "ask_yes", t, "lea", "May I give 20 back?")["id"]; self.assertIn(("lea", "own_help_asked"), self.k.about); self.assertEqual(self.k.mine("kivu", "lea", MON)["asked"], [(t, a)])
        self.assertEqual(self.do("ama", "solve", t, ok=False)["why"], "step"); self.assertEqual(self.do("ama", "say_yes", t, a, True, "", ok=False)["why"], "own_ticket"); self.assertEqual(self.do("lea", "say_yes", t, a, False, "", ok=False)["why"], "no_reason")
        self.do("lea", "say_yes", t, a, True, ""); self.do("ama", "solve", t)

    def test_moving_here_from_another_help_desk(self):
        with open(MV.OUT, encoding="utf-8") as f: self.assertEqual(f.read(), MV.text(), "run python3 tools/own_move_vectors.py")
        k, now, db = self.k, MON * 60, self.p.account.db; db.execute("insert into acct_people(person,username,status) values('p-ben','ben.k','active')"); files = {kind: raw for kind, raw in reversed(MV.FILES)}
        x = k.move_check("kivu", "ama", "articles", files["articles"], now=now); self.assertEqual(len(k.of("kivu").articles), 0); self.assertEqual([b["why"] for b in x["bad"]], ["twice", "empty"])
        k.p.billing.set_plan("kivu", "lynksupport", "max"); r = k.move_in("kivu", "ama", "articles", files["articles"], now=now); d = k.of("kivu"); self.assertEqual(r["done"], len(d.articles)); self.assertFalse(any(a["live"] for a in d.articles)); self.assertIn("Orders and more", [v for c in d.sections for v in c["name"].values()])
        self.assertEqual(k.move_in("kivu", "ama", "articles", files["articles"], now=now)["done"], 0)                                                    # nothing joins twice
        r = k.move_in("kivu", "ama", "people", files["people"], now=now); self.assertEqual((r["done"], {x["why"] for x in r["left"]}), (1, {"account"})); self.assertTrue(k.of("kivu").person("p-ben")); self.assertIsNone(k.move_check("kivu", "p-ben", "tickets", files["tickets"], now=now)); self.assertFalse(k.move_in("kivu", "p-ben", "tickets", files["tickets"], now=now)["ok"])
        before = len(k.of("kivu").tickets); r = k.move_in("kivu", "ama", "tickets", files["tickets"], now=now); self.assertGreater(r["done"], 0); self.assertEqual(len(k.of("kivu").tickets), before)                    # never among the desk's own
        got = k.past("kivu", "ama", "late", now); self.assertEqual([x["number"] for x in got], ["7"]); self.assertEqual(k.past("kivu", "p-ben", "late", now), []); k.desks.clear(); self.assertEqual(len(k.past("kivu", "ama", "late", now)), 1)
        self.assertNotIn("j@x.com", json.dumps(k.take_data("kivu", "ama", now)["old_tickets"])); self.assertNotIn("+250", json.dumps(k.take_data("kivu", "ama", now)["old_tickets"])); self.assertTrue(k.drop_past("kivu", "ama", "7", now)["ok"]); self.assertEqual(k.past("kivu", "ama", "late", now), [])


class OpenApi(unittest.TestCase):
    """LynkSupport API: a business's own app, with its own key, on that business's desk only."""
    def setUp(self):
        from tests.test_api_routes import Base
        self.b = b = Base(); b.setUp(); self.p = b.p; self.k = b.p.own_help
        for m, who in (("m1", "ama"), ("m2", "kofi")): self.p.billing.set_plan(m, "lynksupport", "max"); self.p.shared.set_role(m, who, "owner", "platform"); self.k.start(m, who, who.title(), ["en"], "Help", "Shop", 0, 1_800_000_000)
    def test_a_ticket_from_the_business_s_website(self):
        b = self.b; r = b.ok("support:tickets.write", "POST", body={"customer": "web-81", "text": "My card 4111 1111 1111 1111 was charged twice, call +250788000111", "ref": "form-1"}); self.assertRegex(r["id"], "^LOCASE-")
        self.assertEqual(b.ok("support:tickets.write", "POST", body={"customer": "web-81", "text": "again", "ref": "form-1"})["id"], r["id"]); t = self.k.of("m1").tickets[0]; self.assertEqual((t["way"], t["helper"], t["name"]), ("api", "ama", "web-81"))
        self.k.do("m1", "ama", "note", t["id"], "Secret note"); self.k.say("m1", "ama", t["id"], "Sent back today", 9)
        one = b.ok("support:tickets.read", tail=f"/{r['id']}?with=messages"); self.assertEqual([m["by"] for m in one["messages"]], ["customer", "business"]); self.assertTrue(one["with_person"] and one["in_time"])
        for w in ("4111 1111", "+250788000111", "Secret note", "Ama", "ama"): self.assertNotIn(w, json.dumps(one))
        self.k.do("m1", "ama", "solve", t["id"]); again = b.ok("support:tickets.write", "PATCH", f"/{r['id']}", {"text": "Still not back", "note": "Seen by the shop too"}); self.assertEqual(again["state"], "with_helper"); self.assertEqual([m["from"] for m in t["messages"]][-2:], ["note", "customer"])
    def test_another_business_another_plan_and_what_is_wrong(self):
        b = self.b; x = b.ok("support:tickets.write", "POST", body={"customer": "c", "text": "Hello"})
        self.assertEqual([t["id"] for t in self.k.app_tickets("m2")], []); self.assertEqual(b.ask("support:tickets.read", tail="/LOCASE-0000-0000-0000")[0], 404)
        for bad in ({"customer": "c", "text": " "}, {"customer": "c", "text": "Hi", "kind": "No such kind"}): self.assertEqual(b.ask("support:tickets.write", "POST", body=bad)[0], 422, bad)
        chat = self.k.ask("m1", "jean", "Jean", "In the chat", "en"); ref = self.k.of("m1").find(chat["id"])["ref"]; self.assertIsNone(b.ok("support:tickets.read", tail=f"/{ref}")["customer"]); self.assertEqual(b.ask("support:tickets.write", "PATCH", f"/{ref}", {"text": "I am Jean"})[0], 422)
        self.p.billing.set_plan("m1", "lynksupport", "pro"); self.assertNotEqual(b.ask("support:tickets.write", "POST", body={"customer": "c", "text": "Hello"})[0], 200); self.assertEqual(b.ok("support:tickets.read")["records"][-1]["id"], x["id"])
    def test_help_articles_from_outside(self):
        b = self.b; a = b.ok("support:articles.write", "POST", body={"title": {"en": "Returns"}, "text": {"en": "Within 14 days"}, "live": True}); self.assertEqual(self.k.search("m1", "returns please", "en")[0]["id"], a["id"])
        c = b.ok("support:articles.write", "PATCH", f"/{a['id']}", {"title": {"fr": "Retours"}, "live": False}); self.assertEqual((c["title"], c["live"]), ({"en": "Returns", "fr": "Retours"}, False)); self.assertEqual(self.k.search("m1", "returns", "en"), [])
        self.assertEqual(b.ask("support:articles.write", "PATCH", f"/{a['id']}", {"title": {"en": " "}})[0], 422); self.assertEqual(b.ask("support:articles.write", "PATCH", "/p99", {"live": True})[0], 404)


class HelpPageWords(unittest.TestCase):
    """The customers' help page carries every word its own part names, in every language: a missing one would show as a code word
    (found by pressing every button, 30 December 2026)."""
    def test_every_word_the_page_part_names_is_carried(self):
        import json, re, sys
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        sys.path.insert(0, os.path.join(root, "web", "emulators"))
        import build_data
        with open(os.path.join(root, "ts", "src", "ownpageview.ts"), encoding="utf-8") as f:
            named = set(re.findall(r'"([a-z]{2,5}_[a-z0-9_]+)"', f.read()))
        with open(os.path.join(root, "web", "emulators", "support-own", "strings.en.json"), encoding="utf-8") as f:
            words = {k for k in named if k in json.load(open(f.name, encoding="utf-8"))}
        words |= {"olb_files", "ohz_ask", "ohz_only", "ohz_yes"}                       # the pieces it draws from two other parts
        for lang, pack in build_data.language_packs("help-page").items():
            self.assertEqual(sorted(words - set(pack["texts"])), [], lang)


if __name__ == "__main__":
    unittest.main()
