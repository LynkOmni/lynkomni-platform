"""Your look in the cloud (SUPPORT): services/own_look.py on core/own_look.py, the same engine as the app's (contract/vectors/own-look.v1.json,
replayed by ts/test/ownlook_vectors.test.ts)."""
import copy, json, unittest
from core import own_look as O
from services.platform import Platform
from tools import own_look_vectors as V
from tools.own_help_vectors import MON as M

MON, DAY = M * 60, 86400                                # Tuesday 5 January 2027, 09:00 UTC, in seconds


class OwnLookTest(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.k, self.h = self.p.own_look, self.p.own_help; self.p.shared.set_role("kivu", "ama", "owner", "platform"); self.h.start("kivu", "ama", "Ama", ["en"], "Help", "Shop", 0, MON); self.plan("max")
    def plan(self, tier): self.h.tier = lambda business: tier
    def now(self, brand="main"): return copy.deepcopy(self.k.of("kivu", MON).now[brand])
    def save(self, at=MON, brand="main", **x):
        w = self.now(brand); w["look"].update(x.pop("look", {})); w["more"].update(x); return self.k.save("kivu", "ama", w, at)
    def page(self, page="/", at=MON, **x): return self.k.page("kivu", page=page, now=at, **x)
    def test_a_ticket_email_is_in_the_business_own_name_and_look_by_plan(self):
        from core import emails as E
        from services import emails as S
        door = S.SandboxEmailDoor(); desk = S.EmailDesk(door, lambda person: {"to": f"{person}@example.com"}, about=self.h.letter); self.p.notifier.sender = desk
        def mail(kind, tier, **x):
            self.plan(tier); self.save(**x) if x else None; self.h.about[("jean", kind)] = ("kivu", r["id"]); self.assertEqual(desk.send("jean", kind, "en"), "sent"); m = door.sent[-1][1]
            return m, next(p for p in m.walk() if p.get_content_type() == "text/html").get_content()
        r = self.h.ask("kivu", "jean", "Jean", "My secret parcel is lost", "en", brand="main", now=MON); self.assertTrue(r["ok"], r)
        self.assertEqual([m["Subject"] for _, m in door.sent], ["We have your request"]); first = door.sent[0][1]; name = self.now()["look"]["name"]
        self.assertIn(f"{name} via LynkOmni", str(first["From"])); self.assertNotIn("secret parcel", first.as_string()); self.assertIn("never", first.get_body(("plain",)).get_content().lower())
        self.assertNotIn('class="own"', mail("own_help_received", "free")[1])
        w = mail("own_help_answered", "plus", look={"colour": "#ffee00", "powered": False}, words={**self.now()["more"]["words"], "solved": {"en": "Karibu again soon"}})
        self.assertEqual(w[0]["Subject"], f"{name} answered your request"); self.assertIn('class="own"', w[1]); self.assertNotIn("All rights reserved", w[1]); self.assertNotIn("cid:mark", w[1])
        self.assertIn("Karibu again soon", mail("own_help_solved", "plus")[1]); self.assertEqual(desk.send("jean", "own_help_solved", "en"), "sent")
        self.assertEqual(E.compose("own_help_answered", "en", 2026, business="N" * 50)["Subject"], "N" * 29 + "… answered your request")
        self.assertEqual(self.h.letter("eve", "own_help_answered", "en"), {})
    def test_a_look_kept_under_a_name_dresses_another_brand_and_never_takes_its_words(self):
        self.plan("max"); b = self.k.change("kivu", "ama", "add_brand", "main", "Hill", now=MON)["id"]; w = self.now(); w["look"].update(colour="#B45309"); w["more"].update(layout=3, words={"waiting": {"en": "Soon"}}); w["more"]["dark"]["main"] = "#1D4ED8"
        r = self.k.keep_look("kivu", "ama", w, "Winter", MON); self.assertTrue(r["ok"]); self.assertEqual(self.k.keep_look("kivu", "ama", w, "winter ", MON)["why"], "same"); self.assertNotIn("Soon", str(self.k.of("kivu").own))
        self.assertTrue(self.k.change("kivu", "ama", "use_look", r["id"], b, now=MON)); x = self.now(b); self.assertEqual((x["look"]["name"], x["look"]["colour"], x["more"]["layout"], x["more"]["words"]), ("Hill", "#B45309", 3, {}))
        page = self.k.page("kivu", b, now=MON); self.assertNotEqual(page["colours"]["dark"]["main"], page["colours"]["light"]["main"])
        self.plan("pro"); self.assertFalse(self.k.change("kivu", "ama", "use_look", r["id"], b, now=MON)); self.assertTrue(self.k.change("kivu", "ama", "use_look", r["id"], "main", now=MON))        # Pro: only the brand it was made for
        self.plan("plus"); self.assertEqual(self.k.keep_look("kivu", "ama", self.now(), "More", MON)["why"], "plan")
    def test_another_foot_for_some_pages_on_max(self):
        self.plan("max"); w = self.now(); w["more"]["footer"]["contact"] = "+250 788 000 000"; w["more"]["feet"] = [{"page": "/shop*", "preset": 1}]; self.assertEqual(self.k.save("kivu", "ama", w, MON), [])
        parts = lambda page: [x["part"] for x in self.page(page)["foot"]]; self.assertIn("contact", parts("/shop/hats")); self.assertNotIn("contact", parts("/prices")); w["more"]["footer"]["contact"] = ""; self.assertEqual([x["why"] for x in self.k.save("kivu", "ama", w, MON)], ["foot"])
    def test_a_picture_on_the_button_comes_with_pro_and_leaves_with_it(self):
        self.plan("plus")
        with self.assertRaises(PermissionError): self.k.set_logo("kivu", "ama", "main", b"x", now=MON, icon="icon")
        self.assertIsNone(self.page()["icon"])
    def test_emails_from_the_business_own_address_only_while_its_records_are_found(self):
        from services import emails as S
        from core.own_look import P
        import os
        growth = open(os.path.join(os.path.dirname(__file__), "..", "catalog", "growth.v1.json"), encoding="utf-8").read(); self.assertTrue(all(f'"{x}"' in growth for x in P["mail"]["free_mail"]))
        door = S.SandboxEmailDoor(); desk = S.EmailDesk(door, lambda person: {"to": "jean@example.com"}, about=self.h.letter); self.p.notifier.sender = desk; self.k.mail = door
        self.plan("plus"); self.assertEqual(self.k.ask_mail("kivu", "ama", "main", "help@kivu.example")["why"], "plan"); self.plan("pro"); self.assertEqual(self.k.ask_mail("kivu", "ama", "main", "kivu@gmail.com")["why"], "address")
        r = self.k.ask_mail("kivu", "ama", "main", "Help@Kivu.example", MON); self.assertEqual((r["ok"], r["on"], len(r["records"])), (True, False, 3)); self.assertFalse(self.k.check_mail("kivu", "ama", now=MON))
        self.h.ask("kivu", "jean", "Jean", "Hello", "en", now=MON); last = lambda: str(door.sent[-1][1]["From"]); self.assertIn("via LynkOmni", last())
        door.found["kivu.example"] = {"spf": True, "dkim_bits": 2048, "dmarc": "reject"}; self.assertTrue(self.k.check_mail("kivu", "ama", now=MON))
        desk.send("jean", "own_help_received", "en"); self.assertIn("<help@kivu.example>", last()); self.assertNotIn("via", last()); self.assertTrue(door.sent[-1][1]["Reply-To"].startswith("reply+"))   # a reply joins the ticket whether or not the business forwards its own address (services/own_help_mail.py)
        door.found["kivu.example"]["spf"] = False; desk.send("jean", "own_help_received", "en"); self.assertIn("via LynkOmni", last())                      # a record is gone: the email still goes
        door.found["kivu.example"]["spf"] = True; self.plan("plus"); desk.send("jean", "own_help_received", "en"); self.assertIn("via LynkOmni", last())
    def test_another_person_reads_new_words_before_customers_do(self):
        self.plan("max"); self.h.do("kivu", "ama", "add_person", {"id": "lea", "name": "Lea", "role": "lead", "teams": ["t1"], "langs": ["en"]}, now=MON); self.assertTrue(self.k.set_second("kivu", "ama", True, MON))
        with self.assertRaises(PermissionError): self.k.set_second("kivu", "lea", False, MON)
        w = self.now(); w["look"]["colour"] = "#B45309"; self.assertEqual(self.k.save("kivu", "lea", w, MON), []); self.assertEqual(self.now()["look"]["colour"], "#B45309")          # colours alone need nobody
        w["more"]["words"] = {"solved": {"en": "All done"}}; self.assertEqual(self.k.save("kivu", "lea", w, MON), []); self.assertEqual(self.now()["more"]["words"], {}); self.assertEqual(self.k.waiting("kivu", "ama", MON)["main"]["by"], "lea")
        self.assertFalse(self.k.agree("kivu", "lea", "main", True, MON)); self.assertTrue(self.k.agree("kivu", "ama", "main", True, MON)); self.assertEqual(self.page()["words"]["solved"], "All done")
        w["more"]["words"] = {"solved": {"en": "Bye"}}; self.assertTrue(self.k.plan("kivu", "lea", w, MON + 86400, MON)["waits"]); self.assertEqual(self.k.of("kivu").planned, []); self.assertTrue(self.k.agree("kivu", "ama", "main", True, MON)); self.assertEqual(len(self.k.of("kivu").planned), 1); self.assertEqual(self.page()["words"]["solved"], "All done")
    def test_a_customer_hears_once_until_they_write_again(self):
        told = lambda: [k for _, _, k, _ in self.p.notifier.sender.sent if k.startswith("own_help_") and k != "own_help_given"]
        r = self.h.ask("kivu", "jean", "Jean", "Hello", "en", brand="main", now=MON)
        for n in range(3): self.assertTrue(self.h.say("kivu", "ama", r["id"], f"line {n}", 99, now=MON + n)["ok"])
        self.assertEqual(told(), ["own_help_received", "own_help_answered"])
        self.assertNotIn("line 1", str(self.p.notifier.lines))

    def test_the_shared_examples_are_fresh(self):
        with open(V.OUT, encoding="utf-8") as f: self.assertEqual(f.read(), V.text(), "run python3 tools/own_look_vectors.py")

    def test_what_is_saved_is_what_a_customer_sees_also_after_a_new_start_and_can_be_undone(self):
        self.assertEqual(self.save(look={"name": "Kivu Fresh", "colour": "#FFEE00", "welcome": {"en": "Hello", "fr": "Bonjour"}}, footer={**O.new_more()["footer"], "preset": 5, "contact": "help@kivu.example"}), []); self.k.looks.clear(); x = self.page(lang="fr", hours="9 to 6")
        self.assertEqual((x["title"], x["welcome"], x["behind"], x["not_a_person"], x["open"]), ("Kivu Fresh", "Bonjour", "Kivu Fresh", True, True)); self.assertEqual([f["part"] for f in x["foot"]], ["name", "contact", "hours"]); self.assertNotEqual(x["colours"]["light"]["main"]["fill"], "#FFEE00")          # too light to read: moved
        log = json.dumps([e["payload"] for e in self.p.c.store.of("_own_help", "own_help.step")]); [self.assertNotIn(w, log) for w in ("Kivu Fresh", "Bonjour", "kivu.example")]; self.assertTrue(self.k.change("kivu", "ama", "undo", "main", now=MON)); self.assertEqual(self.page()["title"], "Help")

    def test_only_who_sets_the_desk_up_changes_it_and_nothing_an_app_sends_is_trusted(self):
        self.h.do("kivu", "ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}, now=MON); w = self.now()
        for by in ("ben", "kofi"):
            with self.assertRaises(PermissionError): self.k.save("kivu", by, w, MON)
        for bad in ({}, None, {"look": {}, "more": {}}, {**w, "look": {**w["look"], "powered": 1}}, {**w, "look": {**w["look"], "name": "x" * 81}}, {**w, "more": {**w["more"], "ready": -1}}, {**w, "more": {**w["more"], "ready": True}}, {**w, "more": {**w["more"], "code": "other"}}, {**w, "more": {**w["more"], "words": {"spam": {}}}}, {**w, "look": {**w["look"], "name": "a\x00b"}}):
            with self.assertRaises(ValueError): self.k.save("kivu", "ama", bad, MON)
        with self.assertRaises(KeyError): self.k.save("kivu", "ama", {**w, "look": {**w["look"], "brand": "b7"}}, MON)
        self.assertNotIn("extra", O.whole({**w, "extra": 1, "look": {**w["look"], "extra": 1}})["look"]); self.assertEqual([b["why"] for b in self.save(look={"name": "LynkSupport"})], ["name_taken"]); self.k.proven = lambda b: ("Equity Bank",); self.assertEqual([b["why"] for b in self.save(look={"name": "EQU1TY BANK"})], ["name_taken"]); self.assertEqual(self.k.change("kivu", "ama", "add_brand", "main", "Equity bank", now=MON)["why"], "name_taken")

    def test_a_planned_look_comes_on_its_day_and_a_lower_plan_keeps_the_old_one(self):
        w = self.now(); w["look"]["name"] = "Summer"; w["more"]["second"] = "#1D4ED8"; self.assertTrue(self.k.plan("kivu", "ama", w, MON + DAY, MON)["ok"]); self.k.looks.clear(); self.assertEqual(self.k.tick("kivu", MON + DAY - 60), []); self.assertEqual(self.k.tick("kivu", MON + DAY), ["main"]); self.assertEqual(self.page()["title"], "Summer")
        self.plan("free"); x = self.page(at=MON + 2 * DAY); self.assertEqual((x["title"], x["powered"]), ("Summer", True)); self.assertEqual(self.k.of("kivu").now["main"]["more"]["second"], ""); self.k.looks.clear(); self.plan("pro"); self.page(at=MON + 3 * DAY); self.assertEqual(self.k.of("kivu").now["main"]["more"]["second"], "#1D4ED8")

    def test_a_welcome_for_its_page_and_two_versions_counted_once_for_each_visitor(self):
        g = {"id": "g1", "page": "/prices", "who": "", "lang": "", "open": "", "days": [], "words": {"en": "Need a price?"}, "second": {"en": "Ask us"}}; self.assertEqual(self.save(look={"welcome": {"en": "Hello"}}, greets=[g, {**g, "id": "g2", "page": "", "who": "back", "words": {"en": "Again!"}, "second": {}}]), [])
        self.assertEqual(self.page("/about")["welcome"], "Hello"); seen = {v: self.page("/prices?x=1", visitor=v) for v in ("v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8")}; self.page("/prices", visitor="v1"); self.k.looks.clear(); self.page("/prices", visitor="v2"); self.assertEqual({x["welcome"] for x in seen.values()}, {"Need a price?", "Ask us"})
        t = self.k.of("kivu").trial("main", "g1"); self.assertEqual(t["a"]["saw"] + t["b"]["saw"], 8); r = self.k.ask("kivu", "jean", "Jean", "How much?", "en", visitor="v1", greet=seen["v1"]["greet"], now=MON); self.assertTrue(r["ok"]); t = self.k.of("kivu").trial("main", "g1"); self.assertEqual((t["a"]["asked"] + t["b"]["asked"], t[seen["v1"]["greet"]["version"]]["asked"]), (1, 1))
        self.assertEqual(self.page("/about", customer="jean")["welcome"], "Again!"); self.assertEqual(self.page("/about", customer="kofi")["welcome"], "Hello"); self.assertNotIn("v1", json.dumps([list(x) for x in self.p.c.store.db.execute("select mark from own_look_met")]))

    def test_the_questions_before_the_chat_are_checked_here_and_only_helpers_read_the_answers(self):
        self.assertEqual(self.save(questions=[{"id": "q1", "ask": {"en": "Order number?"}, "kind": "number", "choices": [], "must": True}]), []); ask = lambda said: self.k.ask("kivu", "jean", "Jean", "Late", "en", said=said, now=MON); self.assertEqual(ask({})["bad"], ["q1"]); self.assertEqual(ask({"q1": "abc"})["bad"], ["q1"]); self.assertEqual(self.h.of("kivu").tickets, [])
        t = ask({"q1": "2101", "zz": "x"})["id"]; self.assertEqual([m["text"] for m in self.h.of("kivu").find(t)["messages"] if m["from"] == "note"], ["Order number? 2101"]); self.assertNotIn("2101", json.dumps(self.h.seen_by_customer("kivu", "jean")))

    def test_brands_never_mix_and_the_data_goes_with_the_business(self):
        self.save(look={"name": "Sea", "welcome": {"en": "Sea hello"}}); b = self.k.change("kivu", "ama", "add_brand", "main", "Hill", now=MON)["id"]; self.assertEqual(self.save(brand=b, look={"welcome": {"en": "Hill hello"}}), []); self.assertNotIn("Sea hello", json.dumps(self.page(brand=b))); self.assertIsNone(self.page(brand="b9"))
        self.assertEqual({w["look"]["name"] for w in self.h.take_data("kivu", "ama", MON)["look"]}, {"Sea", "Hill"}); self.assertIsNone(self.k.page("nobody"))

    def test_each_brand_has_its_own_public_address_and_nothing_else_answers(self):
        self.assertIsNone(self.k.address("kivu")); self.p.business.db.execute("insert into biz(lynkoid, name, username) values('kivu','Kivu','kivu.fresh'),('shut','Shut','shut')"); b = self.k.change("kivu", "ama", "add_brand", "main", "Hill", now=MON)["id"]; home = "https://shop.lynkomni.com/kivu.fresh/help"
        self.assertEqual((self.k.address("kivu"), self.k.address("kivu", b), self.k.address("kivu", "b9")), (home, f"{home}/{b}", None)); self.assertEqual(self.k.answer("/kivu.fresh/help"), {"status": 200, "business": "kivu", "brand": "main"}); self.assertEqual(self.k.answer(f"/kivu.fresh/help/{b}?from=code")["brand"], b)
        for other in ("/Kivu.Fresh/help", "/kivu.fresh/help/", "/@kivu.fresh/HELP", "/kivu.fresh/help/main"): self.assertEqual(self.k.answer(other), {"status": 301, "to": home})
        for no in ("/shut/help", "/nobody/help", "/kivu.fresh/help/b9", "/kivu.fresh/help/x/y", "/help", "/", "", "/kivu.fresh/chat"): self.assertEqual(self.k.answer(no), {"status": 404}, no)
        self.k.change("kivu", "ama", "remove_brand", b, now=MON); self.assertEqual(self.k.answer(f"/kivu.fresh/help/{b}"), {"status": 404}); self.assertEqual(self.page()["address"], home)

    def test_a_business_s_own_address_counts_only_while_its_record_is_found_and_the_plan_has_it(self):
        self.p.business.db.execute("insert into biz(lynkoid, name, username) values('kivu','Kivu','kivu.fresh')"); b = self.k.change("kivu", "ama", "add_brand", "main", "Hill", now=MON)["id"]; ours = "https://shop.lynkomni.com/kivu.fresh/help"; ask = lambda text, brand="main": self.k.ask_site("kivu", "ama", brand, text, MON); book = {}
        for bad in ("", "help", "lynkomni.com", "help.lynkomni.example", "https://kivu.example", "10.0.0.1", "a b.example", None): self.assertEqual(ask(bad)["why"], "host", bad)
        r = ask("Help.Kivu.Example "); self.assertEqual((r["host"], r["on"], r["record"]["name"]), ("help.kivu.example", False, "_lynkomni-help.help.kivu.example")); self.assertFalse(self.k.check_site("kivu", "ama", "main", MON)); self.k.records = lambda name: book.get(name, []); self.assertFalse(self.k.check_site("kivu", "ama", "main", MON)); self.assertEqual(self.k.address("kivu"), ours)
        self.assertEqual(ask("help.kivu.example")["record"], r["record"]); self.assertEqual(ask("help.kivu.example", b)["why"], "taken"); book[r["record"]["name"]] = ["other", r["record"]["value"]]; self.assertTrue(self.k.check_site("kivu", "ama", "main", MON))
        self.assertEqual((self.k.address("kivu"), self.page()["address"], self.k.address("kivu", b)), ("https://help.kivu.example/", "https://help.kivu.example/", f"{ours}/{b}")); self.assertEqual(self.k.answer("/", "help.kivu.example"), {"status": 200, "business": "kivu", "brand": "main"}); self.assertEqual(self.k.answer("/kivu.fresh/help"), {"status": 301, "to": "https://help.kivu.example/"})
        self.plan("pro"); x = self.h.do("kivu", "ama", "add_article", {"title": {"en": "Late"}, "text": {"en": "| Where | Days |\n|---|---|\n| City | 2 |"}, "live": True}, now=MON)["id"]; self.assertTrue(self.h.do("kivu", "ama", "set_olds", x, ["https://old.example/hc/1-late"], now=MON)["ok"]); at = f"https://shop.lynkomni.com/kivu.fresh/help/articles/{x}"
        self.assertEqual(self.k.answer("/HC/1-late/?from=mail", "help.kivu.example"), {"status": 301, "to": at}); self.assertEqual(self.k.answer("/hc/1-late")["status"], 404); self.assertEqual(self.h.page_article("kivu", x, "en")["about"], "Where Days City 2")         # an old address leads to its article, only on the business's own
        self.assertEqual((self.h.article_seen("kivu", x, None, MON), self.h.article_helped("kivu", x, False, None, MON), self.h.article_seen("kivu", "p99", None, MON)), (True, True, False)); self.plan("max"); a = self.h.of("kivu")._in(self.h.of("kivu").articles, x); self.assertEqual((a["opens"], a["no"]), (1, 1))
        self.assertEqual(self.k.answer("/x", "help.kivu.example")["status"], 404); self.assertEqual(self.k.answer("/", "other.example")["status"], 404)
        self.p.shared.set_role("shut", "eve", "owner", "platform"); self.h.start("shut", "eve", "Eve", ["en"], "Help", "Shop", 0, MON); self.assertEqual(self.k.ask_site("shut", "eve", "main", "help.kivu.example", MON)["why"], "taken")
        self.plan("pro"); self.assertEqual(ask("hill.example", b), {"ok": False, "why": "limit", "limit": 1}); self.plan("free"); self.assertEqual((self.k.address("kivu"), ask("x.example")["why"]), (ours, "plan")); self.assertEqual(self.k.answer("/", "help.kivu.example")["status"], 404); self.plan("max"); self.assertEqual(self.k.address("kivu"), "https://help.kivu.example/")
        book.clear(); self.k.tick("kivu", MON + 3600); self.assertEqual(self.k.address("kivu"), "https://help.kivu.example/"); self.k.tick("kivu", MON + 2 * DAY); self.assertEqual(self.k.address("kivu"), ours); self.assertTrue(self.k.drop_site("kivu", "ama", "main", MON)); self.assertIsNone(self.k.site("kivu", "ama", "main", MON))
        self.h.do("kivu", "ama", "add_person", {"id": "ben", "name": "Ben", "role": "helper", "teams": ["t1"], "langs": ["en"]}, now=MON)
        for f in (lambda: self.k.ask_site("kivu", "ben", "main", "a.example", MON), lambda: self.k.check_site("kivu", "ben", "main", MON), lambda: self.k.drop_site("kivu", "ben", "main", MON)): self.assertRaises(PermissionError, f)
        self.assertNotIn("kivu.example", json.dumps([e["payload"] for e in self.p.c.store.of("_own_help", "own_help.step")]))

    def test_several_forms_each_with_its_own_questions_and_the_helpers_read_which_one(self):
        q = {"id": "q1", "ask": {"en": "Which day?"}, "kind": "text", "choices": [], "must": True, "form": "f1"}
        self.assertEqual(self.save(forms=[{"id": "f1", "name": {"en": "Send it back"}}, {"id": "f2", "name": {"en": "Other"}}], questions=[q]), []); self.assertEqual([f["name"] for f in self.page()["forms"]], ["Send it back", "Other"])
        ask = lambda **said: self.k.ask("kivu", "jean", "Jean", "It is broken", "en", said=said, now=MON); self.assertEqual(ask()["bad"], ["_form"]); self.assertEqual(ask(_form="f9")["bad"], ["_form"]); self.assertEqual(ask(_form="f1")["bad"], ["q1"])
        r = ask(_form="f1", q1="Monday"); self.assertTrue(r["ok"]); notes = [m["text"] for m in self.k.desks._desk("kivu").find(r["id"])["messages"] if m["from"] == "note"]; self.assertEqual(notes, ["Send it back\nWhich day? Monday"])
        self.plan("plus"); self.assertEqual((self.page()["forms"], self.page()["questions"]), ([], []))

    def test_pictures_in_the_foot_and_own_signs_reach_the_customers_by_plan(self):
        from tools import picture_samples as PS
        f = self.now()["more"]["footer"]; f["shows"] = ["Fair trade"]; self.assertEqual(self.save(footer=f, rating={"style": "own", "ask": {}, "marks": {"en": "Bad\nOkay\nGood"}}), [])
        self.assertEqual([(x["text"], x["stars"]) for x in self.page()["marks"]], [("Bad", 1), ("Okay", 3), ("Good", 5)]); self.assertEqual(self.page()["foot_pictures"], [])
        import io; b = io.BytesIO(); PS.logo().save(b, "PNG"); self.k.set_logo("kivu", "ama", "main", b.getvalue(), now=MON, icon="foot1")
        self.assertEqual([x["shows"] for x in self.page()["foot_pictures"]], ["Fair trade"])
        self.assertRaises(ValueError, self.k.set_logo, "kivu", "ama", "main", b"x", False, MON, "foot4")
        self.plan("plus"); self.assertEqual(self.page()["foot_pictures"], []); self.assertEqual(self.page()["marks"], []); self.assertRaises(PermissionError, self.k.set_logo, "kivu", "ama", "main", b"x", False, MON, "foot1")

    def test_the_parts_come_in_the_business_own_order_from_pro_and_never_twice(self):
        self.assertEqual(self.save(order=["tickets", "search", "ask"]), []); self.assertEqual(self.page()["layout"]["order"], ["tickets", "search", "ask"])
        self.save(order=["tickets", "tickets", "ask"]); self.assertEqual(self.page()["layout"]["order"], O.P["layouts"][0]["order"])
        self.save(order=["ask", "tickets", "search"]); self.plan("plus"); self.assertEqual(self.page()["layout"]["order"], O.P["layouts"][0]["order"])


if __name__ == "__main__":
    unittest.main()
