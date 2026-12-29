"""LynkQueue by video (Johnny's QUE-21 and QUE-22; build section 8, leader gap virtual_meetings). Sample places and people; every
expected figure is worked by hand beside it."""
import unittest
from unittest import mock

import providers
from contract.tools.validate_contract import uuid4
from tests.test_johnny_que import Site, at

T = at("Africa/Douala", 2027, 3, 4, 9, 0)


class ByVideo(unittest.TestCase):
    def setUp(s):
        real = providers.ready
        p = mock.patch.object(providers, "ready", lambda service, country: (True, []) if service == "queue_video" else real(service, country))
        p.start()
        s.addCleanup(p.stop)
        s.s = Site(t0=T)
        s.v, s.q, s.m, s.boss = s.s.p.queue_video, s.s.q, s.s.m, s.s.boss
        s.pl = s.s.place("Africa/Douala", 2)
        s.k = s.s.keeper(s.pl)
        s.a, s.b = s.s.counters(s.pl)

    def on(s, *counters):
        for c in counters:
            s.v.set_counter(s.m, s.pl, c, True, s.boss)
        return s.v.set_section(s.m, s.pl, "GEN", True, s.boss)

    def sync(s):
        s.assertEqual({x["state"] for x in s.s.sync(s.k)}, {"accepted"})

    def test_que_21_served_from_home_in_the_same_line(s):
        s.assertEqual(s.v.offered(s.pl, "GEN"), "off")
        s.assertEqual(s.on(s.a), "counters")                                 # one of the two counters has no camera, so nobody is promised one
        s.assertEqual(s.on(s.b), "yes")
        s.assertRaises(PermissionError, s.v.set_section, s.m, s.pl, "GEN", True, uuid4())
        hall = [s.k.issue("GEN") for _ in range(2)]
        home = s.s.phone(s.k, s.pl, "+237650000001", T)
        last = s.k.issue("GEN")
        s.sync()
        s.assertEqual(s.v.ask(hall[0]["ticket_id"], True)["reason"], "not_by_phone")
        s.assertEqual(s.v.ask(home["ticket_id"], False)["reason"], "say_yes_first")
        s.assertEqual(s.v.ask(home["ticket_id"], True), {"state": "video", "place": 3})      # two in the hall came first
        s.assertIsNone(s.v.link(home["ticket_id"], "person"))                # no room before the call
        s.k.counter_state(s.a, "open")
        s.k.counter_state(s.b, "open")
        s.assertEqual([s.k.call_next(c)["ticket_id"] for c in (s.a, s.b)], [x["ticket_id"] for x in hall])
        s.k.served(s.a)
        s.assertEqual(s.k.call_next(s.a)["ticket_id"], home["ticket_id"])    # the third of the line, by video or not
        s.sync()
        me, desk = s.v.link(home["ticket_id"], "person", T), s.v.link(home["ticket_id"], "counter", T)
        s.assertEqual(s.v.waiting_for(home["ticket_id"]), "person")
        s.assertEqual(s.v.enter(desk["code"], T)["both"], False)
        got = s.v.enter(me["code"], T + 5)
        s.assertEqual((got["ok"], got["both"], got["ticket"]), (True, True, home["number"]))
        s.assertEqual(s.v.waiting_for(home["ticket_id"]), "both")
        new = s.v.link(home["ticket_id"], "person", T + 9)                    # the phone was reloaded: a new link, and the old one is dead
        s.assertEqual((s.v.enter(me["code"])["ok"], s.v.enter(new["code"])["ok"]), (False, True))
        s.k.served(s.a)
        s.sync()
        s.assertEqual([s.v.enter(x["code"])["reason"] for x in (new, desk)], ["ended", "ended"])
        s.assertEqual((s.v.partner.rooms, s.v.rooms.items(), s.v.links.items()), ({}, [], []))      # nothing is left of it
        s.assertEqual(s.k.call_next(s.a)["ticket_id"], last["ticket_id"])
        rows = str(s.s.events()) + str(s.v.asked.items())
        s.assertNotIn("237650000001", rows)
        s.assertNotIn(me["code"], rows)

    def test_que_22_nobody_is_lost_when_the_picture_fails(s):
        s.on(s.a, s.b)
        x, y = (s.s.phone(s.k, s.pl, f"+23765000000{n}", T) for n in (1, 2))
        s.sync()
        for t in (x, y):
            s.v.ask(t["ticket_id"], True)
        s.assertEqual(s.v.come_in(y["ticket_id"])["place"], 2)                # coming in after all costs nobody their place
        s.assertFalse(s.v.by_video(y["ticket_id"]))
        s.k.counter_state(s.a, "open")
        s.k.call_next(s.a)
        s.sync()
        first = s.v.link(x["ticket_id"], "person")
        s.k.call_again(s.a)
        s.k.call_again(s.a)
        s.k.missed(s.a)                                                      # three calls and no picture: missed, like anybody else
        s.sync()
        s.assertEqual(s.v.tidy(), 1)
        s.assertEqual(s.v.tidy(), 0)
        s.k.put_back(x["ticket_id"], s.boss)                                  # and put back within 15 minutes, still by video
        s.k.counter_state(s.b, "open")
        order = [s.k.call_next(c)["ticket_id"] for c in (s.a, s.b)]
        s.sync()
        s.assertEqual(order, [y["ticket_id"], x["ticket_id"]])                # only one person was left to go first
        s.assertFalse(s.v.enter(first["code"])["ok"])
        s.assertTrue(s.v.enter(s.v.link(x["ticket_id"], "person")["code"])["ok"])
        s.assertIsNone(s.v.link(y["ticket_id"], "counter"))                   # this person stands at the counter
        s.v.set_section(s.m, s.pl, "GEN", False, s.boss)
        s.assertEqual(s.v.ask(y["ticket_id"], True)["reason"], "ticket_finished")

    def test_off_until_a_partner_is_signed(s):
        s.on(s.a, s.b)
        with mock.patch.object(providers, "ready", lambda *_: (False, ["not signed"])):
            s.assertEqual(s.v.offered(s.pl, "GEN"), "coming_soon")


if __name__ == "__main__":
    unittest.main()
