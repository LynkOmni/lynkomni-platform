"""Johnny's NOTICE tasks NTF-01 to NTF-68 (owner, 25 and 29 December 2026; beat the leader, blueprint 112). NTF-01 to NTF-44 here, NTF-45 to
NTF-60 (sounds, offline and the browser), NTF-61, 62, 66 and 67 in ts/test/johnny_ntf.test.ts. Every expected figure is worked by hand beside it; people, shops
and figures are invented."""
import json, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import lite as LT, notice as N, notice_device as ND, notice_functions as F  # noqa: E402
from services import web_push as W  # noqa: E402
from services.messages import Notifier  # noqa: E402
from services.notice_care import NoticeCare  # noqa: E402
from services.notify_settings import Settings  # noqa: E402
from tests.test_web_push import device, opened  # noqa: E402

DAY = 86400
T0 = 20_836 * DAY + 10 * 3600                 # a Monday, ten in the morning UTC: day 20,836 after 1 January 1970, a Thursday; 20,836 mod 7 = 4, and Thursday + 4 = Monday
WORDS = {"title": "Order 7", "body": "On the way", "neutral": "LynkOmni: you have a new notification.", "labels": {"acknowledge": "Seen"}}


class Desk(unittest.TestCase):
    def setUp(self):
        self.n, self.shift, self.call, self.told = Notifier(), {}, set(), []
        self.c = NoticeCare(self.n, Settings(self.n), lambda p: self.shift.get(p), lambda p: p in self.call, lambda *a: self.told.append(a))

    def send(self, kind, who, ev, now=T0, **k):
        return self.c.notify(kind, who, ev, now, **{"business": "b", **k})

    def of(self, who):
        return [l for l in self.n.lines.values() if l["person"] == who]


class OneAtATime(Desk):
    def test_ntf01_fifty_pop_ups_wait_during_a_payment(self):
        """50 things want to pop up while a customer pays: 5 tips, 5 install, 5 update, 5 permission, 10 work, 10 waited, 5 calls, 3 security, 2 danger = 50.
        Shown during the payment: only the 2 danger and 3 security, one at a time, danger first. The other 45 wait."""
        w = [{"id": f"{f}{i:02}", "family": f, "at": i} for f, k in (("tip", 5), ("install", 5), ("update", 5), ("permission", 5), ("work", 10), ("waited", 10), ("call", 5), ("security", 3), ("danger", 2)) for i in range(k)]
        self.assertEqual(len(w), 50); seen = []
        while (x := N.pick(w, "payment", now=T0)):
            seen.append(x); w = [y for y in w if y["id"] != x]
        self.assertEqual(seen, ["danger00", "danger01", "security00", "security01", "security02"]); self.assertEqual(len(w), 45)

    def test_ntf02_one_question_a_visit_and_never_after_two_noes(self):
        """A shop owner opens LynkOmni once a day for 100 days and always says Not now. Day 0: asked. Not now waits 14 days: asked on day 14, says no again: never again. 2 questions in 100 days."""
        said, asked = [], []
        for d in range(100):
            now = T0 + d * DAY
            if N.may_show("install", said=said, now=now) == "show": asked.append(d); said.append(now)
        self.assertEqual(asked, [0, 14])

    def test_ntf03_a_driver_hears_only_what_a_driver_may(self):
        """While driving: danger, security and calls may show; the other 6 of the 9 families wait."""
        self.assertEqual([f for f in N.ORDER if N.may_show(f, busy="driving") == "show"], ["danger", "security", "call"]); self.assertEqual(len(N.ORDER), 9)

    def test_ntf04_an_order_of_six_steps_is_one_line(self):
        """200 orders with 6 steps each are 1,200 messages. Outside there are 200 lines, and only the first step of each rings: 200 rings, 1,000 silent changes."""
        tags, rings = set(), 0
        for o in range(200):
            for step in range(6):
                x = N.outside("order_step", str(o), again=step > 0); tags.add(x["tag"]); rings += not x["silent"]
        self.assertEqual((len(tags), rings), (200, 200))

    def test_ntf05_danger_rings_again_every_time(self):
        """The same leak is told 5 times: 1 line, 5 rings (4 of them again)."""
        x = [N.outside("protection_alert", "leak", again=i > 0) for i in range(5)]
        self.assertEqual((len({y["tag"] for y in x}), sum(not y["silent"] for y in x), sum(y["ring_again"] for y in x)), (1, 5, 4))

    def test_ntf06_the_count_is_matters_not_messages(self):
        """3 orders with 4 messages each (3 matters), 2 sign-ins of one kind without a record (1), an alert (1), a stock line already seen (0), a daily summary (0) = 5."""
        l = [("order_step", str(o), False) for o in range(3) for _ in range(4)] + [("new_sign_in", None, False)] * 2 + [("protection_alert", "a", False), ("stock_low", "s", True), ("owner_summary", None, False)]
        self.assertEqual(N.badge(l), 5)

    def test_ntf07_only_sos_takes_the_whole_screen(self):
        """Of all message kinds exactly one may take the whole screen: the quiet call for help to a trusted contact."""
        self.assertEqual([k for k in N.KINDS if N.present(k)["shape"] == "full_screen"], ["duress_alert"])


class LockedScreen(Desk):
    def test_ntf08_a_stolen_phone_reads_nothing(self):
        """The thief sees a locked phone whose owner chose "full" for everything. Of all kinds in the register none that is sensitive shows its words, and every alert shows only its level."""
        self.assertGreaterEqual(len(N.KINDS), 205)                          # 205 on 25 December 2026; later kinds join by themselves
        for k, x in N.KINDS.items():
            w = N.locked(k, "full")
            if N.REG["areas"][x["area"]]["sensitive"]: self.assertNotEqual(w, "full", k)
            if x.get("alert") and N.family(k) == "danger": self.assertEqual(w, "level", k)

    def test_ntf09_the_shared_till_shows_nothing_personal(self):
        """On a shared device every kind shows no words when locked, except the danger alerts' level."""
        out = {N.locked(k, "full", shared=True) for k in N.KINDS}; self.assertEqual(out, {"none", "level"})
        self.assertTrue(all(N.family(k) == "danger" for k in N.KINDS if N.locked(k, "full", shared=True) == "level"))

    def test_ntf10_nothing_that_costs_or_approves_works_from_a_locked_screen(self):
        """Every button of every kind: on a locked screen only acknowledge, snooze, done, seen, undo, I need help, and a booking's confirm work without unlocking."""
        here = {a["id"] for k in N.KINDS for a in N.present(k, "locked")["actions"] if a["way"] == "here"}
        self.assertLessEqual(here, {*N.REG["actions"]["here"], "confirm"}); self.assertFalse(here & {"approve", "deny", "pay", "refund"})

    def test_ntf11_the_board_meeting_on_a_shared_screen(self):
        """While the screen is shown to others every kind hides its words; danger still says its level."""
        for k in N.KINDS: self.assertEqual(N.present(k, "closed", "full", False, True)["words"], "level" if N.family(k) == "danger" else "neutral", k)

    def test_ntf12_the_clinic_booking_stays_private(self):
        """A booking at a hairdresser may show in full when chosen; the same kind from a clinic never does."""
        self.assertEqual((N.locked("booking_confirmed", "full"), N.locked("booking_confirmed", "full", private=True)), ("full", "neutral"))


class LiveLines(Desk):
    def test_ntf13_a_delivery_from_paid_to_door(self):
        """5 steps the customer may see: 0, 25, 50, 75 %, then 100 % when over; gone 15 minutes after the last step."""
        self.assertEqual([N.live("delivery", i, 5, T0, T0)["pct"] for i in range(4)], [0, 25, 50, 75])
        self.assertEqual(N.live("delivery", 4, 5, T0, T0, T0)["pct"], 100); self.assertIsNotNone(N.live("delivery", 4, 5, T0 + 899, T0, T0)); self.assertIsNone(N.live("delivery", 4, 5, T0 + 900, T0, T0))

    def test_ntf14_silence_is_said_never_hidden(self):
        """A rider's phone dies. 30 minutes after the last news the line is still current, one second later it says from when it is."""
        self.assertEqual([N.live("delivery", 2, 5, T0 + s, T0)["stale"] for s in (1800, 1801)], [False, True])

    def test_ntf15_a_vote_never_becomes_a_live_line(self):
        """Of LynkOmni's trackers (59 on 25 December 2026) exactly 6 may be live lines; a vote, a pay-out and a safety report never are."""
        live = [k for k in F.TRACKERS if N.live(k, 0, 3, T0, T0)]; self.assertGreaterEqual(len(F.TRACKERS), 59); self.assertEqual(len(live), 6); self.assertFalse({"vote", "payout", "safety_report"} & set(live))


class NotTooMuch(Desk):
    def test_ntf16_thirty_shop_messages_in_a_day(self):
        """30 orders move on in one day: 20 reach the person outside (the day's limit for ordinary ones), 10 wait for the daily bundle; a break-in at the same time still comes at once."""
        r = [self.send("order_step", "ama", f"e{i}", record=str(i), contacts=("bell", "push")) for i in range(30)]
        self.assertEqual((sum(x["state"] == "shown" for x in r), sum(x["state"] == "in_summary" for x in r)), (20, 10))
        self.assertEqual(self.send("protection_alert", "ama", "leak")["state"], "shown")

    def test_ntf17_the_nurse_sleeps_after_the_night(self):
        """Night shift Monday to Friday, sleep 08:00 to 15:00 every day. At 10:00 an order waits; the ward's alert and a new sign-in ring. At 15:00 the order would ring."""
        self.c.add_quiet("nurse", "sleep", range(7), 8 * 60, 15 * 60)
        self.assertEqual([self.c.rings("nurse", k, 0, 600) for k in ("order_step", "protection_alert", "new_sign_in")], ["quiet", "ring", "ring"]); self.assertEqual(self.c.rings("nurse", "order_step", 0, 900), "ring")

    def test_ntf18_quiet_over_midnight_and_over_sunday(self):
        """Sleep 22:00 to 06:00 on Sunday nights only. Sunday 23:00 quiet; Monday 05:59 still quiet; Monday 06:00 not; Monday 23:00 not; Saturday 23:00 not."""
        self.c.add_quiet("kid", "sleep", [6], 1320, 360)
        self.assertEqual([self.c.rings("kid", "order_step", d, m) for d, m in ((6, 1380), (0, 359), (0, 360), (0, 1380), (5, 1380))], ["quiet", "quiet", "ring", "ring", "ring"])

    def test_ntf19_work_stays_at_work(self):
        """Off shift: work waits, unless the person is on call; danger never waits; a private order rings as always."""
        self.shift["jean"] = False
        self.assertEqual([self.c.rings("jean", k, 0, 600) for k in ("staff_request", "protection_alert", "order_step")], ["off_shift", "ring", "ring" if N.family("order_step") != "work" else "off_shift"])
        self.call.add("jean"); self.assertEqual(self.c.rings("jean", "staff_request", 0, 600), "ring")

    def test_ntf20_only_danger_and_security_really_means_it(self):
        """With "Only danger and security" exactly the kinds of those two families ring, counted from the register both ways."""
        ring = {k for k in N.KINDS if N.rings(k, "danger") == "ring"}; self.assertEqual(ring, {k for k in N.KINDS if N.family(k) in ("danger", "security")}); self.assertLess(len(ring), len(N.KINDS) / 2)

    def test_ntf21_tried_on_last_week_before_it_matters(self):
        """Last week: 12 order steps and 3 sign-ins, and 4 older than 7 days that do not count. Everything: 15; only danger and security: 3."""
        for i in range(12): self.send("order_step", "ama", f"o{i}", T0 - i * 3600, record=str(i), contacts=("bell",))
        for i in range(3): self.send("new_sign_in", "ama", f"s{i}", T0 - DAY - i, business=None)
        for i in range(4): self.send("order_step", "ama", f"old{i}", T0 - 8 * DAY, record=f"old{i}", contacts=("bell",))
        self.assertEqual((self.c.last_week("ama", T0), self.c.last_week("ama", T0, "danger")), (15, 3))

    def test_ntf22_after_a_death_everything_about_it_stops(self):
        """A funeral follows a cancelled wedding: 4 bookings under 4 records, 9 messages. All 9 leave at once, the next 4 never come, a sign-in still does."""
        for i in range(9): self.send("booking_confirmed", "ama", f"w{i}", record=f"B{i % 4}", contacts=("bell",))
        before = [l for l in self.of("ama") if not l["cleared"]]; self.c.pause_about("ama", [f"B{i}" for i in range(4)])
        self.assertEqual(sum(l["cleared"] for l in self.of("ama")), len(before)); self.assertEqual({self.send("booking_reminder", "ama", f"n{i}", record=f"B{i}")["state"] for i in range(4)}, {"suppressed"}); self.assertEqual(self.send("new_sign_in", "ama", "s", business=None)["rings"], "ring")

    def test_ntf23_what_is_over_never_rings(self):
        """Back online after a night: a queue call 16 minutes old is over (15 allowed), one of 15 minutes is not; an alert is never over."""
        self.assertEqual([N.still_useful("queue_your_turn", T0 - s, T0) for s in (960, 900)], [False, True]); self.assertTrue(N.still_useful("protection_alert", T0 - 400 * DAY, T0))


class OneCause(Desk):
    def test_ntf24_a_power_cut_in_a_shop(self):
        """12 devices stop within 90 seconds: 1 line instead of 12. The same second a shop 40 km away loses 1 camera: its own line. 2 lines for 13 facts."""
        f = [{"id": i, "kind": "device_health", "place": "a", "device": f"d{i}", "at": T0 + i * 8} for i in range(12)] + [{"id": 99, "kind": "device_health", "place": "b", "device": "cam", "at": T0}]
        out = N.fold(sorted(f, key=lambda x: x["at"])); self.assertEqual(sorted((len(x["ids"]), x["why"]) for x in out), [(1, "one"), (12, "cause")])

    def test_ntf25_two_cameras_are_not_a_power_cut(self):
        """2 devices of one place are under the 3 that make one cause: 2 lines. The same device 3 times is 1 device: not a cause."""
        f = lambda i, d, t: {"id": i, "kind": "device_health", "place": "a", "device": d, "at": t}
        self.assertEqual(len(N.fold([f(1, "a", 0), f(2, "b", 5)])), 2); self.assertEqual({x["why"] for x in N.fold([f(1, "a", 0), f(2, "a", 5), f(3, "a", 9)])}, {"one"})

    def test_ntf26_four_hundred_orders_in_a_minute_and_one_fire(self):
        """A football match ends: 400 orders in 40 seconds are 1 line with a count. The 6 alerts between them stay 6 lines."""
        f = [{"id": i, "kind": "order_step", "place": "a", "at": T0 + i // 10} for i in range(400)] + [{"id": f"x{i}", "kind": "protection_alert", "place": "a", "at": T0 + i} for i in range(6)]
        out = N.fold(sorted(f, key=lambda x: x["at"])); self.assertEqual([len(x["ids"]) for x in out if x["why"] == "storm"], [400]); self.assertEqual(sum(x["why"] == "one" for x in out), 6)


class Teams(Desk):
    def test_ntf27_the_sender_sees_jean_is_asleep(self):
        """Ama writes to Jean at 22:00; his shift starts at 07:00, 9 hours later. The start choice is then; urgent stays possible; it goes out at 07:00 to the second."""
        self.shift["jean"] = False; at = T0 + 9 * 3600; b = self.c.before_sending("ama", "jean", "staff_request", at); self.assertEqual((b["start"], b["at"], b["other"]), ("then", at, "urgent"))
        self.c.send_at("jean", "staff_request", "e", at, business="b"); self.assertEqual(self.c.due(at - 1), []); self.shift["jean"] = True; self.assertEqual(len(self.c.due(at)), 1); self.assertEqual(self.c.due(at), [])

    def test_ntf28_taken_back_before_anyone_read_it(self):
        """A wrong shift plan to 40 people, withdrawn before it goes out: 0 of 40 receive it."""
        for i in range(40): self.c.send_at(f"p{i}", "staff_request", "plan", T0 + 60, business="b")
        self.assertEqual(self.c.withdraw("plan"), 40); self.assertEqual(self.c.due(T0 + 60), [])

    def test_ntf29_not_for_me_goes_to_the_right_person_once(self):
        """The request goes to Ama, she passes it to Ben: Ben has 1, Ama's is done by Ben, the owner gets 1 suggestion and no rule changes by itself."""
        r = self.send("staff_request", "ama", "e", role="manager"); self.c.not_for_me(r["nid"], "ama", "ben", T0); self.assertEqual((len(self.of("ben")), self.n.lines[r["nid"]]["done_by"], len(self.told)), (1, "ben", 1)); self.assertEqual(self.c.not_for_me(r["nid"], "ama", "ben", T0)["state"], "duplicate")

    def test_ntf30_three_hundred_must_read_and_who_has_not(self):
        """300 staff, 286 have read it: exactly the other 14 are named, and nobody outside can say they read it."""
        p = [f"p{i:03}" for i in range(300)]; self.c.must_read("b", "safety", p)
        for x in p[14:]: self.c.have_read("b", "safety", x)
        self.assertEqual(self.c.unread("b", "safety"), p[:14]); self.assertRaises(PermissionError, self.c.have_read, "b", "safety", "stranger")

    def test_ntf31_the_noise_report_names_kinds_never_people(self):
        """This week 7 staff requests and 3 device problems rang; 5 older than 7 days do not count. No name appears."""
        for i in range(7): self.send("staff_request", f"secret{i}", f"a{i}")
        for i in range(3): self.send("device_health", "secret", f"d{i}")
        for i in range(5): self.send("staff_request", "secret", f"old{i}", T0 - 8 * DAY)
        r = self.c.noise("b", T0 + 1); self.assertEqual(r, [("staff_request", 7), ("device_health", 3)]); self.assertNotIn("secret", json.dumps(r))

    def test_ntf32_a_rider_gets_thirteen_in_an_hour(self):
        """12 an hour is a rider's working limit. At 13 the manager hears of the role, not the person; 61 minutes later the hour is over."""
        for i in range(13): self.send("staff_request", "ben", f"e{i}", T0 + i, role="rider")
        self.assertEqual((self.c.over_limit("b", T0 + 60), self.c.over_limit("b", T0 + 61 * 60)), (["rider"], []))

    def test_ntf33_the_monthly_drill_of_the_alarm_chain(self):
        """Nobody at step 1 and 2, the third answers after 85 seconds: it stopped at step 3 of 4, marked practice; the next is due on day 30, not on day 29."""
        d = self.c.drill("fire", T0, [{"seconds": None}, {"seconds": None}, {"seconds": 85}, {"seconds": None}]); self.assertEqual((d["answered_at_step"], d["seconds"], d["steps"], d["practice"]), (3, 85, 4, True))
        self.assertEqual([self.c.drill_due("fire", T0 + x * DAY) for x in (29, 30)], [False, True])

    def test_ntf34_a_new_kind_that_people_switch_off_stops_itself(self):
        """Tried on 20 people first. 2 of 20 switch it off = 10 %: stopped. 1 of 20 = 5 %: open to all. 19 people: still trying."""
        self.assertEqual([self.c.trial(20, 2), self.c.trial(20, 1), self.c.trial(19, 19)], ["stopped", "open_to_all", "trying"])


class Outside(Desk):
    def setUp(self):
        super().setUp(); self.key, self.p, self.a = device(); self.w = W.WebPush(W.new_key(), "hello@lynkomni.com"); self.at = "https://fcm.googleapis.com/fcm/send/"

    def test_ntf35_no_browser_maker_can_read_a_word(self):
        """100 messages leave: in none of the 100 packets are the words, the address or the order's number readable; the phone reads all 100."""
        self.w.join("ama", "phone", self.at + "1", self.p, self.a)
        for i in range(100): self.w.send("ama", "order_step", self.w.message("order_step", {**WORDS, "body": f"Secret {i}"}, f"/orders/{i}", str(i), chosen="full"), T0)
        self.assertEqual(sum(b"Secret" in b or b"/orders" in b for _, _, b in self.w.transport.sent), 0); self.assertEqual([json.loads(opened(b, self.key, self.a))["b"] for _, _, b in self.w.transport.sent], [f"Secret {i}" for i in range(100)])

    def test_ntf36_three_devices_and_one_was_sold(self):
        """Phone, tablet and an old laptop whose browser answers 410: 2 sent, 1 gone and forgotten; the next message goes to 2 devices only."""
        for n, d in enumerate(("phone", "tablet", "laptop")): k, p, a = device(); self.w.join("ama", d, self.at + str(n), p, a)
        self.w.transport.answers[self.at + "2"] = 410; m = self.w.message("order_step", WORDS, "/o", "7"); self.assertEqual(self.w.send("ama", "order_step", m, T0), {"phone": "sent", "tablet": "sent", "laptop": "gone"}); self.assertEqual(len(self.w.send("ama", "order_step", m, T0)), 2)

    def test_ntf37_a_phone_off_for_two_days_gets_only_the_newest(self):
        """6 steps of one order carry the same topic, so the maker keeps 1; two orders have two topics; a queue call 20 minutes old is not sent at all."""
        self.w.join("ama", "phone", self.at, self.p, self.a)
        for o in ("7", "8"):
            for _ in range(6): self.w.send("ama", "order_step", self.w.message("order_step", WORDS, "/o", o), T0)
        self.assertEqual(len({h["Topic"] for _, h, _ in self.w.transport.sent}), 2); self.assertEqual(self.w.send("ama", "queue_your_turn", self.w.message("queue_your_turn", WORDS, "/q", "T"), T0, at=T0 - 1200), {})

    def test_ntf38_a_lost_phone_goes_silent_at_once(self):
        """Lock everything: 4 devices leave, 0 receive the next message; another person's device is untouched."""
        for i in range(4): k, p, a = device(); self.w.join("ama", f"d{i}", self.at + str(i), p, a)
        self.w.join("ben", "phone", self.at + "b", self.p, self.a); self.w.leave("ama"); m = self.w.message("order_step", WORDS, "/o"); self.assertEqual((self.w.send("ama", "order_step", m, T0), len(self.w.send("ben", "order_step", m, T0))), ({}, 1))

    def test_ntf39_a_forged_push_address_is_never_called(self):
        """12 forged addresses (another host, another port, a name in front, a home network, plain http ...) are all refused; nothing leaves."""
        bad = ["http://fcm.googleapis.com/a", "https://fcm.googleapis.com.evil.example/a", "https://evil.example/fcm.googleapis.com", "https://localhost/a", "https://192.168.1.1/a", "https://[::1]/a", "https://fcm.googleapis.com:444/a", "https://x@fcm.googleapis.com/a", "ftp://fcm.googleapis.com/a", "https://push.apple.com.evil.example/a", "https://169.254.169.254/latest", "javascript:alert(1)"]
        for b in bad: self.assertRaises(ValueError, self.w.join, "ama", "phone", b, self.p, self.a)
        self.assertEqual((len(bad), self.w.transport.sent), (12, []))

    def test_ntf40_a_guest_with_one_cake(self):
        """No account. Told at 3 steps and at the end, then never again; without news it ends on day 7; a guest can never follow a vote."""
        self.c.tell_me("repair", "R1", "push:x", T0); got = [self.c.guest_step("repair", "R1", T0 + i, over=i == 3) for i in range(5)]; self.assertEqual(got, ["push:x"] * 4 + [None])
        self.c.tell_me("repair", "R2", "push:x", T0); self.assertIsNone(self.c.guest_step("repair", "R2", T0 + 7 * DAY)); self.assertRaises(ValueError, self.c.tell_me, "vote", "V", "push:x", T0)


class Install(Desk):
    def test_ntf41_the_right_lynkomni_for_eight_phones(self):
        """8 visitors on their second visit: 3 weak devices get Lite, 4 strong ones the full one, 1 that has it already gets nothing; each has the other one a tap away."""
        v = [("android_chrome", "memory", True, False), ("samsung", "data", False, False), ("ios_safari", "storage", False, False), ("ios_safari", None, False, False), ("mac_safari", None, False, False), ("desktop_firefox", None, False, False), ("android_chrome", None, True, False), ("android_chrome", None, False, True)]
        o = [N.install_offer(b, w, c, s, visits=2) for b, w, c, s in v]; self.assertEqual([x and x["app"] for x in o], ["lite"] * 3 + ["full"] * 4 + [None]); self.assertEqual([x["way"] for x in o[:7]], ["button", "menu", "share", "share", "dock", "qr", "button"]); self.assertTrue(all(x["app"] != x["other"] for x in o[:7]))

    def test_ntf42_never_over_an_article_a_till_or_a_first_visit(self):
        """First visit, reading, a shared device, a customer screen, during a payment: 0 of 5 are asked; after an order on the first visit: asked."""
        f = lambda **k: N.install_offer("android_chrome", **k); self.assertEqual([f(), f(visits=5, reading=True), f(visits=5, shared=True), f(visits=5, role="customer_screen"), f(visits=5, screen="payment")], [None] * 5); self.assertIsNotNone(f(ordered=True))

    def test_ntf43_a_phone_that_fills_up(self):
        """Weak on Monday and Tuesday: nothing. Weak on Wednesday too: Lite is offered. After Lite 3 strong days offer the full one. A single good day between starts again."""
        self.assertEqual([N.switch_offer("full", d) for d in ([True] * 2, [True] * 3, [True, True, False, True, True])], [None, "lite", None]); self.assertEqual(N.switch_offer("lite", [False] * 3), "full")


class EveryService(Desk):
    def test_ntf44_every_function_and_link_answers_and_nothing_costs(self):
        """At least 205 messages + 321 automations + 109 LynkAssist skills (105 and the 4 of NOTICE) + 59 trackers + the pop-ups: each answers 9 questions; each of the 163 links says tells, tells quietly or tells nobody and why."""
        c = F.counts(); self.assertEqual(sum(x for k, x in c["functions"].items() if k in ("message", "automation", "skill", "tracker") and x >= {"message": 205, "automation": 321, "skill": 109, "tracker": 59}[k]), sum(c["functions"][k] for k in ("message", "automation", "skill", "tracker"))); self.assertGreaterEqual(sum(c["links"].values()), 163); self.assertEqual(F.problems(), [])


class OneDevice(Desk):
    def test_ntf63_the_page_s_own_program_failed(self):
        """1 order to 3 phones (Chrome, Firefox, Safari): 3 letters, 1 of them with a part the browser can show alone; that part says only the
        plain line, never the order; all 3 letters still hold the words for LynkOmni's own program. Taking it back is silent, on 1 of 3 again.
        The phones speak French, so the plain line does. An address of another company can never be the home of a device."""
        w, keys = W.WebPush(W.new_key(), "hello@lynkomni.com"), {}
        for d, at in (("chrome", "https://fcm.googleapis.com/fcm/send/1"), ("firefox", "https://updates.push.services.mozilla.com/wpush/v2/1"), ("safari", "https://web.push.apple.com/1")): k, p, a = device(); keys[at] = (k, a); w.join("ama", d, at, p, a, "fr")
        read = lambda sent: [json.loads(opened(b, *keys[at])) for at, _, b in sent]
        w.send("ama", "order_step", w.message("order_step", WORDS, "/orders/7", "7", chosen="full"), T0); got = read(w.transport.sent); alone = [g["notification"] for g in got if "web_push" in g]
        self.assertEqual((len(got), len(alone), [g["b"] for g in got]), (3, 1, ["On the way"] * 3)); self.assertEqual((alone[0]["title"], alone[0]["body"], alone[0]["navigate"], alone[0]["silent"]), ("LynkOmni", "LynkOmni a des nouvelles pour vous.", "https://account.lynkomni.com/orders/7", False)); self.assertNotIn("On the way", json.dumps(alone))
        w.transport.sent.clear(); w.send("ama", "order_step", w.message("order_step", WORDS, "/orders/7", "7", take_back=True), T0); over = [g["notification"] for g in read(w.transport.sent) if "web_push" in g]; self.assertEqual([(o["body"], o["silent"], o["tag"]) for o in over], [("C'est terminé.", True, alone[0]["tag"])])
        for bad in ("https://evil.example", "https://lynkomni.com.evil.example", "http://account.lynkomni.com", "https://account.lynkomni.com/x"): self.assertRaises(ValueError, w.join, "ama", "x", "https://web.push.apple.com/2", p, a, "fr", bad)

    def test_ntf64_a_phone_that_will_be_too_old_on_30_june(self):
        """Opened every day from 1 December 2026 to 31 July 2027. 183 days before 30 June 2027 is 29 December 2026 (30 June is day 181 of 2027, and 2
        days more). From there every 30 days: 29 Dec, 28 Jan, 27 Feb, 29 Mar, 28 Apr, 28 May, 27 Jun, 27 Jul = 8 times, the last one after the day."""
        import datetime as dt
        end, said, day = [{"browser": "safari", "below": 17, "on": "2027-06-30"}], [], dt.date(2026, 12, 1)
        while day <= dt.date(2027, 7, 31):
            x = ND.too_old("safari", 16, day.isoformat(), said[-1][0] if said else None, end)
            if x: said.append((day.isoformat(), x["days"]))
            day += dt.timedelta(days=1)
        self.assertEqual([d for d, _ in said], ["2026-12-29", "2027-01-28", "2027-02-27", "2027-03-29", "2027-04-28", "2027-05-28", "2027-06-27", "2027-07-27"]); self.assertEqual([n for _, n in said], [183, 153, 123, 93, 63, 33, 3, -27]); self.assertIsNone(ND.too_old("safari", 17, "2027-06-01", None, end))

    def test_ntf65_two_days_abroad_on_an_expensive_line(self):
        """Day 1: offered once, switched on, stays on at the 2 next looks, ends by itself on the hotel's Wi-Fi. Back on the street it is not
        offered again that day. Day 2: offered, refused once, quiet for the rest of the day. 2 offers in 9 looks; at home on mobile data 0."""
        looks, started, said, got = [("d1", "mobile", "on"), ("d1", "mobile", ""), ("d1", "mobile", ""), ("d1", "wifi", ""), ("d1", "mobile", ""), ("d2", "wifi", ""), ("d2", "mobile", "no"), ("d2", "mobile", ""), ("d2", "mobile", "")], None, None, []
        for day, line, does in looks:
            r = LT.light_day(day, line, False, started, said); started = r["started"]; got.append(r["state"])
            if does: started, said = (day if does == "on" else None), day
        self.assertEqual(got, ["offer", "on", "on", "none", "none", "none", "offer", "none", "none"]); self.assertEqual(LT.light_day("d1", "mobile", True)["state"], "none"); self.assertEqual(LT.light_day("d2", "mobile", True, started="d1")["state"], "none")

    def test_ntf68_what_the_copy_icon_may_take_from_the_top_bar(self):
        """8 lines come in: a tracking code, a pick-up code and LynkOmni's own link may be copied = 3. Not: a sign-in code, a payout, a clinic's order, a
        stranger's link that ends like ours, and the same tracking code while the screen is locked = 5."""
        L = [("order_step", "tracking_code", "LYNK-7Q2", "full"), ("order_step", "pickup_code", "4821", "full"), ("order_step", "link", "https://pay.lynkomni.com/i/7", "full"), ("new_sign_in", "pickup_code", "918273", "full"), ("payout_failed", "tracking_code", "P-1", "full"),
             ("health_order_ready", "pickup_code", "77", "full"), ("order_step", "link", "https://pay.lynkomni.com.evil.example/i/7", "full"), ("order_step", "tracking_code", "LYNK-7Q2", "neutral")]
        self.assertEqual([ND.may_copy(k, w, v, words, False, ("pay.lynkomni.com",)) for k, w, v, words in L], [True] * 3 + [False] * 5)


if __name__ == "__main__":
    unittest.main()
