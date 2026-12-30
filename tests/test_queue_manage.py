"""For everybody who waits, for the screens and for managers (LynkQueue, EVERY OPTION piece 3): every figure is worked out by hand beside it."""
from contract.tools.validate_contract import uuid4, validate_event
from people.queue import DAY
from tests.test_queue import AT, PHONE, T0, QueueTests as Base


class Manage(Base):
    def again(self): self.k.setup(self.q.pack(self.dev, now=T0))
    def later(self, minutes): self.box.clock = AT(self.box.clock.timestamp() + minutes * 60)

    def test_a_message_to_everybody_who_waits(self):
        """We start 20 minutes later, for one hour, only LAB: seen in LAB, not in GEN, and gone after 60 minutes."""
        g, lab = self.k.issue("GEN")["ticket_id"], self.k.issue("LAB")["ticket_id"]; self.sync(); q = self.q
        self.assertEqual(q.set_notice(self.m, self.place, {"kind": "late", "minutes": 20, "for": 60, "sections": ["LAB"]}, self.boss, now=T0), []); self.assertEqual(q.ticket(lab, now=T0)["notice"], {"kind": "late", "minutes": 20, "until": int(T0 // 60) + 60}); self.assertNotIn("notice", q.ticket(g, now=T0))
        self.again(); self.assertTrue(self.k.notice("LAB")); self.assertIsNone(self.k.notice("GEN")); self.later(60); self.assertIsNone(self.k.notice("LAB")); self.assertNotIn("notice", q.ticket(lab, now=T0 + 3600))
        self.assertEqual(q.set_notice(self.m, self.place, {"kind": "own", "text": "", "for": 4}, self.boss, now=T0), ["text", "for"]); self.assertEqual(q.set_notice(self.m, self.place, {"kind": "slow", "for": 60, "sections": ["ZZZ"]}, self.boss, now=T0), ["sections"])
        q.set_notice(self.m, self.place, None, self.boss, now=T0); self.assertNotIn("notice", q.ticket(lab, now=T0)); self.assertRaises(PermissionError, q.set_notice, self.m, self.place, None, self.staff)

    def test_where_the_counter_is_and_what_a_screen_shows(self):
        self.assertEqual(self.q.set_counter_where(self.m, self.c1, "First floor,  left", self.boss), []); self.assertEqual(self.q.set_counter_where(self.m, self.c1, "x" * 61, self.boss), ["where"]); t = self.k.issue("GEN")["ticket_id"]; self.k.counter_state(self.c1, "open"); self.k.call_next(self.c1); self.sync(); self.assertEqual(self.q.ticket(t)["where"], "First floor, left")
        scr = uuid4(); self.q.add_device(self.m, self.place, scr, "screen", self.boss, now=T0); self.assertEqual(self.q.set_screen(self.m, scr, {"sections": ["LAB"], "last": 3, "clock": True, "size": "large"}, self.boss), []); self.assertEqual(self.q.pack(scr, now=T0)["screen"]["sections"], ["LAB"]); self.assertNotIn("screen", self.q.pack(self.dev, now=T0)); self.assertEqual(self.q.set_screen(self.m, scr, {"last": 9}, self.boss), ["last"])

    def test_a_manager_asks_from_afar(self):
        """Open counter 1: done. Close it while somebody is served there: refused with the reason. Send a waiting ticket to LAB: done by the place's own device, with its event."""
        a, b = [t["ticket_id"] for t in self.give(2)]; self.sync(); ask = lambda *x, **k: self.q.ask_place(self.m, self.place, *x, self.boss, now=T0, **k); one = ask("open", counter=self.c1); self.assertEqual(self.q.ask_state(one), ("sent", None))
        do = lambda: self.q.answered(self.dev, self.k.do_asked(self.q.asked(self.dev))); do(); self.assertEqual(self.q.ask_state(one), ("confirmed", None)); self.assertEqual(self.k.counters[self.c1]["state"], "open"); self.k.call_next(self.c1); two, three = ask("closed", counter=self.c1), ask("send", ticket=b, section="LAB"); do()
        self.assertEqual(self.q.ask_state(two), ("failed", "still_serving")); self.assertEqual(self.q.ask_state(three)[0], "confirmed"); self.assertEqual(self.k.order("LAB"), [b]); self.assertEqual(self.q.asked(self.dev), []); self.assertEqual(self.q.asked(uuid4()), []); [self.assertEqual(validate_event(e), []) for e in self.box.log]
        for bad in (("vip",), ("open",), ("send",)): self.assertRaises((ValueError, KeyError), ask, *bad)
        self.assertRaises(PermissionError, self.q.ask_place, self.m, self.place, "open", self.staff, counter=self.c1); other = uuid4(); self.q.add_manager(other, self.boss); self.assertRaises(ValueError, self.q.ask_place, other, self.place, "open", self.boss, counter=self.c1)

    def test_waiting_too_long_is_told_and_all_places_at_one_look(self):
        """The owner's limit for GEN is 10 minutes: at 10 nothing, at 11 it is told; LAB without a limit only after 30."""
        self.q.set_rules(self.m, self.place, "GEN", {"goal": 10}, self.boss, now=T0); self.again(); self.k.issue("GEN"); self.k.issue("LAB"); self.sync(); self.later(10); self.assertEqual(self.k.too_long(), []); self.later(1); self.assertEqual(self.k.too_long(), [{"section": "GEN", "longest": 11, "limit": 10}])
        self.q.add_place(self.m, self.boss, country="CM", tz="UTC", now=T0); L = self.q.live_places(self.m, now=T0 + 11 * 60); self.assertEqual([(x["waiting"], x["longest_wait_minutes"], x["too_long"]) for x in L], [(2, 11, ["GEN"]), (0, 0, [])])

    def test_a_report_by_day(self):
        self.give(2); self.sync(); r = self.q.report(self.m, self.place, T0 - DAY, T0 + DAY, by="day"); self.assertEqual([(x["day"], x["tickets"]) for x in r["rows"]], [(int(T0 // DAY), 2)]); self.assertRaises(ValueError, self.q.report, self.m, self.place, T0 - DAY, T0 + DAY, by="staff")

    def test_how_many_come_together_and_names_in_other_languages(self):
        """GEN asks, up to 4: 3 together stay together through every section; 5 are refused; LAB does not ask, so 2 are refused there."""
        self.assertEqual(self.q.set_rules(self.m, self.place, "GEN", {"party": 4, "names": {"fr": "Accueil"}}, self.boss, now=T0), []); self.assertEqual(self.q.set_rules(self.m, self.place, "GEN", {"party": 1, "names": {"french": "x"}}, self.boss), ["party", "names"]); self.again(); t = self.k.issue("GEN", party=3, then=["LAB"])["ticket_id"]
        for sec, n in (("GEN", 5), ("LAB", 2)):
            with self.assertRaisesRegex(Exception, "too_many_together"): self.k.issue(sec, party=n)
        self.sync(); self.q.tell_line(self.m, self.dev, self.k.take_notes()); self.assertEqual(self.q.ticket(t)["party"], 3); self.k.counter_state(self.c1, "open"); self.k.call_next(self.c1); self.k.served(self.c1); self.sync(); self.assertEqual(self.q.ticket(t)["party"], 3); self.q.tell_line(self.m, self.dev, self.k.take_notes()); self.assertEqual((self.q.ticket(t)["party"], self.q.ticket(t)["section"]), (3, "LAB"))
        self.assertEqual(self.q.join(self.m, self.place, "GEN", "link", PHONE, now=T0, party=5)["reason"], "too_many_together"); self.q.join(self.m, self.place, "GEN", "link", PHONE, now=T0, party=2); self.assertEqual(self.q.pending(self.place)[0]["party"], 2)
    def test_other_places_to_choose_from(self):
        b = self.q.add_place(self.m, self.boss, country="CM", tz="UTC", now=T0); self.assertEqual(self.q.public_places(self.m), []); [self.q.set_public_page(self.m, x, True, self.boss) for x in (self.place, b)]; self.give(2); self.sync(); self.assertEqual([(x["place"], sum(y["waiting"] for y in x["sections"])) for x in self.q.public_places(self.m)], [(self.place, 2), (b, 0)]); self.q.set_public_page(self.m, b, False, self.boss); self.assertEqual(len(self.q.public_places(self.m)), 1)


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Manage, n, None)
