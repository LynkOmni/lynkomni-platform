"""At the counter and at reception (LynkQueue, EVERY OPTION piece 2): every figure is worked out by hand beside it."""
from contract.tools.validate_contract import uuid4, validate_event
from dv.box import LocalRejection
from people.queue import DAY
from tests.test_queue import AT, PHONE, T0, QueueTests as Base


class Counter(Base):
    def setUp(self):
        super().setUp(); self.lab2 = self.q.add_counter(self.m, self.place, ["LAB"], self.boss, now=T0); self.again()
        for c in (self.c1, self.c2, self.lab, self.lab2): self.k.counter_state(c, "open")
    def again(self): self.k.setup(self.q.pack(self.dev, now=T0))
    def rule(self, code, **r): self.assertEqual(self.q.set_rules(self.m, self.place, code, r, self.boss, now=T0), []); self.again()
    def later(self, minutes): self.box.clock = AT(self.box.clock.timestamp() + minutes * 60)
    def ids(self, n, section="GEN", **kw): return [t["ticket_id"] for t in self.give(n, section, **kw)]
    def tell(self): self.sync(); self.k.notes = self.q.tell_line(self.m, self.dev, self.k.take_notes(), now=T0) + self.k.notes
    def no(self, reason, f, *a, **kw):
        with self.assertRaises((LocalRejection, ValueError)) as e: f(*a, **kw)
        self.assertIn(reason, str(e.exception))
    def types(self): return [e["type"] for e in self.box.log]

    def test_several_sections_in_one_visit(self):
        """GEN, then LAB: one ticket. Done at GEN sends it on by itself with its arrival time, so it stands before a LAB ticket taken later."""
        a = self.k.issue("GEN", then=["LAB"])["ticket_id"]; self.later(1); b = self.ids(1, "LAB")[0]; self.tell(); self.assertEqual(self.q.ticket(a)["then"], ["LAB"])
        self.k.call_next(self.c1); self.k.served(self.c1); self.assertEqual(self.types().count("TicketServed"), 0); self.assertEqual(self.k.order("LAB"), [a, b]); self.tell(); self.assertEqual((self.q.ticket(a)["section"], self.q.ticket(a)["place"], "then" in self.q.ticket(a)), ("LAB", 1, False))
        self.assertEqual(self.k.call_next(self.lab)["ticket_id"], a); self.k.served(self.lab); self.assertEqual(self.types().count("TicketServed"), 1)
        for bad in (["GEN"], ["ZZZ"], ["LAB", "LAB"]): self.no("different sections", self.k.issue, "GEN", then=bad)
        for e in self.box.log: self.assertEqual(validate_event(e), [])
    def test_a_visit_asked_by_phone_keeps_its_sections(self):
        r = self.q.join(self.m, self.place, "GEN", "link", PHONE, now=T0, then=["LAB"]); w = self.q.pending(self.place)[0]; self.assertEqual(w["then"], ["LAB"])
        t = self.k.issue(w["section"], via="smartphone", phone_mark=w["phone_mark"], then=w["then"])["ticket_id"]; self.q.joined(r["join_id"], t); self.tell(); self.assertEqual(self.q.ticket(t)["then"], ["LAB"])
        self.no("different sections", self.q.join, self.m, self.place, "GEN", "link", "+237650000222", now=T0, then=["GEN"])

    def test_send_to_one_counter_as_the_last_as_priority_or_for_later(self):
        """Three wait in GEN: a, b, c. a goes to the second LAB counter only; b as the last of LAB; c in 10 minutes."""
        x = self.ids(1, "LAB")[0]; a, b, c = self.ids(3); self.k.call_next(self.c1); self.k.send_to(self.c1, "LAB", to_counter=self.lab2); self.assertEqual(self.k.order(sections=["LAB"], counter=self.lab), [x]); self.assertEqual(self.k.order(sections=["LAB"], counter=self.lab2), [x, a])
        self.k.call_next(self.c1); self.k.send_to(self.c1, "LAB", place="last"); y = self.ids(1, "LAB")[0]; self.assertEqual(self.k.order("LAB"), [x, a, b, y])          # the last of those who waited then
        self.k.call_next(self.c1); self.k.send_to(self.c1, "LAB", after=10); self.assertNotIn(c, self.k.order("LAB")); self.tell()
        self.assertEqual([self.q.ticket(t, now=T0)["place"] for t in (x, a, b, y)], [1, 2, 3, 4]); self.assertEqual(self.q.ticket(c, now=T0)["waits_for"], "later"); self.assertNotIn("place", self.q.ticket(c, now=T0))
        self.later(9); self.assertNotIn(c, self.k.order("LAB")); self.later(1); self.assertEqual(self.k.order("LAB"), [x, a, c, b, y]); self.assertEqual(self.q.ticket(c, now=T0 + 600)["place"], 3)           # by its arrival time, before b who went last
        d = self.ids(1)[0]; self.k.call_next(self.c1); self.k.send_to(self.c1, "LAB", place="priority", by=self.staff); self.assertTrue(self.k.tickets[d]["priority"]); self.assertEqual(self.types()[-1], "TicketPriorityMarked")
        self.ids(1); self.k.call_next(self.c1)
        for kw in ({"to_section": "GEN"}, {"to_section": "LAB", "to_counter": self.c1}, {"to_section": "LAB", "place": "first"}, {"to_section": "LAB", "after": 241}): self.no("", self.k.send_to, self.c1, **kw)
        self.k.send_to(self.c1, "GEN", to_counter=self.c2); self.assertEqual(self.k.order(sections=["GEN"], counter=self.c1), []); self.assertEqual(len(self.k.order(sections=["GEN"], counter=self.c2)), 1)

    def test_a_form_to_fill_in(self):
        """a is set aside: b is called at once; a comes back to the same counter when it is free, and nobody else can call a."""
        a, b, c = self.ids(3); self.k.call_next(self.c1); self.k.set_aside(self.c1); self.assertEqual(self.k.set_aside_at(self.c1), [a]); self.tell(); self.assertEqual(self.q.ticket(a)["waits_for"], "person"); self.assertEqual(self.k.call_next(self.c1)["ticket_id"], b)
        self.no("still_serving", self.k.back_again, self.c1, a); self.no("not set aside here", self.k.back_again, self.c2, a); self.k.served(self.c1); self.assertEqual(self.k.back_again(self.c1, a)["ticket_id"], a); self.tell(); self.assertEqual(self.q.ticket(a)["state"], "called"); self.k.served(self.c1); self.assertEqual(self.k.call_next(self.c1)["ticket_id"], c)

    def test_paperwork_after_a_person(self):
        """3 minutes for paperwork: after 2 minutes the counter still waits 60 seconds; Ready now ends it at once; the other counter calls on."""
        self.rule("GEN", paperwork=3); a, b, c, d = self.ids(4); self.k.call_next(self.c1); self.k.served(self.c1); self.later(2); self.assertEqual(self.k.paperwork(self.c1), 60); self.no("paperwork_first", self.k.call_next, self.c1); self.assertEqual(self.k.call_next(self.c2)["ticket_id"], b)
        self.k.ready(self.c1); self.assertEqual(self.k.call_next(self.c1)["ticket_id"], c); self.k.served(self.c1); self.later(3); self.assertEqual(self.k.call_next(self.c1)["ticket_id"], d)

    def test_serve_now_passes_nobody(self):
        self.ids(1); self.no("people_wait", self.k.serve_now, self.c1, "GEN"); self.k.call_next(self.c2); self.assertTrue(self.k.serve_now(self.c1, "GEN")["number"].startswith("GEN-")); self.assertEqual(self.types()[-2:], ["TicketIssued", "TicketCalled"]); self.no("still_serving", self.k.serve_now, self.c1, "GEN")

    def test_taken_off_the_line_with_a_reason(self):
        a = self.ids(1)[0]; self.no("a reason", self.k.take_off, a, self.staff, "rude"); self.k.take_off(a, self.staff, "went_away"); self.tell(); self.assertEqual(self.q.ticket(a)["state"], "left"); self.assertTrue(any(h == "taken_off:went_away" and by == self.staff for h, by in self.q.db.execute("select what, by from qu_history")))

    def test_what_was_done_is_only_a_count(self):
        """Paid twice and Asked once in GEN today; told twice it still counts once; a ticket never carries it."""
        self.rule("GEN", done=["Paid", "Asked"]); self.ids(2); day = int(T0 // DAY); self.k.call_next(self.c1); self.no("owner's list", self.k.served, self.c1, ["Other"]); self.k.served(self.c1, ["Paid", "Paid", "Asked"]); self.k.call_next(self.c1); self.k.served(self.c1, ["Paid"])
        self.sync(); n = self.k.take_notes(); self.assertTrue(all("ticket" not in x for x in n)); self.q.tell_line(self.m, self.dev, n); self.q.tell_line(self.m, self.dev, n); self.assertEqual(self.q.done_report(self.m, self.place, day, day), [("GEN", "Paid", 2), ("GEN", "Asked", 1)]); self.assertEqual(self.q.done_report(self.m, self.place, day + 1, day + 9), [])
        self.assertEqual(self.q.set_rules(self.m, self.place, "GEN", {"done": ["Paid", "paid"]}, self.boss), ["done"])

    def test_the_person_booked_with_a_staff_member(self):
        """A booking with Dr A at counter 1: only counter 1 calls it. Counter 1 takes only its own, so the open line goes to counter 2."""
        doc = uuid4(); self.q.set_counter_staff(self.m, self.c1, doc, self.boss, now=T0); self.q.set_counter_own(self.m, self.c1, True, self.boss, now=T0); self.assertEqual(self.q.name_counter(self.m, self.c1, "Room 4", self.boss), []); self.again(); c = self.k.pack["counters"][0]; self.assertEqual((c["staff"], c["own"], c["name"]), (doc, True, "Room 4"))
        self.k.pack["appointments"] = [{"booking": "b1", "section": "GEN", "minute": 9 * 60, "member": doc}]; a = self.ids(1)[0]; r = self.k.issue_booked("b1"); self.assertEqual(r["for_counters"], [self.c1]); self.assertEqual(self.k.call_next(self.c2)["ticket_id"], a); self.k.served(self.c2)
        self.no("no_one_waiting", self.k.call_next, self.c2); self.assertEqual(self.k.call_next(self.c1)["ticket_id"], r["ticket_id"]); self.q.set_counter_staff(self.m, self.c1, None, self.boss); self.assertEqual(self.q.counters_of(doc), [])
        with self.assertRaises(PermissionError): self.q.set_counter_own(self.m, self.c1, False, self.staff)

    def test_help_at_the_kiosk(self): self.k.ask_help("kiosk"); self.k.ask_help("kiosk"); self.assertEqual(list(self.k.help), ["kiosk"]); self.k.help_given("kiosk"); self.assertEqual(self.k.help, {}); self.assertEqual([t for t in self.types() if "Help" in t], [])
    def test_a_note_before_its_ticket_is_told_again(self):
        t = self.k.issue("GEN", then=["LAB"])["ticket_id"]; rest = self.q.tell_line(self.m, self.dev, self.k.take_notes()); self.assertEqual(len(rest), 1); self.sync(); self.assertEqual(self.q.tell_line(self.m, self.dev, rest), []); self.assertEqual(self.q.ticket(t)["then"], ["LAB"])


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Counter, n, None)
