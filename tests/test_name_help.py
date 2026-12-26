"""Changing a name with help at a shop or agent point (REAL NAME UPDATE, blueprint 103.9; build section 9; services/name_help.py)."""
import json
import os
import unittest

from services import tracking as T

T0 = T.epoch("2026-12-26T10:00:00Z")
DAY = 86400


class AtTheCounter(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.n, a = self.p.name_help, self.p.account
        self.ama, self.kofi, self.eve = (self.person(u, n) for u, n in (("ama.shop", "Ama Serwaa Mensa"), ("kofi.till", "Kofi Boateng"), ("eve.else", "Eve Other")))
        a.set_display_name(self.ama, "Ama", now=T0); self.p.idp.enroll_pin(self.ama, "471926")
        self.point = self.p.idp.register_org(self.kofi, "Hill Agent Point", country="XX"); self.point = self.point if isinstance(self.point, str) else self.point["internal"]
        self.p.business.create(self.point, "Hill Agent Point", "agent_point", "XX", "USD", now=T0)

    def person(self, username, legal):
        a = self.p.account; person = a.begin_sign_up(username, "en", T0, adult_confirmed=True)["person"]
        a.set_legal_name(person, legal, self.p.vault.put(person, "legal_name", legal)); return person

    def held(self, now=T0 + 30 * DAY): return self.n.open(self.point, self.kofi, self.n.code(self.ama, now), now)
    def legal(self): return self.p.vault.get(self.p.account.db.execute("select legal_ref from acct_signup where person=?", (self.ama,)).fetchone()[0])

    def test_a_legal_name_needs_the_code_the_person_s_yes_and_the_partner(self):
        now = T0 + 30 * DAY; h = self.held(); self.assertEqual((h["shown"], h["username"]), ("Ama", "ama.shop")); self.assertNotIn("Mensa", json.dumps(h))
        self.n.propose(h["id"], self.kofi, "legal", "Ama Serwaa Mensah", now); self.assertEqual(self.n.state(h["id"], self.kofi, now), "asked"); self.assertEqual(self.legal(), "Ama Serwaa Mensa")
        asked = self.p.phone_self.names(self.ama, now)["asked"]; self.assertEqual((asked["kind"], asked["name"], asked["where"]), ("legal", "Ama Serwaa Mensah", "Hill Agent Point"))
        self.assertFalse(self.p.phone_self.act(self.ama, {"name_answer": {"id": asked["id"], "yes": True, "pin": "000000"}}, now=now)["ok"]); self.assertEqual(self.n.state(h["id"], self.kofi, now), "asked")
        self.assertTrue(self.p.phone_self.act(self.ama, {"name_answer": {"id": asked["id"], "yes": True, "pin": "471926"}}, now=now)["ok"])
        self.assertEqual(self.n.state(h["id"], self.kofi, now), "sent"); self.assertEqual(self.legal(), "Ama Serwaa Mensa")        # only the partner's answer changes it
        lover = self.p.account.db.execute("select lover from acct_name_changes where person=?", (self.ama,)).fetchone()[0]
        self.p.account.partner_name_answer(lover, True, now); self.assertEqual(self.legal(), "Ama Serwaa Mensah")
        self.assertEqual([(x["business"], x["kind"], x["state"]) for x in self.n.helped(self.ama)], [(self.point, "legal", "sent")])
        log = json.dumps([r[0] for r in self.p.c.store.db.execute("select payload from events")]); self.assertNotIn("Mensa", log)

    def test_a_display_name_changes_at_once_on_the_person_s_yes_and_a_no_leaves_nothing(self):
        now = T0 + 30 * DAY; h = self.held(); self.n.propose(h["id"], self.kofi, "shown", "Tantie Ama", now); self.n.propose(h["id"], self.kofi, "shown", "Ama of the market", now)
        self.assertEqual(self.n.answer(self.ama, h["id"], True, "471926", now), "done"); self.assertEqual(self.p.account.shown_as(self.ama, now)["name"], "Ama of the market")
        h = self.held(now + 5); self.n.propose(h["id"], self.kofi, "shown", "Not Me", now + 5); self.assertEqual(self.n.answer(self.ama, h["id"], False, now=now + 6), "refused")
        self.assertEqual(self.p.account.shown_as(self.ama, now)["name"], "Ama of the market"); left = [r[0] for r in self.p.vault.db.execute("select value from pii_vault where field='name_asked'")]; self.assertEqual(left, [])

    def test_codes_are_for_one_person_once_and_for_a_short_time(self):
        now = T0 + 30 * DAY; first = self.n.code(self.ama, now); second = self.n.code(self.ama, now)
        with self.assertRaises(ValueError): self.n.open(self.point, self.kofi, first, now)                             # a new code ends the one before
        self.n.open(self.point, self.kofi, second.lower(), now)
        with self.assertRaises(ValueError): self.n.open(self.point, self.kofi, second, now)                            # once
        late = self.n.code(self.ama, now)
        with self.assertRaises(ValueError): self.n.open(self.point, self.kofi, late, now + 15 * 60 + 1)
        stored = json.dumps([list(r) for r in self.p.account.db.execute("select * from acct_name_help")]); self.assertNotIn(second[2:], stored); self.assertNotIn(late[2:], stored)

    def test_five_wrong_codes_make_the_shop_wait(self):
        now = T0 + 30 * DAY
        for i in range(5):
            with self.assertRaises(ValueError): self.n.open(self.point, self.kofi, "222222", now + i)
        good = self.n.code(self.ama, now + 9)
        with self.assertRaises(PermissionError): self.n.open(self.point, self.kofi, good, now + 10)
        self.n.open(self.point, self.kofi, good, now + 11 * 60)

    def test_only_the_business_s_own_staff_never_themselves_online_only(self):
        now = T0 + 30 * DAY; c = self.n.code(self.ama, now)
        with self.assertRaises(PermissionError): self.n.open(self.point, self.eve, c, now)
        with self.assertRaises(PermissionError): self.n.open(self.point, self.kofi, c, now, online=False)
        with self.assertRaises(PermissionError): self.n.open(self.point, self.kofi, self.n.code(self.kofi, now), now)
        h = self.n.open(self.point, self.kofi, c, now)
        with self.assertRaises(ValueError): self.n.propose(h["id"], self.eve, "shown", "Mine now", now)
        with self.assertRaises(ValueError): self.n.propose(h["id"], self.kofi, "shown", "LynkOmni", now)
        self.p.business.create("other", "Rest Place", "restaurant", "XX", "USD", now=T0)
        with self.assertRaises(PermissionError): self.n.open("other", self.kofi, c, now)

    def test_duress_and_time_change_nothing(self):
        now = T0 + 30 * DAY; quiet = self.n.code(self.ama, now, quiet=True); self.assertEqual(len(quiet), 6)
        with self.assertRaises(ValueError): self.n.open(self.point, self.kofi, quiet, now)
        h = self.held(now); self.n.propose(h["id"], self.kofi, "shown", "Forced", now); self.assertEqual(self.n.answer(self.ama, h["id"], True, "471926", now, duress=True), "refused")
        h = self.held(now); self.n.propose(h["id"], self.kofi, "shown", "Too Late", now); self.assertIsNone(self.n.asked(self.ama, now + 15 * 60 + 1)); self.assertEqual(self.n.state(h["id"], self.kofi, now + 15 * 60 + 2), "over")
        self.assertEqual(self.p.account.shown_as(self.ama, now)["name"], "Ama")


if __name__ == "__main__": unittest.main()
