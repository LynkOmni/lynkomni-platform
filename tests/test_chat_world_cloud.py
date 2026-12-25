"""LynkChat's CHAT additions in the cloud (services/chat_world.py, core/chat_world.py): guests and links, the month's conversations,
answers written without internet, agreements, who may be written to first, and offers. Sample people and test money only."""
import hashlib
import json
import random
import unittest

from core import chat_world as W
from services.billing import CHAT_LIMITS
from services.platform import Platform

T = 30_000_000   # a weekday, 08:00 UTC at 480 minutes past a day's start
SHOP = "m-shop"
RICE = {"what": "Rice, ten bags (sample)", "price": 4500, "currency": "USD", "quantity": 2, "date": None, "notes": "At the back door (sample)"}


def mark(x):
    return hashlib.sha256(x.encode()).hexdigest()


class Cloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.c = self.p.chat_world

    def guest(self, device="phone-1", shop=SHOP):
        link = self.c._one("select link from cw_link where business=?", shop)
        return self.c.scan(shop, link[0] if link else self.c.add_link(shop, "window", "Window")["id"], device, "en", T)["guest"]

    # ---- links and guests ----
    def test_a_guest_writes_with_nothing_asked_and_a_repeat_is_one_message(self):
        g = self.guest(); self.assertEqual(self.guest(), g, "the same phone goes on with the same chat")
        a = self.c.guest_write(g, "1", "Are you open? (sample)", T); b = self.c.guest_write(g, "1", "Are you open? (sample)", T)
        self.assertEqual((a["use"]["taken"], b.get("again"), a["conv"] == b["conv"]), (True, True, True))
        self.assertEqual(len(self.c.read(SHOP, a["conv"])), 1); self.assertEqual(self.c.use(SHOP, T)["used"], 1)

    def test_twenty_messages_a_minute_then_slower_and_the_next_minute_is_free(self):
        g = self.guest(); got = [self.c.guest_write(g, str(i), "Hi (sample)", T) for i in range(25)]
        self.assertEqual([r["ok"] for r in got], [True] * 20 + [False] * 5); self.assertEqual(got[-1]["why"], "slow_down")
        self.assertTrue(self.c.guest_write(g, "x", "Hi (sample)", T + 1)["ok"])

    def test_links_follow_the_plan_and_a_switched_off_code_still_opens_the_chat(self):
        self.assertTrue(self.c.add_link(SHOP, "window", "Window")["ok"]); self.assertEqual(self.c.add_link(SHOP, "menu", "Menu")["why"], "plan")
        self.assertTrue(self.c.switch_link(SHOP, "ln-1", False)["ok"]); self.assertEqual(self.c.add_link(SHOP, "menu", "Menu")["id"], "ln-2")
        self.assertTrue(self.c.scan(SHOP, "ln-1", "d", "fr", T)["ok"]); self.assertEqual(self.c.scan(SHOP, "ln-9", "d", "fr", T)["why"], "link")
        self.assertEqual(self.c.add_link(SHOP, "moon", "Moon")["why"], "place")

    def test_a_business_sees_that_it_can_reach_a_guest_never_how(self):
        g = self.guest(); self.assertEqual(self.c.leave_contact(g, "aline@example.com")["why"], "vault")
        self.assertTrue(self.c.leave_contact(g, self.p.vault.put(g, "email", "aline@example.com"))["ok"]); self.assertEqual(self.c.seen_by(g), {"name": "guest", "reach": True, "contact": None})

    # ---- the month ----
    def test_past_the_limit_everyone_is_still_taken_and_nothing_is_charged_without_the_owner(self):
        told = []
        with self.p.c.store.db:
            for n in range(1, 1201):
                u = self.c.conversation(SHOP, T); self.assertTrue(u["taken"])
                if u["tell"]: told.append((n, u["tell"]))
        self.assertEqual(told, [(400, "near"), (500, "reached")]); u = self.c.use(SHOP, T); self.assertEqual((u["used"], u["charged"], u["limit"]), (1200, 0, 500))
        self.assertEqual(self.c.add_thousand(SHOP, "owner", True, T)["why"], "plan")
        self.p.billing.set_plan(SHOP, "lynkchat", "plus"); self.assertEqual([self.c.add_thousand(SHOP, r, y, T).get("why") for r, y in (("manager", True), ("owner", False), ("owner", "yes"))], ["yes"] * 3)
        self.assertEqual(self.c.add_thousand(SHOP, "owner", True, T), {"ok": True, "cents": 300}); self.assertEqual(self.c.use(SHOP, T)["limit"], 4000)
        self.assertEqual(self.c.use(SHOP, T + 40 * W.DAY)["used"], 0, "a new month starts at nothing")

    # ---- answers written offline ----
    def test_answers_arrive_in_any_order_and_any_number_of_times_and_go_once(self):
        r = random.Random(22); g = self.guest(); conv = None; out = []
        for i in range(60):
            conv = self.c.guest_write(g, str(i), f"Question {i} (sample)", T + i)["conv"]
            for who in ("ana", "ben"): out.append((f"{who}-{i}", who, f"{g}|{i}"))
        many = out * 3; r.shuffle(many); sent = 0
        for ref, who, seen in many:
            a = self.c.answer(SHOP, conv, ref, who, f"Answer {ref} (sample)", T + 100, seen); sent += a["ok"] and not a.get("again", False)
        msgs = self.c.read(SHOP, conv); answers = [m for m in msgs if not m["customer"]]
        self.assertEqual(len(answers), sent); self.assertEqual(len({m["ref"] for m in msgs}), len(msgs)); self.assertTrue(all(m["answered"] for m in msgs if m["customer"]))
        held = self.c._one("select count(*) from cw_held where business=?", SHOP)[0]; self.assertEqual(sent + held, 120, "every answer went once or is held for its writer")

    def test_only_its_writer_sends_or_drops_a_held_answer(self):
        g = self.guest(); conv = self.c.guest_write(g, "1", "Open today? (sample)", T)["conv"]; seen = f"{g}|1"
        self.assertEqual(self.c.answer(SHOP, conv, "b1", "ben", "Until six (sample)", T + 1, seen)["answered"], 1)
        for ref in ("a1", "a2"): self.assertEqual(self.c.answer(SHOP, conv, ref, "ana", f"Yes {ref} (sample)", T + 2, seen), {"ok": False, "why": "answered_meanwhile", "held": True})
        self.assertEqual(self.c.release(SHOP, "a1", "ben", True, T + 3)["why"], "missing"); self.assertTrue(self.c.release(SHOP, "a1", "ana", True, T + 3)["ok"]); self.assertTrue(self.c.release(SHOP, "a2", "ana", False, T + 3)["ok"])
        self.assertEqual([m["text"] for m in self.c.read(SHOP, conv)], ["Open today? (sample)", "Until six (sample)", "Yes a1 (sample)"]); self.assertEqual(self.c.answer("m-other", conv, "z", "eve", "x", T, None)["why"], "conversation")

    def test_words_live_only_in_the_vault_and_go_when_the_person_asks(self):
        g = self.guest(); conv = self.c.guest_write(g, "1", "Kingfisher parcel (sample)", T)["conv"]; self.c.answer(SHOP, conv, "a", "ana", "Kingfisher is here (sample)", T, f"{g}|1")
        ag = self.c.propose("ana", "ben", {**RICE, "what": "Kingfisher (sample)"}, "2027-01-20", "Africa/Kigali", T)["id"]; self.assertTrue(ag)
        db = self.p.c.store.db
        for (t,) in db.execute("select name from sqlite_master where type='table' and name<>'pii_vault'").fetchall(): self.assertNotIn("Kingfisher", json.dumps(db.execute(f'select * from "{t}"').fetchall(), default=str), t)
        self.assertEqual(self.c.forget(SHOP, conv), {"ok": True, "words": 2}); self.assertEqual({m["text"] for m in self.c.read(SHOP, conv)}, {""}); self.assertEqual(self.c.forget(SHOP, "cv-x")["why"], "conversation")

    # ---- what we agreed ----
    def test_a_yes_to_older_words_never_counts_and_a_price_exists_only_once_both_agree(self):
        c = self.c; a = c.propose("aline", SHOP, RICE, "2027-01-20", "Africa/Kigali", T)["id"]; self.assertIsNone(c.agreement(a, "aline", T)["price"])
        self.assertTrue(c.counter(a, SHOP, {**RICE, "price": 4800}, T + 1)["ok"]); self.assertEqual(c.say_yes(a, "aline", 1, T + 2)["why"], "changed"); self.assertEqual(c.say_yes(a, "eve", 2, T + 2)["why"], "missing")
        self.assertEqual(c.say_yes(a, "aline", 2, T + 3)["state"], "agreed"); self.assertEqual(c.counter(a, "aline", RICE, T + 4)["why"], "agreed"); self.assertEqual(c.refuse(a, SHOP, T + 4)["why"], "agreed")
        x = c.agreement(a, SHOP, T + 5); self.assertEqual((x["price"], [v["terms"]["price"] for v in x["versions"]], x["versions"][0]["terms"]), (4800, [4500, 4800], RICE)); self.assertIsNone(c.agreement(a, "eve", T)); self.assertIsNone(c.agreement("ag-none", "eve", T))
        for bad in ({"price": 45.0}, {"price": -1}, {"price": True}, {"quantity": 0}, {"currency": "usd"}, {"what": " "}): self.assertEqual(c.propose("a", "b", {**RICE, **bad}, "2027-01-20", "Africa/Kigali", T)["why"], "terms", bad)

    # ---- who may be written to ----
    def test_only_people_who_wrote_or_said_yes_and_linked_accounts_share_one_limit(self):
        c = self.c; c.sender("m-1", [mark("owner-7")], T); c.sender("m-2", [mark("owner-7")], T); self.assertEqual(c.linked("m-1"), ["m-1", "m-2"])
        self.assertRaises(ValueError, c.sender, "m-3", ["+237 600 000 000"], T); self.assertEqual(c.may_start("m-1", "p0", T)["why"], "no_yes")
        for i in range(60):
            for b in ("m-1", "m-2"): c.wrote(f"p{i}", b)
        got = [c.may_start("m-1" if i % 2 else "m-2", f"p{i}", T)["ok"] for i in range(60)]; self.assertEqual(got, [True] * 50 + [False] * 10); self.assertTrue(c.may_start("m-1", "p0", T)["ok"], "someone already reached today is not new")

    def test_a_hold_is_decided_by_a_person_and_heard_by_someone_else(self):
        c = self.c; c.sender("m-1", [mark("o")], T); c.sender("m-2", [mark("o")], T)
        for _ in range(W.TRUST["bad_min"]): c.report("m-1")
        c.wrote("p", "m-2"); self.assertEqual(c.may_start("m-2", "p", T)["why"], "held", "the linked account is held with it"); self.assertTrue(c.decide("m-1", "staff-1", True)["ok"]); self.assertTrue(c.ask_again("m-1")["ok"]); self.assertFalse(c.ask_again("m-1")["ok"])
        self.assertEqual(c.hear("m-1", "staff-1", True)["why"], "same_person"); self.assertTrue(c.hear("m-1", "staff-2", True)["ok"]); self.assertTrue(c.may_start("m-2", "p", T)["ok"])

    def test_an_offer_needs_a_yes_a_fair_hour_and_the_week_and_respects_a_quiet_stop(self):
        c = self.c; c.sender(SHOP, [], T); c.sender("m-b", [], T); c.sender("m-c", [], T); night = T - T % W.DAY + 23 * 60
        for who, zone in (("aline", "Africa/Kigali"), ("mei", "Asia/Tokyo"), ("raj", "Asia/Kolkata"), ("ola", "Africa/Lagos")): c.person(who, zone)
        c.person("kid", "Africa/Lagos", True); self.assertEqual(c.follow("kid", SHOP, "offers", True)["why"], "child"); self.assertEqual(c.follow("nobody", SHOP, "offers", True)["why"], "person")
        for b in (SHOP, "m-b", "m-c"):
            for w in ("aline", "mei"): c.follow(w, b, "offers", True)
        c.follow("raj", SHOP, "news", True); c.follow("ola", SHOP, "offers", True); self.p.person_chats.stop("ola", SHOP)
        r = c.offer(SHOP, "o1", night); self.assertEqual({x["person"] for x in r["send"]}, {"aline", "mei"}); self.assertEqual(r["counted"], 3); self.assertNotIn("stopped", json.dumps(r["why"]))
        for x in r["send"]: self.assertTrue(480 <= W.local_minute(x["at"], {"aline": "Africa/Kigali", "mei": "Asia/Tokyo"}[x["person"]]) < 1260)
        self.assertEqual(c.offer(SHOP, "o1", night), {"send": [], "why": {"once": 3}, "counted": 0}); self.assertEqual(len(c.offer("m-b", "o2", night)["send"]), 2); self.assertEqual(c.offer("m-c", "o3", night), {"send": [], "why": {"weekly": 2}, "counted": 0})
        c.follow("aline", "m-c", "offers", False); self.assertEqual([x["person"] for x in c.offer("m-c", "o4", night + 8 * W.DAY)["send"]], ["mei"])

    def test_the_plan_limits_come_from_one_place(self):
        self.assertEqual(self.c.use(SHOP, T)["limit"], CHAT_LIMITS["free"]["conversations"])


if __name__ == "__main__":
    unittest.main()
