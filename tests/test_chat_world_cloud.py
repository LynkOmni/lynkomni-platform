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

NEW_28 = ("ChatLinkAdded", "ChatLinkSwitched", "GuestChatOpened", "OfflineAnswerHeld", "HeldAnswerSettled", "ChatUseReached", "ChatUseAdded", "AgreementProposed", "AgreementCountered", "AgreementSettled", "ChatOfferSent", "SenderHeld", "SenderDecided", "SenderAppealHeard")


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

    def test_both_sides_read_in_their_own_language_and_a_number_never_changes(self):
        class Engine:
            plain_tokens, round_trip = True, False
            table = {("fr", "en", "Avez-vous 3 sacs de {lynkown0} à 45.50 ?"): "Do you have 3 bags of {lynkown0} at 45.50?", ("en", "fr", "Yes, 3 bags."): "Oui, 5 sacs.", ("en", "fr", "Come today."): "Venez aujourd'hui."}
            def translate(self, texts, source, target): return [self.table.get((source, target, t), "") for t in texts]
        link = self.c.add_link(SHOP, "window", "Window")["id"]; g = self.c.scan(SHOP, link, "phone-fr", "fr", T)["guest"]
        conv = self.c.guest_write(g, "1", "Avez-vous 3 sacs de ubugari à 45.50 ?", T)["conv"]; self.c.answer(SHOP, conv, "a1", "ana", "Yes, 3 bags.", T); self.c.answer(SHOP, conv, "a2", "ana", "Come today.", T, anyway=True)
        own = [{"word": "ubugari", "to": {"en": "cassava flour"}}]
        self.assertEqual([m["state"] for m in self.c.read_in(SHOP, conv, "en", "en", own)], ["queued", None, None], "without the engine the original stands")
        self.c.words = Engine(); en = self.c.read_in(SHOP, conv, "en", "en", own); fr = self.c.read_in(SHOP, conv, "fr", "en", own)
        self.assertEqual((en[0]["text"], en[0]["original"], en[0]["translated"]), ("Do you have 3 bags of cassava flour at 45.50?", "Avez-vous 3 sacs de ubugari à 45.50 ?", True))
        self.assertEqual([(m["text"], m["state"]) for m in fr], [("Avez-vous 3 sacs de ubugari à 45.50 ?", None), ("Yes, 3 bags.", "failed"), ("Venez aujourd'hui.", None)], "3 became 5: the original is shown")
        self.assertEqual(self.c.read(SHOP, conv)[0]["text"], "Avez-vous 3 sacs de ubugari à 45.50 ?", "what is kept is never changed")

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

    def test_what_a_visitor_is_asked_and_that_a_name_is_kept_only_in_the_vault(self):
        look = {"picture": "logo", "side": "left", "size": "large", "words": " Ask us ", "closed": "Back at nine", "ask_name": True, "ask_company": True, "ask_privacy": True}
        self.assertEqual(self.c.site(SHOP)["size"], "medium")
        for bad, why in (({"side": "top"}, "choice"), ({"picture": "face"}, "choice"), ({"words": "x" * 31}, "long"), ({"closed": "x" * 201}, "long")): self.assertEqual(self.c.set_site(SHOP, {**look, **bad})["why"], why)
        self.assertTrue(self.c.set_site(SHOP, look)["ok"]); self.assertEqual((self.c.site(SHOP)["words"], self.c.site(SHOP)["side"]), ("Ask us", "left"))
        g = self.guest(); self.assertEqual(self.c.guest_write(g, "a", "Hello", T)["why"], "privacy")
        for name in ("aline@example.com", "077 123 45 67", "LynkOmni team", "x" * 51): self.assertEqual(self.c.guest_details(g, name, "", True, T)["why"], "name")
        self.assertEqual(self.c.guest_details(g, "Aline", "", False, T)["why"], "privacy"); self.assertEqual(self.c.guest_details("gu-none", "", "", True, T)["why"], "guest")
        self.assertTrue(self.c.guest_details(g, "Aline", "Contoso", True, T)["ok"]); self.assertTrue(self.c.guest_write(g, "a", "Hello", T)["ok"])
        self.assertTrue(self.c.guest_details(g, "Aline B", "Contoso", False, T + 1)["ok"])      # the yes stays given
        self.assertEqual(self.c.seen_by(g)["name"], "Aline B")
        kept = [str(r) for r in self.p.c.store.db.execute("select * from cw_guest_says")]; self.assertFalse(any("Aline" in r or "Contoso" in r for r in kept))
        conv = self.p.c.store.db.execute("select conv from cw_guest where guest=?", (g,)).fetchone()[0]
        self.assertTrue(self.c.forget(SHOP, conv)["ok"]); self.assertEqual(self.c.seen_by(g)["name"], "guest"); self.assertEqual(self.p.c.store.db.execute("select count(*) from cw_guest_says").fetchone()[0], 0)
        self.assertFalse(any("Aline" in str(r) or "Contoso" in str(r) for t in ("events",) for r in self.p.c.store.db.execute(f"select * from {t}")))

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

    # ---- the jobs inside a chat ----
    def plan(self, tier): self.p.billing.set_plan(SHOP, "lynkchat", tier)

    def test_a_shared_order_for_twenty_adds_up_and_a_stranger_sees_nothing(self):
        c = self.c; i = c.shared_open(SHOP, "order", "Lunch (sample)", "p0", "Ana Kingfisher", T, currency="USD")["id"]; code = c.shared_invite(i, "p0", T)["code"]
        self.assertEqual(c.shared_peek(code, T), {"about": "order", "from": "Ana Kingfisher"}); self.assertIsNone(c.shared_peek("other", T)); self.assertEqual(c.shared_join(code, "p1", "Ben", False, T)["why"], "yes")
        for n in range(1, 20): self.assertEqual(c.shared_join(code, f"p{n}", f"P{n}", True, T)["id"], i)
        self.assertEqual(c.shared_join(code, "p20", "Late", True, T)["why"], "full")
        for n in range(20): self.assertTrue(c.shared(i, "order", f"p{n}", "stew" if n % 2 else "rice", 1, 850 if n % 2 else 1200)["ok"])
        c.shared(i, "leave", "p19", T + 1); self.assertTrue(c.shared(i, "agree", "p0", 500)["ok"]); v = c.shared_view(i, "p0", T + 2)
        # 10 x 12.00 and 9 x 8.50, and 5.00 for delivery: 12,000 + 7,650 + 500 = 20,150 in parts of 19
        self.assertEqual(sum(x["owes"] for x in v["owe"]), 20_150); self.assertEqual(c.shared_end(i, "p0", T + 3)["why"], "money")
        for n, x in enumerate(v["owe"]):
            for _ in range(2): self.assertTrue(c.shared_paid(i, x["person"], x["owes"], f"partner-{n}")["ok"])
        self.assertEqual(c.shared_view(i, "stranger", T), {"lines": []}); self.assertEqual(c.shared_view("sh-none", "p0", T), {"lines": []}); self.assertNotIn("basket", c.shared_view(i, "p19", T + 3), "who left sees nothing new")
        r = c.shared_end(i, "p0", T + 4); self.assertEqual((r["ok"], r["summary"]["owed"], r["summary"]["people"]), (True, [], 19)); self.assertIsNone(c.shared_peek(code, T + 4))
        self.assertEqual((c.tidy_ended(T + 5), c.tidy_ended(T + 32 * W.DAY)), (0, 1)); self.assertIsNone(self.p.c.store.db.execute("select 1 from pii_vault where value like '%Kingfisher%'").fetchone())

    def test_the_link_code_is_never_kept_and_a_new_one_ends_the_old(self):
        c = self.c; i = c.shared_open(SHOP, "trip", "Airport (sample)", "p0", "Ana", T)["id"]; a, b = c.shared_invite(i, "p0", T)["code"], c.shared_invite(i, "p0", T)["code"]
        self.assertEqual((c.shared_join(a, "p1", "Ben", True, T)["why"], c.shared_join(b, "p1", "Ben", True, T + 7 * W.DAY)["why"], c.shared_join(b, "p1", "Ben", True, T)["ok"]), ("link", "link", True))
        self.assertNotIn(b, "\n".join(self.p.c.store.db.iterdump())); c.shared(i, "stop_link", "p1"); self.assertEqual(c.shared_join(b, "p2", "Cleo", True, T)["why"], "link")
        for _ in range(2): c.shared_open(SHOP, "trip", "x", "p0", "Ana", T)
        self.assertEqual(c.shared_open(SHOP, "trip", "x", "p0", "Ana", T)["why"], "plan"); self.assertRaises(ValueError, c.shared, i, "end", "p0", T)

    def test_the_last_pieces_go_to_one_basket_and_come_back_when_it_is_cancelled(self):
        from tools.chat_world_register import Shelf
        c, sh = self.c, Shelf(); self.assertEqual(c.basket_open(SHOP)["why"], "plan"); self.plan("plus"); a, b = c.basket_open(SHOP)["id"], c.basket_open(SHOP)["id"]
        for i in (a, b):
            for _ in range(2): self.assertTrue(c.basket_change(i, "customer", "tap-1", sh, "oil", add=1)["ok"])
            self.assertTrue(c.basket_change(i, "seller", "tap-1b", sh, "oil", add=1)["ok"])
        self.assertEqual(c.basket_see(a, sh)["total"], 1998); self.assertEqual(c.basket_agree(a, 1, sh)["why"], "changed"); self.assertTrue(c.basket_agree(a, 2, sh)["ok"]); self.assertEqual(c.basket_agree(b, 2, sh), {"ok": False, "why": "short", "short": ["oil"]})
        self.assertEqual(sh.left["oil"], 0); c.basket_cancel(a, sh); c.basket_cancel(a, sh); self.assertEqual(sh.left["oil"], 2); self.assertTrue(c.basket_agree(b, 2, sh)["ok"]); self.assertEqual(c.basket_change(b, "eve", "z", sh, "oil", add=1)["why"], "choice")

    def test_shops_never_learn_who_asks_or_who_else_was_asked(self):
        c = self.c; i = c.request("Aline Kingfisher", [{"sku": "rice", "quantity": 2}], ["s1", "s2", "s3"], "USD", T)["id"]
        c.request_offer(i, "s1", [{"sku": "rice", "price": 500, "quantity": 2}], T); c.request_offer(i, "s2", [{"sku": "rice", "price": 450, "quantity": 2}], T); v = json.dumps(c.request_view(i, "s1", T))
        for hidden in ("Kingfisher", "s2", "s3", "450"): self.assertNotIn(hidden, v)
        self.assertIsNone(c.request_view(i, "s9", T)); self.assertIsNone(c.request_compare(i, "s1")); self.assertEqual(c.request_compare(i, "Aline Kingfisher")["cheapestWhole"], "s2"); self.assertEqual(c.request_choose(i, "s1", "s1")["why"], "missing")
        self.assertTrue(c.request_choose(i, "Aline Kingfisher", "s2")["ok"]); self.assertEqual((c.request_view(i, "s2", T)["person"], c.request_view(i, "s1", T)["person"], c.request_view(i, "s1", T)["state"]), ("Aline Kingfisher", None, "ended"))

    def test_a_refund_is_returned_only_when_the_partner_says_so_and_never_too_much(self):
        c = self.c; i = c.refund_ask(SHOP, "order-1", 1000, "USD", T)["id"]; self.assertEqual(c.refund_ask(SHOP, "order-1", 1000, "USD", T), {"ok": True, "id": i, "again": True}); self.assertEqual(c.refund(i)["state"], "asked")
        for _ in range(3): c.refund_notice(i, "n1", "returned", 400, T + 1)
        self.assertEqual((c.refund(i)["state"], c.refund(i)["returned"]), ("part_returned", 400)); self.assertEqual(c.refund_notice(i, "n2", "returned", 700, T + 2)["why"], "amount"); self.assertEqual(c.refund_notice(i, "n3", "asked", 1, T)["why"], "step"); c.refund_notice(i, "n4", "returned", 600, T + 3); self.assertEqual(c.refund(i)["state"], "returned")

    def test_a_supplier_reaches_its_own_thread_only(self):
        c = self.c; self.plan("pro"); self.assertEqual(c.side_open(SHOP, "cv-1", "supplier", "sup-1")["why"], "plan"); self.plan("max"); a, b = (c.side_open(SHOP, "cv-1", "supplier", x)["id"] for x in ("sup-1", "sup-2"))
        self.assertTrue(c.side_write(a, ("staff", SHOP), "ana", "Is size 42 back? (sample)", T)["ok"]); self.assertTrue(c.side_write(a, ("supplier", "sup-1"), "raj", "Tomorrow (sample)", T)["ok"]); self.assertEqual(c.side_write(b, ("supplier", "sup-1"), "raj", "x", T)["why"], "missing"); self.assertEqual(c.side_write(a, ("staff", "m-other"), "eve", "x", T)["why"], "missing")
        self.assertEqual([len(x["lines"]) for x in c.side_for_supplier("sup-1")], [2]); self.assertNotIn("cv-1", json.dumps(c.side_for_supplier("sup-1"))); self.assertEqual(len(c.side_for_staff(SHOP, "cv-1")), 2); self.assertEqual(c.side_for_staff("m-other", "cv-1"), [])

    def test_customers_walk_only_an_approved_path(self):
        c = self.c; steps = [{"id": "a", "kind": "choose", "text": "What do you need? (sample)", "choices": [{"label": "hours", "to": "b"}, {"label": "help", "to": "p"}]}, {"id": "b", "kind": "end", "text": "08:00 (sample)"}, {"id": "p", "kind": "person", "text": ""}]
        self.assertEqual(c.path_save(SHOP, "ana", "Start", "a", steps)["why"], "plan"); self.plan("plus"); i = c.path_save(SHOP, "ana", "Start", "a", steps)["id"]; self.assertEqual(c.path_on(SHOP, i, "ben")["why"], "try_first"); self.assertEqual(c.path_go(SHOP, i, ["hours"])["ends"], "person")
        self.assertEqual(c.path_try(SHOP, i, ["hours"])["steps"], ["a", "b"]); self.assertEqual(c.path_on(SHOP, i, "ana")["why"], "own"); self.assertTrue(c.path_on(SHOP, i, "ben")["ok"])
        c.path_save(SHOP, "ana", "Start", "p", steps[2:], i); self.assertEqual(c.path_go(SHOP, i, ["hours"])["steps"], ["a", "b"], "the newer one waits"); self.assertEqual(c.path_on(SHOP, i, "ben")["why"], "try_first"); self.assertEqual(c.path_save("m-other", "eve", "x", "a", steps, i)["why"], "missing")

    def test_a_smaller_plan_keeps_the_full_look_a_year_and_a_copied_name_is_refused(self):
        c = self.c; full = {"name": "Kivu Market", "colours": {"main": "#123456", "message": "#0F766E"}, "ready": 20, "welcome": [{"when": "open", "text": "Hi (sample)"}] * 4, "footer": {"kind": "columns", "text": "Thanks (sample)"}, "poweredBy": False, "button": 11, "before": ["a"] * 5, "address": "chat.example.com"}
        r = c.look_save(SHOP, full, T); self.assertEqual({x["part"] for x in r["problems"]}, {"colours", "ready", "button", "welcome", "footer", "powered_by", "before", "address"}); self.plan("pro"); self.assertTrue(c.look_save(SHOP, full, T)["ok"]); self.assertIsNone(c.look(SHOP, T)["kept_until"])
        self.plan("free"); x = c.look(SHOP, T); self.assertTrue(x["look"]["poweredBy"]); self.assertEqual(len(x["look"]["welcome"]), 1); self.assertEqual(x["kept_until"], T + 360 * W.DAY); self.assertIn("not_a_person", x["always"])
        self.plan("pro"); self.assertEqual(len(c.look(SHOP, T + 100 * W.DAY)["look"]["welcome"]), 4); self.plan("free"); c.look(SHOP, T + 101 * W.DAY); c.look(SHOP, T + 500 * W.DAY); self.plan("pro"); self.assertEqual(len(c.look(SHOP, T + 501 * W.DAY)["look"]["welcome"]), 1, "after a year only the smaller look is left")
        self.assertEqual(c.look_save("m-other", {**full, "name": "K1vu Market"}, T)["problems"][0], {"part": "name", "why": "copies", "like": "Kivu Market"})

    # ---- branches, devices, staff, moving in, closing ----
    def test_a_customer_reaches_their_own_branch_and_never_another_brand(self):
        c = self.c; cal = {"id": "x", "offset": 120, "days": [1, 2, 3, 4, 5, 6, 7], "open": 0, "close": 1440, "holidays": []}; self.assertTrue(c.branch(SHOP, "north", "Kivu", ["en"], cal, 0)["ok"]); self.assertEqual(c.branch(SHOP, "x", "Hill", ["en"], cal, 1)["why"], "plan"); self.plan("max")
        c.branch(SHOP, "south", "Kivu", ["fr"], cal, 2); c.branch(SHOP, "hill", "Hill", ["en"], cal, 9); self.assertEqual(c.branch(SHOP, "z", "Hill", ["en"], {**cal, "close": 0}, 1)["why"], "hours")
        self.assertEqual(c.branch_for(SHOP, "Kivu", "en", T, "north"), {"branch": "north", "why": "came_from"}); self.assertEqual(c.branch_for(SHOP, "Kivu", "en", T, "hill"), {"branch": "south", "why": "chosen"}, "nobody works at north"); self.assertIsNone(c.branch_for(SHOP, "Lake", "en", T))

    def test_a_lost_phone_closes_in_one_step_and_the_sale_goes_on_elsewhere(self):
        c = self.c
        for d, w in (("phone", "aline"), ("tablet", "aline"), ("other", "eve")): c.device_in(w, d, T)
        self.assertTrue(c.step("phone", "cv", "address", T)["ok"]); self.assertEqual(c.device_lost("other", "phone")["why"], "device"); self.assertEqual(c.step("other", "cv", "paid", T)["why"], "person"); self.assertTrue(c.device_lost("tablet", "phone")["ok"])
        self.assertEqual((c.go_on("tablet", "cv"), c.go_on("phone", "cv"), c.go_on("other", "cv")), ("address", None, None)); self.assertEqual(c.device_in("aline", "phone", T)["why"], "lost"); self.assertEqual(c.step("phone", "cv", "x", T)["why"], "lost")
        c.staff(SHOP, "grace", True, T); self.assertEqual((c.is_staff(SHOP, "grace"), c.is_staff("m-other", "grace"), c.is_staff(SHOP, "nobody")), (True, False, False)); c.staff(SHOP, "grace", False, T + 1); self.assertFalse(c.is_staff(SHOP, "grace"))

    def test_a_list_from_another_tool_brings_people_never_their_yes(self):
        c, v = self.c, self.p.vault; a, b = v.put("x", "email", "aline@example.com"), v.put("y", "email", "ben@example.com"); rows = [{"ref": a, "name": "Aline"}, {"ref": b, "name": "Ben"}, {"ref": a, "name": "Aline"}, {"ref": "ben@example.com", "name": "Ben"}, {"ref": b, "name": " "}]
        self.assertEqual(c.move_in(SHOP, rows), {"kept": 2, "doubles": 1, "bad": 2}); self.assertEqual(c.move_in(SHOP, rows)["kept"], 0); c.sender(SHOP, [], T); self.assertEqual(c.offer(SHOP, "o1", T)["send"], []); self.assertEqual(c.may_start(SHOP, a, T)["why"], "no_yes")

    def test_a_business_closes_only_when_every_order_and_payment_has_a_place(self):
        c = self.c; g = self.guest(); c.guest_write(g, "1", "Hello (sample)", T); self.assertEqual(len(c.unanswered(SHOP, T, T + 1)), 1); chats = [{"id": "c1", "person": "p1", "lang": "fr", "open": True, "order": "o1", "money": 0}, {"id": "c2", "person": "p1", "lang": "fr", "open": True, "order": None, "money": 500}, {"id": "c3", "person": "p2", "lang": "en", "open": False, "order": "o3"}]
        self.assertEqual(c.close_business(SHOP, "manager", chats, {}, T)["why"], "yes"); self.assertEqual(c.close_business(SHOP, "owner", chats, {"o1": "Lake Shop"}, T)["stuck"], ["c2"]); r = c.close_business(SHOP, "owner", chats, {"o1": "Lake Shop", "c2": "Lake Shop"}, T)
        self.assertEqual((r["ok"], r["told"], len(r["moved"])), (True, [{"person": "p1", "lang": "fr", "chats": ["c1", "c2"]}], 2)); self.assertTrue(c.close_business(SHOP, "owner", chats, {}, T)["again"], "nobody is told twice"); self.assertEqual(c._one("select count(*) from cw_link where business=? and is_on=1", SHOP)[0], 0)

    # ---- the event log ----
    def test_the_log_says_that_it_happened_never_who_or_what(self):
        import sys, os
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "tools"))
        import validate_contract as V
        c = self.c; g = self.guest(); conv = c.guest_write(g, "1", "Kingfisher (sample)", T)["conv"]; a = c.propose("Aline Kingfisher", "ana", {**RICE, "what": "Kingfisher (sample)"}, "2027-01-20", "Africa/Kigali", T, SHOP, conv)["id"]
        for _ in range(3): c.say_yes(a, "ana", 1, T)
        i = c.shared_open(SHOP, "trip", "Kingfisher (sample)", "p0", "Ana Kingfisher", T)["id"]; c.shared(i, "write", "p0", "Kingfisher (sample)", T); c.shared_end(i, "p0", T, "matter_ended"); c.shared_end(i, "p0", T)
        j = c.shared_open(SHOP, "bill", "x", "p0", "Ana", T)["id"]; c.shared(j, "leave", "p0", T); self.assertEqual(c.shared_join("x", "p1", "Ben", True, T)["why"], "link")
        got = [(e["type"], e["payload"]) for e in self.p.cloud.of(SHOP, "ChatAgreementMade", "SharedChatOpened", "SharedChatEnded")]; self.assertEqual([(t, p.get("why") or p.get("about") or p.get("amount")) for t, p in got], [("ChatAgreementMade", 4500), ("SharedChatOpened", "trip"), ("SharedChatEnded", "matter_ended"), ("SharedChatOpened", "bill"), ("SharedChatEnded", "everyone_left")])
        self.assertNotIn("Kingfisher", json.dumps(self.p.c.store.since(SHOP), default=str)); root = json.load(open(os.path.join(os.path.dirname(V.__file__), "..", "event-payloads.v27.json"), encoding="utf-8"))
        for t, p in got: self.assertEqual(V.validate(p, root["events"][t]["payload"], root), [], t)

    def test_the_rest_of_the_log_fits_contract_28_and_names_nobody(self):
        import sys, os
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "tools"))
        import validate_contract as V
        c = self.c; ln = c.add_link(SHOP, "window", "Kingfisher window")["id"]; c.switch_link(SHOP, ln, False); c.switch_link(SHOP, ln, False); c.switch_link(SHOP, ln, True); self.assertFalse(c.switch_link(SHOP, "ln-9", True)["ok"])
        g = c.scan(SHOP, ln, "phone-9", "fr", T)["guest"]; conv = c.guest_write(g, "1", "Kingfisher", T)["conv"]; c.guest_write(g, "2", "Again", T)
        c.answer(SHOP, conv, "a1", "ana", "Yes", T); seen = c.read(SHOP, conv)[1]["ref"]
        for r in ("b|1", "b2"): self.assertTrue(c.answer(SHOP, conv, r, "ben", "Kingfisher too", T, seen=seen)["held"]); c.answer(SHOP, conv, r, "ben", "Kingfisher too", T, seen=seen)
        c.release(SHOP, "b|1", "ben", True, T); c.release(SHOP, "b2", "ben", False, T)
        for _ in range(c.use(SHOP, T)["limit"] + 2): c.conversation(SHOP, T)
        a = c.propose("Aline", "ana", RICE, "2027-01-20", "Africa/Kigali", T, SHOP, conv)["id"]; c.counter(a, "ana", {**RICE, "price": 4200}, T); c.refuse(a, "Aline", T); c.refuse(a, "Aline", T)
        b = c.propose("Aline", "ana", RICE, "2027-01-20", "Africa/Kigali", T, SHOP, conv)["id"]; c.agreement(b, "ana", T + 60 * 24 * 400); c.agreement(b, "ana", T + 60 * 24 * 401)
        c.sender(SHOP, [mark("Kingfisher")], T); c.person("p-king", "Africa/Kigali"); c.follow("p-king", SHOP, "offers", True); c.offer(SHOP, "of|1", T); c.offer(SHOP, "of|1", T)
        for _ in range(W.TRUST["bad_min"] + 1): c.report(SHOP)
        c.decide(SHOP, "staff-1", True); c.ask_again(SHOP); c.hear(SHOP, "staff-2", True)
        self.p.billing.set_plan(SHOP, "lynkchat", "plus"); c.add_thousand(SHOP, "manager", True, T); c.add_thousand(SHOP, "owner", True, T)
        got = [(e["type"], e["payload"]) for e in self.p.cloud.of(SHOP, *NEW_28)]; root = json.load(open(os.path.join(os.path.dirname(V.__file__), "..", "event-payloads.v28.json"), encoding="utf-8"))
        for t, p in got: self.assertEqual(V.validate(p, root["events"][t]["payload"], root), [], t)
        n = {t: sum(x == t for x, _ in got) for t in NEW_28}
        self.assertEqual(n, {"ChatLinkAdded": 1, "ChatLinkSwitched": 2, "GuestChatOpened": 1, "OfflineAnswerHeld": 2, "HeldAnswerSettled": 2, "ChatUseReached": 2, "ChatUseAdded": 1, "AgreementProposed": 2, "AgreementCountered": 1,
                             "AgreementSettled": 2, "ChatOfferSent": 1, "SenderHeld": 1, "SenderDecided": 1, "SenderAppealHeard": 1})
        self.assertEqual([p["how"] for t, p in got if t == "AgreementSettled"], ["refused", "ended"]); self.assertEqual([p["how"] for t, p in got if t == "HeldAnswerSettled"], ["sent", "dropped"])
        for word in ("Kingfisher", "p-king", "staff-1", "phone-9", "Aline"): self.assertNotIn(word, json.dumps(got), word)

    def test_the_plan_limits_come_from_one_place(self):
        self.assertEqual(self.c.use(SHOP, T)["limit"], CHAT_LIMITS["free"]["conversations"])


class KnownProblem(unittest.TestCase):
    def test_answered_once_by_the_message_then_a_person_and_told_when_it_is_fixed(self):
        from services.platform import Platform
        w = Platform().chat_world; [w.staff("shop", x, True, 0) for x in ("ama", "lea")]; link = w.add_link("shop", "window", "Window")["id"]; g = lambda n, lang="en": w.scan("shop", link, f"phone-{n}", lang, 100)["guest"]
        T = {"en": {"ask": ["delivery late"], "say": "We are working on it.", "done": "Back to normal."}}; self.assertEqual(w.known_save("shop", "stranger", "Late", T)["why"], "role"); i = w.known_save("shop", "ama", "Late", T)["id"]
        a, b, c, d = g(1), g(2), g(3), g(4, "fr"); self.assertNotIn("known", w.guest_write(a, "1", "delivery late", 100))
        self.assertEqual(w.known_on("shop", "ama", "lead", i, 4, 101, ("ama", "lea"))["why"], "own"); self.assertEqual(w.known_on("shop", "lea", "cashier", i, 4, 101)["why"], "role"); self.assertTrue(w.known_on("shop", "lea", "lead", i, 4, 101, ("ama", "lea"))["ok"])
        r = w.guest_write(a, "2", "My delivery is still late", 102); self.assertEqual(r["known"], "We are working on it."); self.assertNotIn("known", w.guest_write(a, "3", "delivery late!", 103), "once")
        x = w.guest_write(b, "1", "delivery late", 102)["conv"]; w.answer("shop", x, "ans", "ama", "I look at it", 104, anyway=True); self.assertNotIn("known", w.guest_write(c, "1", "You idiot, delivery late", 102)); self.assertNotIn("known", w.guest_write(d, "1", "delivery late", 102))
        self.assertEqual(w.known("shop", "ama")[0]["told"], 2); self.assertEqual(w.known_fixed("shop", "lea", "lead", i, 110), {"ok": True, "told": 1, "left": [x]}); self.assertEqual(w.known_fixed("shop", "lea", "lead", i, 111)["why"], "state")


class Change(unittest.TestCase):
    def test_a_message_is_corrected_or_taken_back_by_its_writer_for_a_short_time_and_the_first_words_go(self):
        w = Platform().chat_world; w.staff("shop", "ama", True, 0); link = w.add_link("shop", "window", "Window")["id"]; g = w.scan("shop", link, "phone-1", "en", 100)["guest"]; conv = w.guest_write(g, "1", "Two loafs", 100)["conv"]; key = f"{g}|1"
        self.assertTrue(w.change("shop", conv, key, g, "Two loaves, card 4111 1111 1111 1111", 105)["ok"]); m = w.read("shop", conv)[0]; self.assertEqual(m["edited"], 105); self.assertNotIn("4111 1111", m["text"]); self.assertEqual(w.p.vault.db.execute("select count(*) from pii_vault where value like '%loafs%'").fetchone()[0], 0)
        w.answer("shop", conv, "a1", "ama", "Ready at 5", 110, anyway=True); self.assertEqual(w.change("shop", conv, key, g, "Three", 111)["why"], "answered"); self.assertEqual(w.change("shop", conv, "a1", g, "No", 111)["why"], "not_yours")
        self.assertEqual(w.change("shop", conv, "a1", "ama", None, 112), {"ok": True, "waits": True}); m = w.read("shop", conv); self.assertEqual((m[1]["text"], m[1]["removed"], m[0]["answered"]), ("", 112, False))
        w.answer("shop", conv, "a2", "ama", "Ready at 6", 113, anyway=True); w.answer("shop", conv, "a3", "ama", "At 7, sorry", 114, anyway=True); self.assertEqual(w.change("shop", conv, "a2", "ama", None, 115), {"ok": True}); self.assertTrue(w.read("shop", conv)[0]["answered"])
        self.assertEqual(w.change("shop", conv, "a3", "ama", "At 8", 200)["why"], "too_late"); w.staff("shop", "ama", False, 201); self.assertEqual(w.change("shop", conv, "a3", "ama", None, 116)["why"], "not_yours")

    def test_a_correction_with_hurtful_words_is_still_reminded(self):
        w = Platform().chat_world; link = w.add_link("shop", "window", "Window")["id"]; g = w.scan("shop", link, "phone-1", "en", 100)["guest"]; conv = w.guest_write(g, "1", "Hello", 100)["conv"]
        self.assertTrue(w.change("shop", conv, f"{g}|1", g, "You idiot", 101)["told"])


if __name__ == "__main__":
    unittest.main()
