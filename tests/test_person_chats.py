"""A person's side of LynkChat (CHAT UPDATE 74; section 7 row 74.9): the one inbox, the controls over a business, the first-contact
notice, the verified mark and the look-alike warning, and what the cloud keeps."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import person_chats as P  # noqa: E402
from identity.account import EVENTS  # noqa: E402
from services.platform import Platform  # noqa: E402
from tests.test_account import PW, T0, confirm_contacts  # noqa: E402

SHOP = "m-shop-1"


class Rules(unittest.TestCase):
    def test_generated_files_and_words_are_current(self):
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "person_chats_vectors.py"), "--check"], check=True)
        with open(os.path.join(ROOT, "web", "emulators", "account-site", "strings.en.json"), encoding="utf-8") as f:
            words = json.load(f)
        for key in [f"pc_r_{r}" for r in P.RULES["report_reasons"]] + ["pc_verified", "pc_first", "pc_lookalike", "pc_stop", "pc_block", "pc_unblock", "pc_report", "pc_reported"]:
            self.assertIn(key, words)

    def test_support_is_pinned_then_newest_first_and_blocked_is_apart(self):
        rows = [{"id": "a", "business": "b1", "at": 100}, {"id": "s", "business": "lynksupport", "support": True, "at": 5}, {"id": "c", "business": "b2", "at": 300}, {"id": "d", "business": "b3", "at": 200}]
        self.assertEqual(P.inbox(rows, ["b3"]), {"list": ["s", "c", "a"], "blocked": ["d"]})

    def test_stop_holds_offers_and_block_holds_chat_too_but_orders_and_safety_always_arrive(self):
        self.assertEqual([P.delivers(k, stopped=True) for k in P.RULES["kinds"]], [True, False, True, True])
        self.assertEqual([P.delivers(k, blocked=True) for k in P.RULES["kinds"]], [False, False, True, True])

    def test_support_can_only_be_muted(self):
        self.assertEqual([P.may(c, support=True) for c in ("mute", "stop", "block", "report")], [True, False, False, False])

    def test_a_look_alike_of_a_verified_business_is_named_and_a_verified_one_never_warned(self):
        known = [{"username": "mamas.kitchen", "name": "Mama's Kitchen"}]
        self.assertEqual(P.look_alike({"username": "rnamas.kitchen", "name": "Mama's Kitchen"}, known), "mamas.kitchen")
        self.assertIsNone(P.look_alike({"username": "blue.gate", "name": "Blue Gate"}, known))
        self.assertIsNone(P.look_alike({"username": "rnamas.kitchen", "name": "Mama's Kitchen", "verified": True}, known))

    def test_first_contact_only_when_the_business_wrote_first_to_a_stranger(self):
        self.assertTrue(P.first_contact("business", 0, 0))
        self.assertEqual([P.first_contact("business", 1, 0), P.first_contact("business", 0, 1), P.first_contact("person", 0, 0)], [False, False, False])


class InTheCloud(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); a = self.p.account
        self.me = a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True)["person"]
        confirm_contacts(a, self.me, T0)
        a.finish_sign_up(self.me, "pk-1", "phone", "pii_1", "pii_2", password=PW, now=T0)
        self.c = self.p.person_chats

    def events(self, *types):
        return [e for e in self.p.c.store.of(self.me, *types)]

    def test_mute_ends_by_itself_and_changes_nothing_else(self):
        self.c.mute(self.me, SHOP, "hour", T0)
        self.assertEqual(self.c.state(self.me, SHOP, T0 + 60)["muted"], "hour")
        self.assertIsNone(self.c.state(self.me, SHOP, T0 + 3601)["muted"])
        self.assertTrue(self.c.delivers(self.me, SHOP, "chat"))
        with self.assertRaises(ValueError):
            self.c.mute(self.me, SHOP, "week", T0)

    def test_stop_reaches_the_message_engine_and_can_be_undone(self):
        self.c.stop(self.me, SHOP)
        self.assertIn((self.me, SHOP), self.p.notifier.stopped)
        self.assertEqual([self.c.delivers(self.me, SHOP, k) for k in ("optional", "chat", "transactional")], [False, True, True])
        self.c.stop(self.me, SHOP, False)
        self.assertNotIn((self.me, SHOP), self.p.notifier.stopped)

    def test_block_is_recorded_once_and_unblock_brings_chat_back(self):
        self.c.block(self.me, SHOP, True, T0); self.c.block(self.me, SHOP, True, T0)
        self.assertEqual(len(self.events("BusinessBlocked")), 1)
        self.assertEqual((self.c.delivers(self.me, SHOP, "chat"), self.c.delivers(self.me, SHOP, "transactional"), self.c.blocked(self.me)), (False, True, [SHOP]))
        self.c.block(self.me, SHOP, False, T0)
        self.assertTrue(self.c.delivers(self.me, SHOP, "chat")); self.assertEqual(len(self.events("BusinessUnblocked")), 1)

    def test_a_report_goes_to_its_desk_with_a_reason_only_and_blocks(self):
        rid = self.c.report(self.me, SHOP, "scam", T0)
        self.assertTrue(rid.startswith("LORPT-"))
        e = self.events("BusinessReported")[0]["payload"]
        self.assertEqual((e["desk"], e["reason"], e["report"]), ("security", "scam", rid))
        self.assertEqual(self.c.report(self.me, "m-2", "abuse", T0) and self.events("BusinessReported")[1]["payload"]["desk"], "safety")
        self.assertFalse(self.c.delivers(self.me, SHOP, "chat"))
        with self.assertRaises(ValueError):
            self.c.report(self.me, SHOP, "I just do not like them", T0)
        shop_side = json.dumps([e for e in self.p.c.store.since(SHOP)], default=str)
        self.assertNotIn("Reported", shop_side); self.assertNotIn("Blocked", shop_side)

    def test_support_is_never_stopped_blocked_or_reported(self):
        for act in (lambda: self.c.stop(self.me, "lynksupport"), lambda: self.c.block(self.me, "lynksupport"), lambda: self.c.report(self.me, "lynksupport", "spam")):
            with self.assertRaises(PermissionError):
                act()
        self.c.mute(self.me, "lynksupport", "day", T0)

    def test_the_new_account_events_carry_references_only(self):
        for name in ("BusinessBlocked", "BusinessUnblocked", "BusinessReported"):
            self.assertTrue(set(EVENTS[name]["payload"]) <= {"lynkid", "business", "reason", "report", "desk"})


if __name__ == "__main__":
    unittest.main()
