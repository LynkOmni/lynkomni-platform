"""LynkChat's contact centre in the cloud, its API and its two automations (build section 11). Every expected figure is worked by hand beside it."""
import json, unittest

from core import bizcal, inbox as I
from services.platform import Platform
from services import contact_centre as C
from tools import inbox_vectors

M = 29_600_640                                                           # Monday 13 April 2026, 00:00 UTC, in minutes: 29_600_640 / 1440 = 20_556 days
T = M * 60


class Centre(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.k = self.p.contact; self.b = self.k.of("m1")
        self.b.add_agent("lea", "Lea", "lead", ["help"]); self.b.add_agent("ama", "Ama", groups=["help"]); self.b.add_agent("ola", "Ola", "observer")
    def events(self, *t): return [e["payload"] for e in self.p.c.store.of("m1", *t)]
    def ask(self, text="Where is my order?", at=T, **k): return self.k.receive("m1", k.pop("channel", "email"), k.pop("customer", "LOCST-1"), text, now=at, **k)["conv"]

    def test_the_two_engines_tell_the_same_stories(self):
        kept = json.load(open(inbox_vectors.OUT, encoding="utf-8")); s = [[x[0], x[1], {"ok": True} if x[0] == "add_agent" else x[2]] for x in inbox_vectors.story(0, 150)]
        self.assertEqual(json.loads(json.dumps(s)), kept["stories"][0])

    def test_business_minutes(self):
        cal = {"id": "o", "offset": 120, "days": [1, 2, 3, 4, 5], "open": 480, "close": 1020, "holidays": ["2026-04-15"]}
        self.assertEqual(bizcal.minutes(cal, M, M + 1440), 540)                       # 08:00 to 17:00 is 9 hours
        self.assertEqual(bizcal.minutes(cal, M + 15 * 60, M + 1440 + 7 * 60), 60)      # 17:00 local is 15:00 UTC: nothing left that day, and 06:00 to 07:00 UTC the next
        self.assertEqual(bizcal.add(cal, M, 60), M + 7 * 60)                           # opens 06:00 UTC, one hour on
        self.assertEqual(bizcal.problems(cal), []); self.assertEqual(bizcal.problems({**cal, "days": [], "close": 100, "holidays": ["14 April"]}), ["days", "hours", "holidays"])

    def test_words_never_reach_an_event(self):
        c = self.ask("My card is 4111 1111 1111 1111 and I am at jane@example.com"); self.k.answer("m1", c, "ama", "Thank you, Jane", now=T + 60)
        self.k.answer("m1", c, "ama", "She called before", kind="note", now=T + 120)
        ev = self.events("ConversationOpened", "MessagePosted", "ConversationClosed"); self.assertEqual(len(ev), 3)           # opened, her message, the answer; a note is no event
        for w in ("4111", "Jane", "jane", "called", "LOCST"): self.assertNotIn(w, json.dumps(ev))
        self.assertEqual([x["masked"] for x in ev[1:]], [True, False]); seen = self.k.shown("m1", self.b.convs[c], T + 180, words=True)["messages"]
        self.assertEqual([x["by"] for x in seen], ["customer", "business"]); self.assertNotIn("@", seen[0]["text"]); self.assertNotIn("4111", seen[0]["text"])

    def test_the_same_message_twice_is_one(self):
        a = self.k.receive("m1", "email", "LOCST-1", "Hello", ref="mail-1", now=T); b = self.k.receive("m1", "email", "LOCST-1", "Hello", ref="mail-1", now=T + 60)
        self.assertEqual((a["id"], a["conv"]), (b["id"], b["conv"])); self.assertEqual((len(self.b.convs), len(self.events("MessagePosted"))), (1, 1))

    def test_a_closed_conversation_opens_a_new_one_that_names_it(self):
        c = self.ask(); self.k.move("m1", c, "ama", state="solved", now=T + 60); self.k.move("m1", c, "ama", state="closed", now=T + 120)
        r = self.k.receive("m1", "email", "LOCST-1", "Still broken", conv=c, now=T + 180); self.assertNotEqual(r["conv"], c); self.assertEqual(self.b.convs[r["conv"]]["follows"], c)
        self.assertEqual((len(self.events("ConversationOpened")), len(self.events("ConversationClosed"))), (2, 1))

    def test_the_everyday_steps_and_a_corrected_message_is_told_by_its_fingerprint_only(self):
        c = self.ask(); d = lambda *a, **k: self.k.desk("m1", c, "ama", *a, **k); self.assertTrue(d("give", "ama", now=T + 60)["ok"]); self.assertTrue(d("urgent", "urgent", now=T + 60)["ok"]); self.assertTrue(d("label", "Late parcel", now=T + 60)["ok"])
        x = self.b.convs[c]; self.assertEqual((x["assignee"], x["priority"], x["tags"][-1]), ("ama", "urgent", "Late parcel")); a = self.k.answer("m1", c, "ama", "It leaves tomorow", confirm=True, now=T + 120)["id"]
        self.assertTrue(d("correct", "It leaves tomorrow", msg=a, now=T + 180)["ok"]); self.assertEqual(len(self.events("MessageEdited")), 1); self.assertNotIn("tomorrow", str(self.events("MessageEdited")))
        self.assertTrue(d("take_back", msg=a, now=T + 240)["waits"]); self.assertEqual(self.b.by_msg[a]["text"], ""); self.assertEqual(len(self.b.unanswered(c)), 1); self.assertEqual(self.k.desk("m1", c, "stranger", "give", "ama")["why"], "agent")

    def test_two_chats_of_one_customer_become_one_and_a_lead_hides_a_part_for_good(self):
        a = self.k.receive("m1", "chat", "LOCST-9", "Where is my parcel?", now=T)["conv"]; b = self.k.receive("m1", "email", "LOCST-9", "My passport is X123", now=T + 60)["conv"]; other = self.k.receive("m1", "chat", "LOCST-8", "Hello", now=T)["conv"]
        d = lambda c, *x, by="ama", **k: self.k.desk("m1", c, by, *x, **k); self.assertEqual(d(a, "join", other, now=T + 120)["why"], "customer"); self.assertTrue(d(a, "join", b, now=T + 120)["ok"]); self.assertEqual(len(self.b.of(a)), 2); self.assertEqual(self.b.convs[b]["state"], "closed")
        self.assertEqual(self.k.receive("m1", "email", "LOCST-9", "Hello again", conv=b, now=T + 180)["conv"], a, "what is written to the old one lands in the joined one")
        m = self.b.of(a)[1]["id"]; self.assertEqual(d(a, "hide", "X123", msg=m, why="identity", now=T + 240)["why"], "role"); lead = next(x["id"] for x in self.b.agents.values() if x["role"] in ("lead", "admin"))
        self.assertTrue(d(a, "hide", "X123", by=lead, msg=m, why="identity", now=T + 240)["ok"]); self.assertNotIn("X123", json.dumps([self.b.msgs, self.b.convs], default=str)); self.assertNotIn("X123", str(self.events("MessageEdited")))
        self.assertTrue(self.k.answer("m1", a, "ama", "", confirm=True, now=T + 300, files=[{"id": "f", "kind": "photo", "name": "a.jpg", "size": 9}], reply_to=m)["ok"]); self.assertEqual(self.b.of(a)[-1]["reply_to"], m)
        self.assertTrue(d(a, "list", {"name": "Parcels", "ask": {"words": "parcel"}})["ok"]); self.assertEqual((len(self.b.lists_for("ama")), len(self.b.lists_for(lead))), (1, 0))

    def test_a_colleague_named_in_a_note_is_told_and_saved_replies_have_an_owner(self):
        a = self.k.receive("m1", "chat", "LOCST-9", "Where is my parcel?", now=T)["conv"]; ids = [(x["id"], x["name"]) for x in self.b.agents.values()]; lead = next(x["id"] for x in self.b.agents.values() if x["role"] in ("lead", "admin")); other = next((i, n) for i, n in ids if i != "ama")
        r = self.k.answer("m1", a, "ama", f"@{other[1]} secret matter", kind="note", now=T + 60); self.assertEqual(r["named"], [other[0]]); x = [e for e in self.events("AlertSent") if e["kind"] == "chat_mention"]
        self.assertEqual((len(x), x[0]["ref"], x[0]["detail"]["to"]), (1, a, [other[0]])); self.assertNotIn("secret", str(x)); self.assertNotIn("named", self.k.answer("m1", a, "ama", f"@{other[1]}", confirm=True, now=T + 60), "an answer to the customer tells no colleague")
        d = lambda step, v, by="ama": self.k.desk("m1", None, by, step, v, now=T + 120); self.assertEqual(d("save_reply", {"title": "Late", "text": "On its way."})["why"], "role"); mine = d("save_reply", {"title": "Late", "text": "On its way.", "mine": True})["id"]; team = d("save_reply", {"title": "Hours", "text": "We open at 8."}, lead)["id"]
        self.assertTrue(d("save_reply", {"id": mine, "title": "Late", "text": "It left today.", "mine": True})["ok"]); self.assertEqual(d("save_reply", {"id": mine, "title": "x", "text": "x"}, lead)["why"], "saved_reply", "nobody changes another person's own reply"); self.assertEqual(d("drop_reply", team)["why"], "role")
        self.k.set_reminder("m1", lead, team); self.assertEqual(d("drop_reply", team, lead)["why"], "used"); self.assertTrue(d("drop_reply", mine)["ok"])

    def test_the_business_writes_first_only_to_who_wrote_before_and_names_its_own_states(self):
        go = lambda ch="chat", cu="LOCST-9", t="Your bread is ready": self.k.start("m1", "ama", ch, cu, t, now=T + 600)
        self.assertEqual(go()["why"], "unknown"); a = self.k.receive("m1", "chat", "LOCST-9", "Is it ready?", now=T)["conv"]; r = go(); self.assertEqual((r["why"], r["conv"]), ("has_chat", a)); lead = next(x["id"] for x in self.b.agents.values() if x["role"] in ("lead", "admin"))
        d = lambda step, v, by=lead: self.k.desk("m1", a, by, step, v, now=T + 60); self.assertEqual(d("state_add", {"name": "At the oven", "base": "on_hold"}, "ama")["why"], "role"); i = d("state_add", {"name": "At the oven", "base": "on_hold"})["id"]; self.assertTrue(d("state", i, "ama")["ok"]); self.assertEqual((self.b.convs[a]["state"], self.b.convs[a]["own"]), ("on_hold", i))
        was = self.b.convs[a]["calendar"]; self.assertTrue(d("hours", {"offset": 120, "days": [1, 2, 3, 4, 5], "open": 480, "close": 1080, "holidays": ["2027-01-01"]})["ok"]); self.assertEqual(self.b.convs[a]["calendar"], was); self.assertEqual(d("hours", {"offset": 0, "days": [], "open": 480, "close": 1080})["why"], "days")
        self.b.set_state(a, "solved", "ama", (T + 120) // 60); self.assertIsNone(self.b.convs[a]["own"]); self.assertEqual(go("email")["why"], "way"); r = go(); self.assertTrue(r["ok"]); e = self.events("ConversationOpened")[-1]; self.assertEqual((e["conversation_id"], e["opened_by"]), (r["conv"], "business")); self.assertNotIn("bread", str(e)); self.assertNotEqual(self.b.convs[r["conv"]]["calendar"], was)

    def test_an_app_never_speaks_over_a_person(self):
        c = self.ask(); self.assertEqual(self.k.answer("m1", c, C.APP, "It leaves today", now=T + 60)["answered"], 1); self.assertEqual(self.k.answer("m1", c, C.APP, "At noon", now=T + 120)["answered"], 0)
        self.k.answer("m1", c, "ama", "I am here now", confirm=True, now=T + 1200)
        with self.assertRaisesRegex(ValueError, "with_person"): self.k.answer("m1", c, C.APP, "Me again", now=T + 90000)
        self.assertTrue(self.k.answer("m1", c, C.APP, "Order found", kind="note", now=T + 90000)["ok"])

    def test_a_move_is_checked_whole_before_anything_changes(self):
        c = self.ask(); before = json.dumps(self.b.convs[c])
        for k in ({"tags": ["x"], "group": "help"}, {"tags": ["x"], "group": "none", "note": "n"}, {"tags": ["x"], "state": "closed"}, {"tags": ["x"], "state": "new"}):
            with self.assertRaises(ValueError): self.k.move("m1", c, C.APP, now=T + 60, **k)
            self.assertEqual(json.dumps(self.b.convs[c]), before)
        self.k.move("m1", c, C.APP, tags=["delivery"], group="help", note="Asks for a date", now=T + 60); self.assertEqual((self.b.convs[c]["tags"], self.b.convs[c]["handed"]), (["delivery"], "help"))

    def test_a_late_reply_is_told_once_for_each_line_it_crosses(self):
        c = self.ask(); tick = lambda m: self.p.flow.tick("minutely", ["m1"], now=T + m * 60); target = I.CC["targets"]["normal"]["first_reply"]; line = -(-target * I.SERVICE["sla"]["at_risk_bp"] // 10000)
        tick(line - 1); self.assertEqual(self.events("AlertSent"), []); tick(line); tick(line + 5); tick(target); self.assertEqual([x["kind"] for x in self.events("AlertSent")], ["chat_reply_due"])
        tick(target + 1); tick(target + 60); a = self.events("AlertSent"); self.assertEqual([x["kind"] for x in a], ["chat_reply_due", "chat_reply_late"]); self.assertEqual((a[1]["ref"], a[1]["detail"]["to"], a[1]["detail"]["minutes"]), (c, ["lea"], target + 1))
        self.assertNotIn("LOCST", json.dumps(a)); q = self.k.queues("m1", T + (target + 1) * 60); self.assertEqual([(x["id"], x["waiting"], x["missed"], x["longest_minutes"]) for x in q], [("standard", 1, 1, target + 1)])

    def test_a_quiet_customer_is_reminded_once_and_only_when_chosen(self):
        f = self.p.flow; saved = self.b.add_saved("Still there", "Do you still need help?", variants={"fr": "Avez-vous encore besoin d'aide ?"})["id"]; open_ = self.b.add_saved("Hello", "Hello {name}")["id"]
        c = self.ask(lang="fr"); self.k.answer("m1", c, "ama", "Which size?", now=T + 60); self.k.move("m1", c, "ama", state="pending", now=T + 60); hour = lambda h: f.tick("hourly", ["m1"], now=T + h * 3600)
        with self.assertRaises(PermissionError): self.k.set_reminder("m1", "ama", saved)
        with self.assertRaises(ValueError): self.k.set_reminder("m1", "lea", open_)
        self.k.set_reminder("m1", "lea", saved, 120); hour(3); self.assertEqual(len(self.b.of(c)), 2)                    # the automation is off until the owner switches it on
        f.set_on("m1", "chat-quiet-reminder"); hour(5); hour(9); hour(30); m = self.b.of(c); self.assertEqual((len(m), m[-1]["text"], m[-1]["author"], self.b.convs[c]["state"]), (3, "Avez-vous encore besoin d'aide ?", I.ASSISTANT, "pending"))
        self.k.receive("m1", "email", "LOCST-1", "Medium", conv=c, now=T + 31 * 3600); self.assertEqual(self.b.convs[c]["state"], "open")

    def test_a_status_comes_from_a_person_or_a_calendar_tool(self):
        self.k.status("m1", "ama", "online", now=T); c = self.ask(channel="chat"); self.assertEqual(self.b.convs[c]["offered"]["to"], "ama"); self.k.status("m1", "ama", "away", now=T); self.assertIsNone(self.b.convs[c]["offered"])
        with self.assertRaises(KeyError): self.k.status("m1", "nobody", "away", now=T)
        with self.assertRaisesRegex(ValueError, "custom"): self.k.status("m1", "ama", "away", "Lunch", now=T)
        self.assertEqual([x["id"] for x in self.k.people("m1", T)], ["lea", "ama"]); self.assertNotIn("Ama", json.dumps(self.k.people("m1", T)))


if __name__ == "__main__": unittest.main()
